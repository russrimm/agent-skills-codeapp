import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, rename, rm } from 'node:fs/promises'
import path from 'node:path'
import { git, runGit } from './git.ts'
import { mapPool, sleep, withRetry } from './pool.ts'
import { compareStrings } from './util.ts'

export interface RepoCheckout {
  repo: string
  dir: string
  /** Default branch, or null when HEAD is detached. */
  branch: string | null
  commit: string | null
  /** Repo-relative POSIX paths of every regular-file SKILL.md at HEAD, sorted. */
  skillPaths: string[]
  fromCache: boolean
}

export type RepoResult = { ok: true; checkout: RepoCheckout } | { ok: false; repo: string; reason: string }

export interface FetchReposOptions {
  cacheDir: string
  refresh: boolean
  offline: boolean
  /** Maximum parallel git operations. */
  concurrency?: number
  onEvent?: (message: string) => void
}

export function repoCacheName(repo: string): string {
  return repo.replace('/', '__')
}

export function cloneUrl(repo: string): string {
  return `https://github.com/${repo}.git`
}

/**
 * Extracts the SKILL.md blobs from `git ls-tree -r -z` output. Symlinks are
 * skipped because they check out as plain text files without frontmatter.
 */
export function parseSkillPaths(lsTreeOutput: string): string[] {
  const paths: string[] = []
  for (const record of lsTreeOutput.split('\0')) {
    const tab = record.indexOf('\t')
    if (tab < 0) continue
    const [mode, type] = record.slice(0, tab).split(' ')
    const file = record.slice(tab + 1)
    if (type !== 'blob' || mode === '120000') continue
    if (file === 'SKILL.md' || file.endsWith('/SKILL.md')) paths.push(file)
  }
  return paths.sort(compareStrings)
}

async function cloneSparse(repo: string, target: string): Promise<void> {
  await rm(target, { recursive: true, force: true })
  await mkdir(path.dirname(target), { recursive: true })
  await git(['clone', '--quiet', '--depth', '1', '--filter=blob:none', '--no-checkout', '--sparse', cloneUrl(repo), target])
  await git(['sparse-checkout', 'set', '--no-cone', '**/SKILL.md'], { cwd: target })
  // A non-zero exit here (for example an unwritable Windows path) is not fatal; missing files are read lazily later.
  await runGit(['checkout', '--quiet'], { cwd: target })
}

async function inspectCheckout(repo: string, dir: string, fromCache: boolean): Promise<RepoCheckout> {
  const tree = await git(['ls-tree', '-r', '-z', 'HEAD'], { cwd: dir })
  const branch = await runGit(['symbolic-ref', '--short', '-q', 'HEAD'], { cwd: dir })
  const commit = await runGit(['rev-parse', 'HEAD'], { cwd: dir })
  return {
    repo,
    dir,
    branch: branch.code === 0 ? branch.stdout.trim() || null : null,
    commit: commit.code === 0 ? commit.stdout.trim() || null : null,
    skillPaths: parseSkillPaths(tree),
    fromCache,
  }
}

/**
 * Moves a finished clone into place. Windows can refuse a rename for a moment
 * while antivirus or indexing still holds a handle, so retry, then copy.
 */
async function moveDirectory(from: string, to: string): Promise<void> {
  await rm(to, { recursive: true, force: true })
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      await rename(from, to)
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') throw error
      await sleep(300 * attempt)
    }
  }
  await rm(to, { recursive: true, force: true })
  await cp(from, to, { recursive: true })
  await rm(from, { recursive: true, force: true }).catch(() => undefined)
}

async function ensureRepo(repo: string, options: FetchReposOptions): Promise<RepoResult> {
  const dir = path.join(options.cacheDir, 'repos', repoCacheName(repo))
  const cached = existsSync(path.join(dir, '.git'))
  const say = (message: string) => options.onEvent?.(`${repo}: ${message}`)

  if (cached && (!options.refresh || options.offline)) {
    return { ok: true, checkout: await inspectCheckout(repo, dir, true) }
  }
  if (options.offline) return { ok: false, repo, reason: 'not cached and --offline was given' }

  const staging = `${dir}.partial`
  try {
    say(cached ? 'refreshing' : 'cloning (SKILL.md files only)')
    await withRetry(() => cloneSparse(repo, staging), { attempts: 3, baseDelayMs: 2000 })
    await moveDirectory(staging, dir)
    return { ok: true, checkout: await inspectCheckout(repo, dir, false) }
  } catch (error) {
    await rm(staging, { recursive: true, force: true }).catch(() => undefined)
    const reason = error instanceof Error ? error.message : String(error)
    if (cached) {
      say(`refresh failed, using the cached copy (${reason})`)
      return { ok: true, checkout: await inspectCheckout(repo, dir, true) }
    }
    return { ok: false, repo, reason }
  }
}

/** Fetches (or reuses cached) sparse clones for all repos, at most `concurrency` git operations at a time. */
export function fetchRepos(repos: readonly string[], options: FetchReposOptions): Promise<RepoResult[]> {
  return mapPool(repos, options.concurrency ?? 4, async (repo) => {
    try {
      return await ensureRepo(repo, options)
    } catch (error) {
      return { ok: false, repo, reason: error instanceof Error ? error.message : String(error) } as const
    }
  })
}

/** Reads a checked-out SKILL.md; falls back to `git show` when sparse checkout skipped the file. */
export async function readSkillFile(checkout: RepoCheckout, skillPath: string, offline: boolean): Promise<string | null> {
  try {
    return await readFile(path.join(checkout.dir, ...skillPath.split('/')), 'utf8')
  } catch {
    if (offline) return null
    const result = await runGit(['show', `HEAD:${skillPath}`], { cwd: checkout.dir })
    return result.code === 0 ? result.stdout : null
  }
}
