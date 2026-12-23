import { CATEGORIES, getCategory } from './categories.ts'
import type {
  CatalogData,
  CatalogSource,
  CategoryId,
  GroupBy,
  QueryState,
  Skill,
  SkillGroup,
  SortDirection,
  SortKey,
} from './types.ts'

export const DEFAULT_QUERY: QueryState = {
  search: '',
  category: null,
  catalog: null,
  creator: null,
  groupBy: null,
  sortKey: null,
  sortDirection: null,
}

/** Natural direction for each sort key; switching keys resets to this. */
export const DEFAULT_DIRECTION: Readonly<Record<SortKey, SortDirection>> = {
  relevance: 'desc',
  installs: 'desc',
  listings: 'desc',
  name: 'asc',
}

interface IndexedSkill {
  skill: Skill
  name: string
  slug: string
  publisher: string
  repo: string
  /** Lowercased text searched by every token. */
  hay: string
}

export interface SkillIndex {
  entries: readonly IndexedSkill[]
  sources: readonly CatalogSource[]
  catalogOrder: ReadonlyMap<string, number>
}

export interface CreatorOption {
  id: string
  name: string
  count: number
}

export interface QueryResult {
  /** Skills matching every filter. */
  total: number
  /** The grouping applied to `groups`, with the automatic choice resolved. */
  groupBy: GroupBy
  groups: SkillGroup[]
  /** Skills in display order (groups flattened). */
  ordered: Skill[]
  /** Best skill by the active sort across all results; the default selection. */
  top: Skill | undefined
  /** Facet counts. Each facet ignores its own filter so the options stay usable. */
  categoryCounts: ReadonlyMap<CategoryId, number>
  catalogCounts: ReadonlyMap<string, number>
  creatorCounts: ReadonlyMap<string, number>
}

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

export function createIndex(data: Pick<CatalogData, 'skills' | 'sources'>): SkillIndex {
  const entries = data.skills.map((skill): IndexedSkill => {
    const name = skill.name.toLowerCase()
    const slug = skill.slug.toLowerCase()
    const publisher = `${skill.publisher} ${skill.publisherId}`.toLowerCase()
    const repo = skill.repo.toLowerCase()
    const hay = [name, slug, publisher, repo, getCategory(skill.category).label.toLowerCase(), skill.description.toLowerCase()].join('\n')
    return { skill, name, slug, publisher, repo, hay }
  })
  return {
    entries,
    sources: data.sources,
    catalogOrder: new Map(data.sources.map((source, index) => [source.id, index])),
  }
}

export function tokenize(search: string): string[] {
  return search
    .toLowerCase()
    .split(/\s+/)
    .map((token) => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}+#]+$/gu, ''))
    .filter(Boolean)
}

export function isSearching(search: string): boolean {
  return tokenize(search).length > 0
}

export interface EffectiveSort {
  key: SortKey
  direction: SortDirection
}

/** Resolves the automatic choices: best match while searching, otherwise most installed. */
export function effectiveSort(state: QueryState): EffectiveSort {
  const searching = isSearching(state.search)
  const key = state.sortKey ?? (searching ? 'relevance' : 'installs')
  // Best match means nothing without a search, so fall back to the default sort in its natural direction.
  if (key === 'relevance' && !searching) return { key: 'installs', direction: DEFAULT_DIRECTION.installs }
  return { key, direction: state.sortDirection ?? DEFAULT_DIRECTION[key] }
}

/** Resolves the automatic grouping: a flat ranked list while searching, otherwise by category. */
export function effectiveGroupBy(state: QueryState): GroupBy {
  return state.groupBy ?? (isSearching(state.search) ? 'none' : 'category')
}

type Facet = 'category' | 'catalog' | 'creator'

function matches(entry: IndexedSkill, state: QueryState, tokens: readonly string[], omit?: Facet): boolean {
  const { skill } = entry
  if (omit !== 'category' && state.category && skill.category !== state.category) return false
  if (omit !== 'catalog' && state.catalog && !skill.catalogs.includes(state.catalog)) return false
  if (omit !== 'creator' && state.creator && skill.publisherId !== state.creator) return false
  for (const token of tokens) {
    if (!entry.hay.includes(token)) return false
  }
  return true
}

/** Higher is better. Drives the Best match sort and breaks ties for the other sorts while searching. */
export function relevance(entry: IndexedSkill, tokens: readonly string[]): number {
  let score = 0
  for (const token of tokens) {
    if (entry.name === token || entry.slug === token) score += 8
    else if (entry.name.startsWith(token) || entry.slug.startsWith(token)) score += 5
    else if (entry.name.includes(token) || entry.slug.includes(token)) score += 3
    else if (entry.publisher.includes(token) || entry.repo.includes(token)) score += 2
    else score += 1
  }
  return score
}

