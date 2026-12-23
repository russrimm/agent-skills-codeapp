import type { Listing, RepoConfig } from './types.ts'
import { deriveSlug, normalizeDescription, parseSkillMarkdown } from './frontmatter.ts'
import { matchesAny } from './glob.ts'
import { isMostlyLatin } from './language.ts'
import { compareStrings, parentDir } from './util.ts'

const IGNORED_SEGMENTS = new Map<string, string>([
  ['node_modules', 'node_modules'],
  ['fixtures', 'test-fixture'],
  ['fixture', 'test-fixture'],
  ['__fixtures__', 'test-fixture'],
  ['test', 'test-fixture'],
  ['tests', 'test-fixture'],
  ['__tests__', 'test-fixture'],
  ['examples', 'example'],
])

const LOCALE_CODES =
  'ar|bg|bn|cs|da|de|el|en|es|fa|fi|fr|he|hi|hu|id|it|ja|ko|ms|nl|no|pl|pt|ro|ru|sk|sv|ta|th|tl|tr|uk|ur|vi|zh'
const LOCALE_MIRROR = new RegExp(`^docs/(?:${LOCALE_CODES})(?:[-_][A-Za-z]{2,4})?/`)

/** Every default rule that applies to a SKILL.md path, in the order the folders appear. */
export function defaultIgnoreReasons(file: string): string[] {
  const reasons: string[] = []
  for (const segment of parentDir(file).split('/').filter(Boolean)) {
    if (segment.startsWith('.')) reasons.push('hidden-folder')
    const reason = IGNORED_SEGMENTS.get(segment.toLowerCase())
    if (reason) reasons.push(reason)
  }
  if (LOCALE_MIRROR.test(file)) reasons.push('translation-mirror')
  return reasons
}

/** Why a SKILL.md path is ignored by default (hidden folder, tests, translations, ...), or null to keep it. */
export function defaultIgnoreReason(file: string): string | null {
  return defaultIgnoreReasons(file)[0] ?? null
}

/**
 * True when a leaderboard-confirmed skill may be taken from this path even though the repo's rules dropped it:
 * nothing but a hidden folder (or the repo's own include/exclude globs) stands in the way. Test, fixture,
 * example, dependency, and translation folders never qualify.
 */
export function isRescuable(file: string): boolean {
  return defaultIgnoreReasons(file).every((reason) => reason === 'hidden-folder')
}

export type DropCounts = Map<string, number>

function bump(counts: DropCounts, reason: string): void {
  counts.set(reason, (counts.get(reason) ?? 0) + 1)
}

/**
 * Applies the per-repo include/exclude globs and the default ignore rules.
 * A path matched by an include glob bypasses the default rules. `ignored` lists
 * the dropped paths so that callers can inspect them.
 */
export function selectSkillPaths(
  paths: readonly string[],
  config: Pick<RepoConfig, 'include' | 'exclude'>,
): { kept: string[]; dropped: DropCounts; ignored: string[] } {
  const kept: string[] = []
  const ignored: string[] = []
  const dropped: DropCounts = new Map()
  const drop = (file: string, reason: string) => {
    bump(dropped, reason)
    ignored.push(file)
  }
  for (const file of paths) {
    if (matchesAny(file, config.exclude)) {
      drop(file, 'excluded-by-config')
    } else if (config.include) {
      if (matchesAny(file, config.include)) kept.push(file)
      else drop(file, 'outside-include')
    } else {
      const reason = defaultIgnoreReason(file)
      if (reason) drop(file, reason)
      else kept.push(file)
    }
  }
  return { kept, dropped, ignored }
}

const PLACEHOLDER_SLUGS = new Set(['template', 'template-skill', 'skill-template', 'example-skill', 'my-skill', 'skill-name'])
const PLACEHOLDER_DESCRIPTION = /^(?:replace with|describe (?:what|when)|todo\b|tbd\b)/i

export function isTemplatePlaceholder(slug: string, description: string): boolean {
  return PLACEHOLDER_SLUGS.has(slug) || PLACEHOLDER_DESCRIPTION.test(description)
}

export interface SkillFileContent {
  path: string
  content: string
}

export interface ListingContext {
  catalogId: string
  repo: string
  branch: string
}

/** A SKILL.md file that was read but is not a usable skill. */
export interface RejectedFile {
  path: string
  /** The slug the file would have had, when it has one. */
  slug: string | null
  reason: 'no-description' | 'no-slug' | 'template-placeholder' | 'not-english'
}

/**
 * Parses SKILL.md files into listings. Files are processed in path order, so
 * when two folders yield the same slug the first one wins.
 */
export function buildListings(
  files: readonly SkillFileContent[],
  context: ListingContext,
): { listings: Listing[]; dropped: DropCounts; rejected: RejectedFile[] } {
  const dropped: DropCounts = new Map()
  const rejected: RejectedFile[] = []
  const bySlug = new Map<string, Listing>()
  const sorted = [...files].sort((a, b) => compareStrings(a.path, b.path))
  const reject = (path: string, slug: string | null, reason: RejectedFile['reason']) => {
    bump(dropped, reason)
    rejected.push({ path, slug, reason })
  }

  for (const file of sorted) {
    const parsed = parseSkillMarkdown(file.content)
    const dir = parentDir(file.path)
    const slug = deriveSlug({ frontmatterName: parsed.name, dir, repo: context.repo })
    const description = normalizeDescription(parsed.description)
    if (description === null) {
      reject(file.path, slug, 'no-description')
    } else if (slug === null) {
      reject(file.path, null, 'no-slug')
    } else if (isTemplatePlaceholder(slug, description)) {
      reject(file.path, slug, 'template-placeholder')
    } else if (!isMostlyLatin(description)) {
      reject(file.path, slug, 'not-english')
    } else if (bySlug.has(slug)) {
      bump(dropped, 'same-slug-in-repo')
    } else {
      bySlug.set(slug, { catalogId: context.catalogId, repo: context.repo, slug, description, dir, body: parsed.body, repoSkillCount: 0, branch: context.branch })
    }
  }

  const listings = [...bySlug.values()]
  for (const listing of listings) listing.repoSkillCount = listings.length
  return { listings, dropped, rejected }
}
