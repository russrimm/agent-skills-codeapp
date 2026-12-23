import { buildListings, isRescuable, selectSkillPaths } from './discover.ts'
import type { DropCounts, RejectedFile, SkillFileContent } from './discover.ts'
import { readSkillFile } from './fetch-repos.ts'
import type { RepoCheckout } from './fetch-repos.ts'
import { mapPool } from './pool.ts'
import type { Listing, RepoConfig } from './types.ts'

/** Skills the repo's own rules left out but that a leaderboard entry may still confirm. */
export interface RescueResult {
  listings: Listing[]
  rejected: RejectedFile[]
}

export interface RepoDiscovery {
  /** `owner/name` as used for ids and links. */
  repo: string
  /** SKILL.md files at HEAD. */
  skillFiles: number
  /** SKILL.md files that passed the path rules. */
  kept: number
  /** Skills found under the repo's own rules. */
  listings: Listing[]
  /** Why files were dropped, by reason. */
  dropped: DropCounts
  /** Files that were read but are not usable skills. */
  rejected: RejectedFile[]
  /** Files that could not be read. */
  unreadable: number
  /** Paths the default rules exclude for good: tests, fixtures, examples, dependencies, and translations. */
  excludedPaths: string[]
  /**
   * Builds listings from the files that the repo's include/exclude globs or a hidden folder kept out.
   * The content filters (placeholders, missing descriptions) still apply. Computed once, on demand.
   */
  rescue: () => Promise<RescueResult>
}

async function readFiles(checkout: RepoCheckout, paths: readonly string[], offline: boolean): Promise<{ files: SkillFileContent[]; unreadable: number }> {
  const read = await mapPool(paths, 32, async (file) => ({ path: file, content: await readSkillFile(checkout, file, offline) }))
  const files = read.filter((file): file is SkillFileContent => file.content !== null)
  return { files, unreadable: read.length - files.length }
}

export interface DiscoverRepoOptions {
  repo: string
  catalogId: string
  checkout: RepoCheckout
  config: Pick<RepoConfig, 'include' | 'exclude'>
  offline: boolean
}

/** Applies the path rules to a fetched repository and parses the SKILL.md files that remain. */
export async function discoverRepo({ repo, catalogId, checkout, config, offline }: DiscoverRepoOptions): Promise<RepoDiscovery> {
  const context = { catalogId, repo, branch: checkout.branch ?? 'HEAD' }
  const { kept, dropped, ignored } = selectSkillPaths(checkout.skillPaths, config)
  const { files, unreadable } = await readFiles(checkout, kept, offline)
  const built = buildListings(files, context)
  for (const [reason, count] of built.dropped) dropped.set(reason, (dropped.get(reason) ?? 0) + count)

  let rescued: Promise<RescueResult> | undefined
  const rescue = (): Promise<RescueResult> =>
    (rescued ??= readFiles(checkout, ignored.filter(isRescuable), offline).then(({ files: extra }) => {
      const result = buildListings(extra, context)
      return { listings: result.listings, rejected: result.rejected }
    }))

  return {
    repo,
    skillFiles: checkout.skillPaths.length,
    kept: kept.length,
    listings: built.listings,
    dropped,
    rejected: built.rejected,
    unreadable,
    excludedPaths: ignored.filter((file) => !isRescuable(file)),
    rescue,
  }
}