function compareSkills(
  a: IndexedSkill,
  b: IndexedSkill,
  key: SortKey,
  direction: SortDirection,
  tokens: readonly string[],
): number {
  const sign = direction === 'asc' ? 1 : -1
  let primary = 0
  if (key === 'installs') primary = (a.skill.installs ?? 0) - (b.skill.installs ?? 0)
  else if (key === 'listings') primary = a.skill.catalogs.length - b.skill.catalogs.length
  else if (key === 'relevance') primary = relevance(a, tokens) - relevance(b, tokens)
  else primary = collator.compare(a.skill.name, b.skill.name)
  if (primary !== 0) return primary * sign

  if (tokens.length > 0) {
    const byRelevance = relevance(b, tokens) - relevance(a, tokens)
    if (byRelevance !== 0) return byRelevance
  }
  if (key === 'relevance') {
    const byInstalls = (b.skill.installs ?? 0) - (a.skill.installs ?? 0)
    if (byInstalls !== 0) return byInstalls
  }
  // Stable, direction-independent tie-breakers.
  const byListings = b.skill.catalogs.length - a.skill.catalogs.length
  if (key !== 'listings' && byListings !== 0) return byListings
  const byName = collator.compare(a.skill.name, b.skill.name)
  if (byName !== 0) return byName
  return a.skill.id < b.skill.id ? -1 : a.skill.id > b.skill.id ? 1 : 0
}

function groupSkills(
  sorted: readonly IndexedSkill[],
  groupBy: GroupBy,
  index: SkillIndex,
): SkillGroup[] {
  if (groupBy === 'none') {
    return sorted.length > 0 ? [{ key: 'all', label: 'All skills', skills: sorted.map((e) => e.skill) }] : []
  }

  const buckets = new Map<string, SkillGroup>()
  for (const { skill } of sorted) {
    let key: string
    let label: string
    let categoryId: CategoryId | undefined
    if (groupBy === 'category') {
      key = `category:${skill.category}`
      label = getCategory(skill.category).label
      categoryId = skill.category
    } else if (groupBy === 'publisher') {
      key = `publisher:${skill.publisherId}`
      label = skill.publisher
    } else {
      const catalogId = skill.catalogs[0] ?? 'unknown'
      key = `catalog:${catalogId}`
      label = index.sources.find((s) => s.id === catalogId)?.name ?? catalogId
    }
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = { key, label, categoryId, skills: [] }
      buckets.set(key, bucket)
    }
    bucket.skills.push(skill)
  }

  const groups = [...buckets.values()]
  if (groupBy === 'category') {
    const order = new Map(CATEGORIES.map((c, i) => [c.id, i]))
    groups.sort((a, b) => (order.get(a.categoryId!) ?? 0) - (order.get(b.categoryId!) ?? 0))
  } else if (groupBy === 'catalog') {
    groups.sort(
      (a, b) =>
        (index.catalogOrder.get(a.key.slice('catalog:'.length)) ?? 999) -
        (index.catalogOrder.get(b.key.slice('catalog:'.length)) ?? 999),
    )
  } else {
    groups.sort((a, b) => b.skills.length - a.skills.length || collator.compare(a.label, b.label))
  }
  return groups
}

export function runQuery(index: SkillIndex, state: QueryState): QueryResult {
  const tokens = tokenize(state.search)
  const categoryCounts = new Map<CategoryId, number>()
  const catalogCounts = new Map<string, number>()
  const creatorCounts = new Map<string, number>()
  const matching: IndexedSkill[] = []

  for (const entry of index.entries) {
    const { skill } = entry
    if (matches(entry, state, tokens)) matching.push(entry)
    if (matches(entry, state, tokens, 'category')) {
      categoryCounts.set(skill.category, (categoryCounts.get(skill.category) ?? 0) + 1)
    }
    if (matches(entry, state, tokens, 'catalog')) {
      for (const catalogId of skill.catalogs) catalogCounts.set(catalogId, (catalogCounts.get(catalogId) ?? 0) + 1)
    }
    if (matches(entry, state, tokens, 'creator')) {
      creatorCounts.set(skill.publisherId, (creatorCounts.get(skill.publisherId) ?? 0) + 1)
    }
  }

  const { key, direction } = effectiveSort(state)
  matching.sort((a, b) => compareSkills(a, b, key, direction, tokens))
  const groupBy = effectiveGroupBy(state)
  const groups = groupSkills(matching, groupBy, index)
  return {
    total: matching.length,
    groupBy,
    groups,
    ordered: groups.flatMap((g) => g.skills),
    top: matching[0]?.skill,
    categoryCounts,
    catalogCounts,
    creatorCounts,
  }
}

/** Distinct creators for the filter, largest first. */
export function listCreators(skills: readonly Skill[]): CreatorOption[] {
  const byId = new Map<string, CreatorOption>()
  for (const skill of skills) {
    const existing = byId.get(skill.publisherId)
    if (existing) existing.count += 1
    else byId.set(skill.publisherId, { id: skill.publisherId, name: skill.publisher, count: 1 })
  }
  return [...byId.values()].sort((a, b) => b.count - a.count || collator.compare(a.name, b.name))
}

export function hasActiveFilters(state: QueryState): boolean {
  return Boolean(state.search.trim() || state.category || state.catalog || state.creator)
}
