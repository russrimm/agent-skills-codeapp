import { configuredRepoNames, findLeaderboardCatalog, isRepoName } from './catalogs.ts'
import type { RejectedFile } from './discover.ts'
import type { InstallEntry } from './installs.ts'
import { normalizeSlug } from './merge.ts'
import type { RepoDiscovery } from './repo-discovery.ts'
import type { CatalogConfig, Listing } from './types.ts'
import { compareStrings, parentDir } from './util.ts'

export interface LeaderboardPlan {
  /** The catalog to fill, or undefined when none is configured or the snapshot is unavailable. */
  catalog: CatalogConfig | undefined
  /** Leaderboard repositories that no catalog lists. They are fetched in addition to the configured ones. */
  extraRepos: string[]
  warnings: string[]
}

/**
 * Repositories on the leaderboard that no catalog lists (former names count as listed).
 * They keep the leaderboard's spelling, except that an owner a catalog already spells
 * differently adopts the catalog's spelling, so one owner is never counted twice.
 */
export function unconfiguredRepos(entries: readonly InstallEntry[], catalogs: readonly CatalogConfig[]): string[] {
  const configured = configuredRepoNames(catalogs)
  const ownerSpelling = new Map<string, string>()
  for (const spelling of configured.values()) ownerSpelling.set(spelling.split('/')[0].toLowerCase(), spelling.split('/')[0])

  const repos = new Map<string, string>()
  for (const { source } of entries) {
    const key = source.toLowerCase()
    if (!isRepoName(source) || configured.has(key) || repos.has(key)) continue
    const [owner, name] = source.split('/')
    repos.set(key, `${ownerSpelling.get(owner.toLowerCase()) ?? owner}/${name}`)
  }
  return [...repos.values()].sort((a, b) => compareStrings(a.toLowerCase(), b.toLowerCase()))
}

/**
 * Decides what the leaderboard catalog needs from the build. Without a snapshot
 * (offline and never cached) the catalog is left out with a warning rather than failing the build.
 */
export function planLeaderboard(catalogs: readonly CatalogConfig[], entries: readonly InstallEntry[] | null): LeaderboardPlan {
  const catalog = findLeaderboardCatalog(catalogs)
  if (!catalog) return { catalog: undefined, extraRepos: [], warnings: [] }
  if (!entries) {
    return {
      catalog: undefined,
      extraRepos: [],
      warnings: [`the "${catalog.name}" catalog is left out because it is built from the skills.sh snapshot`],
    }
  }
  return { catalog, extraRepos: unconfiguredRepos(entries, catalogs), warnings: [] }
}

/** What the expansion knows about one repository that leaderboard entries point to. */
export interface LeaderboardRepo {
  /** True when a catalog lists the repository; false when only the leaderboard asked for it. */
  configured: boolean
  /** Why the repository could not be fetched. */
  error?: string
  /** Absent when the repository could not be fetched. */
  discovery?: RepoDiscovery
}

export interface SkippedEntry {
  entry: InstallEntry
  reason: string
}

export interface LeaderboardExpansion {
  /** One listing per leaderboard entry that was found, under the leaderboard catalog's id. */
  listings: Listing[]
  skipped: SkippedEntry[]
  found: {
    inConfiguredRepos: number
    inNewRepos: number
    /** Of those, entries found only in a hidden folder or outside the repo's include globs. */
    rescued: number
    /** Entries that point to a skill another entry already covers, for example under a former repo name. */
    duplicateEntries: number
  }
}

const REJECTION_TEXT: Record<RejectedFile['reason'], string> = {
  'template-placeholder': 'template placeholder',
  'no-description': 'SKILL.md has no description',
  'no-slug': 'SKILL.md has no usable name',
  'not-english': 'description is not in English',
}

/** Exact slug first, then the normalized slug the merge step uses. */
function findListing(listings: readonly Listing[], skillId: string): Listing | 'ambiguous' | undefined {
  const id = skillId.toLowerCase()
  const exact = listings.find((listing) => listing.slug.toLowerCase() === id)
  if (exact) return exact
  const key = normalizeSlug(skillId)
  if (key === '') return undefined
  const similar = listings.filter((listing) => normalizeSlug(listing.slug) === key)
  return similar.length > 1 ? 'ambiguous' : similar[0]
}

function missingReason(discovery: RepoDiscovery, rescue: { rejected: readonly RejectedFile[] }, skillId: string): string {
  if (discovery.skillFiles === 0) return 'repository has no SKILL.md files at HEAD'
  const key = normalizeSlug(skillId)
  const rejected = [...discovery.rejected, ...rescue.rejected].find((file) => file.slug !== null && normalizeSlug(file.slug) === key)
  if (rejected) return `filtered out: ${REJECTION_TEXT[rejected.reason]} (${rejected.path})`
  const ignored = discovery.excludedPaths.find((file) => normalizeSlug(parentDir(file).split('/').pop() ?? '') === key)
  if (ignored) return `only found in an ignored folder (${ignored})`
  return 'no skill with this name at HEAD (renamed or removed)'
}

type Resolution = { listing: Listing; rescued: boolean } | { reason: string }

const AMBIGUOUS = 'the name matches several skills in the repository'

async function resolveEntry(discovery: RepoDiscovery, skillId: string): Promise<Resolution> {
  const direct = findListing(discovery.listings, skillId)
  if (direct === 'ambiguous') return { reason: AMBIGUOUS }
  if (direct) return { listing: direct, rescued: false }

  // A skill the leaderboard confirms may sit where the repo's own rules look away (a hidden folder, outside the include globs).
  const rescue = await discovery.rescue()
  const late = findListing(rescue.listings, skillId)
  if (late === 'ambiguous') return { reason: AMBIGUOUS }
  if (late) return { listing: { ...late, repoSkillCount: discovery.listings.length || rescue.listings.length }, rescued: true }
  return { reason: missingReason(discovery, rescue, skillId) }
}

/**
 * Turns leaderboard entries into listings of the leaderboard catalog. An entry in a repo that a catalog already
 * lists copies that listing; an entry in any other repo takes the skill from the repo's own discovery. Entries
 * that cannot be found are reported with a reason and never fail the build.
 *
 * @param repos every repository the entries can point to, keyed by lowercase name (former names included)
 */
export async function expandLeaderboard(
  entries: readonly InstallEntry[],
  repos: ReadonlyMap<string, LeaderboardRepo>,
  catalogId: string,
): Promise<LeaderboardExpansion> {
  const listings: Listing[] = []
  const skipped: SkippedEntry[] = []
  const found = { inConfiguredRepos: 0, inNewRepos: 0, rescued: 0, duplicateEntries: 0 }
  const taken = new Set<string>()

  for (const entry of entries) {
    const target = repos.get(entry.source.toLowerCase())
    if (!target) {
      skipped.push({ entry, reason: 'not a valid repository name' })
      continue
    }
    if (!target.discovery) {
      skipped.push({ entry, reason: `clone failed: ${target.error ?? 'repository was not fetched'}` })
      continue
    }

    const resolution = await resolveEntry(target.discovery, entry.skillId)
    if ('reason' in resolution) {
      skipped.push({ entry, reason: resolution.reason })
      continue
    }
    const key = `${resolution.listing.repo}/${resolution.listing.slug}`.toLowerCase()
    if (taken.has(key)) {
      found.duplicateEntries++
      continue
    }
    taken.add(key)
    listings.push({ ...resolution.listing, catalogId })
    if (target.configured) found.inConfiguredRepos++
    else found.inNewRepos++
    if (resolution.rescued) found.rescued++
  }
  return { listings, skipped, found }
}
