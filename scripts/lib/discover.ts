import type { Listing, RepoConfig } from './types.ts'
import { deriveSlug, normalizeDescription, parseSkillMarkdown } from './frontmatter.ts'
import { matchesAny } from './glob.ts'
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

/** Why a SKILL.md path is ignored by default (hidden folder, tests, translations, ...), or null to keep it. */
export function defaultIgnoreReason(file: string): string | null {
  const segments = parentDir(file).split('/').filter(Boolean)
  for (const segment of segments) {
    if (segment.startsWith('.')) return 'hidden-folder'
    const reason = IGNORED_SEGMENTS.get(segment.toLowerCase())
    if (reason) return reason
  }
  return LOCALE_MIRROR.test(file) ? 'translation-mirror' : null
}

export type DropCounts = Map<string, number>

function bump(counts: DropCounts, reason: string): void {
  counts.set(reason, (counts.get(reason) ?? 0) + 1)
}

/**
 * Applies the per-repo include/exclude globs and the default ignore rules.
 * A path matched by an include glob bypasses the default rules.
 */
export function selectSkillPaths(
  paths: readonly string[],
  config: Pick<RepoConfig, 'include' | 'exclude'>,
): { kept: string[]; dropped: DropCounts } {
  const kept: string[] = []
  const dropped: DropCounts = new Map()
  for (const file of paths) {
    if (matchesAny(file, config.exclude)) {
      bump(dropped, 'excluded-by-config')
    } else if (config.include) {
      if (matchesAny(file, config.include)) kept.push(file)
      else bump(dropped, 'outside-include')
    } else {
      const reason = defaultIgnoreReason(file)
      if (reason) bump(dropped, reason)
      else kept.push(file)
    }
  }
  return { kept, dropped }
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

/**
 * Parses SKILL.md files into listings. Files are processed in path order, so
 * when two folders yield the same slug the first one wins.
 */
export function buildListings(files: readonly SkillFileContent[], context: ListingContext): { listings: Listing[]; dropped: DropCounts } {
  const dropped: DropCounts = new Map()
  const bySlug = new Map<string, Listing>()
  const sorted = [...files].sort((a, b) => compareStrings(a.path, b.path))

  for (const file of sorted) {
    const parsed = parseSkillMarkdown(file.content)
    const description = normalizeDescription(parsed.description)
    if (description === null) {
      bump(dropped, 'no-description')
      continue
    }
    const dir = parentDir(file.path)
    const slug = deriveSlug({ frontmatterName: parsed.name, dir, repo: context.repo })
    if (slug === null) {
      bump(dropped, 'no-slug')
      continue
    }
    if (isTemplatePlaceholder(slug, description)) {
      bump(dropped, 'template-placeholder')
      continue
    }
    if (bySlug.has(slug)) {
      bump(dropped, 'same-slug-in-repo')
      continue
    }
    bySlug.set(slug, { catalogId: context.catalogId, repo: context.repo, slug, description, dir, body: parsed.body, repoSkillCount: 0, branch: context.branch })
  }

  const listings = [...bySlug.values()]
  for (const listing of listings) listing.repoSkillCount = listings.length
  return { listings, dropped }
}
