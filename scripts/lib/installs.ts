import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { withRetry } from './pool.ts'

export const SKILLS_SH_URL = 'https://www.skills.sh/'
export const SNAPSHOT_SOURCE = 'skills.sh leaderboard (all time)'
const USER_AGENT = 'agent-skills-catalog-build/1.0 (single request for the public homepage; see scripts/README.md)'

export interface HomepageSnapshot {
  html: string
  /** ISO timestamp of when the page was fetched. */
  capturedAt: string
}

interface SnapshotMeta {
  url: string
  capturedAt: string
  bytes: number
}

export interface InstallEntry {
  /** `owner/name` of the repository as spelled on the leaderboard. */
  source: string
  skillId: string
  name: string
  installs: number
}

/** Finds the index just past the JSON value (object or array) that starts at `start`, or -1 when it is unterminated. */
function endOfJsonValue(text: string, start: number): number {
  let depth = 0
  let inString = false
  for (let i = start; i < text.length; i++) {
    const char = text[i]
    if (inString) {
      if (char === '\\') i++
      else if (char === '"') inString = false
    } else if (char === '"') {
      inString = true
    } else if (char === '{' || char === '[') {
      depth++
    } else if (char === '}' || char === ']') {
      if (--depth === 0) return i + 1
    }
  }
  return -1
}

/** Concatenates the text of every `self.__next_f.push([1, "..."])` chunk, in order. */
export function decodeFlightChunks(html: string): string {
  const marker = 'self.__next_f.push('
  let stream = ''
  for (let at = html.indexOf(marker); at >= 0; at = html.indexOf(marker, at + marker.length)) {
    const start = at + marker.length
    if (html[start] !== '[') continue
    const end = endOfJsonValue(html, start)
    if (end < 0) continue
    try {
      const chunk: unknown = JSON.parse(html.slice(start, end))
      if (Array.isArray(chunk) && chunk[0] === 1 && typeof chunk[1] === 'string') stream += chunk[1]
    } catch {
      // A chunk that is not valid JSON cannot carry leaderboard data.
    }
  }
  return stream
}

/**
 * Extracts leaderboard entries from the homepage HTML. Entries are looked up
 * around every `"skillId"` key, so the parser does not depend on field order.
 * Duplicates collapse case-insensitively, keeping the larger install count.
 */
export function parseLeaderboard(html: string): InstallEntry[] {
  const stream = decodeFlightChunks(html)
  const entries = new Map<string, InstallEntry>()
  const key = '"skillId"'
  for (let at = stream.indexOf(key); at >= 0; at = stream.indexOf(key, at + key.length)) {
    const start = stream.lastIndexOf('{', at)
    if (start < 0) continue
    const end = endOfJsonValue(stream, start)
    if (end < 0) continue
    let value: unknown
    try {
      value = JSON.parse(stream.slice(start, end))
    } catch {
      continue
    }
    if (typeof value !== 'object' || value === null) continue
    const { source, skillId, name, installs } = value as Record<string, unknown>
    if (typeof source !== 'string' || typeof skillId !== 'string') continue
    if (typeof installs !== 'number' || !Number.isFinite(installs) || installs < 0) continue
    const entry: InstallEntry = { source, skillId, name: typeof name === 'string' ? name : skillId, installs: Math.round(installs) }
    const id = installKey(source, skillId)
    const existing = entries.get(id)
    if (!existing || existing.installs < entry.installs) entries.set(id, entry)
  }
  return [...entries.values()]
}

/** Case-insensitive lookup key shared by the snapshot and the catalog. */
export function installKey(repo: string, slug: string): string {
  return `${repo}/${slug}`.toLowerCase()
}

/** Throws when the parsed snapshot does not look like the real top-600 leaderboard. */
export function assertPlausibleSnapshot(entries: readonly InstallEntry[]): void {
  if (entries.length < 300) throw new Error(`skills.sh snapshot has only ${entries.length} entries; the page layout may have changed`)
  const top = entries.find((entry) => installKey(entry.source, entry.skillId) === 'vercel-labs/skills/find-skills')
  if (!top || top.installs < 1_000_000) {
    throw new Error('skills.sh snapshot sanity check failed: vercel-labs/skills find-skills is missing or has fewer than 1,000,000 installs')
  }
}

class HttpStatusError extends Error {
  readonly status: number
  constructor(status: number) {
    super(`HTTP ${status}`)
    this.status = status
  }
}

async function requestHomepage(): Promise<string> {
  const response = await fetch(SKILLS_SH_URL, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) throw new HttpStatusError(response.status)
  return response.text()
}

/**
 * Loads the skills.sh homepage from the cache, or fetches it once. Only this
 * single page is ever requested; HTTP errors other than 5xx are never retried.
 */
export async function loadHomepage(options: { cacheDir: string; refresh: boolean; offline: boolean }): Promise<HomepageSnapshot | null> {
  const dir = path.join(options.cacheDir, 'skills-sh')
  const htmlFile = path.join(dir, 'home.html')
  const metaFile = path.join(dir, 'home.meta.json')

  const cached = existsSync(htmlFile) && existsSync(metaFile)
  if (cached && (!options.refresh || options.offline)) {
    const meta = JSON.parse(await readFile(metaFile, 'utf8')) as SnapshotMeta
    return { html: await readFile(htmlFile, 'utf8'), capturedAt: meta.capturedAt }
  }
  if (options.offline) return null

  const html = await withRetry(requestHomepage, {
    attempts: 3,
    baseDelayMs: 2000,
    shouldRetry: (error) => !(error instanceof HttpStatusError && error.status < 500),
  })
  const capturedAt = new Date().toISOString()
  await mkdir(dir, { recursive: true })
  await writeFile(htmlFile, html)
  await writeFile(metaFile, JSON.stringify({ url: SKILLS_SH_URL, capturedAt, bytes: Buffer.byteLength(html) } satisfies SnapshotMeta, null, 2))
  return { html, capturedAt }
}
