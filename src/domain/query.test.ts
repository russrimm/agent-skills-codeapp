import { describe, expect, it } from 'vitest'
import { makeSkill } from '../test/fixtures.ts'
import type { CatalogSource, QueryState } from './types.ts'
import { DEFAULT_DIRECTION, DEFAULT_QUERY, createIndex, effectiveSort, hasActiveFilters, listCreators, runQuery, tokenize } from './query.ts'

const sources: CatalogSource[] = [
  { id: 'anthropic', name: 'Anthropic Skills', url: '', description: '', listings: 0 },
  { id: 'community', name: 'Community Collections', url: '', description: '', listings: 0 },
]

const pptx = makeSkill({
  slug: 'pptx',
  name: 'PPTX',
  publisher: 'Anthropic',
  publisherId: 'anthropics',
  repo: 'anthropics/skills',
  category: 'documents-office',
  description: 'Use this skill any time a .pptx file is involved.',
  installs: 246_000,
  catalogs: ['anthropic', 'community'],
})
const docx = makeSkill({
  slug: 'docx',
  name: 'DOCX',
  publisher: 'Anthropic',
  publisherId: 'anthropics',
  repo: 'anthropics/skills',
  category: 'documents-office',
  description: 'Create and edit Word documents.',
  catalogs: ['anthropic'],
})
const findSkills = makeSkill({
  slug: 'find-skills',
  name: 'Find Skills',
  publisher: 'Vercel',
  publisherId: 'vercel-labs',
  repo: 'vercel-labs/skills',
  category: 'ai-agent-engineering',
  description: 'Helps users discover and install agent skills.',
  installs: 4_100_000,
  catalogs: ['community'],
})
const react = makeSkill({
  slug: 'react-patterns',
  name: 'React Patterns',
  publisher: 'Acme',
  publisherId: 'acme',
  category: 'frontend-web',
  description: 'Component patterns for React apps. Mentions a pptx export once.',
  catalogs: ['community'],
})

const index = createIndex({ skills: [pptx, docx, findSkills, react], sources })

function state(overrides: Partial<QueryState> = {}): QueryState {
  return { ...DEFAULT_QUERY, ...overrides }
}

describe('tokenize', () => {
  it('lowercases, splits on whitespace and trims punctuation', () => {
    expect(tokenize('  React,  c++ "pdf" ')).toEqual(['react', 'c++', 'pdf'])
    expect(tokenize('')).toEqual([])
  })
})

describe('search and filters', () => {
  it('returns everything for an empty query', () => {
    expect(runQuery(index, state()).total).toBe(4)
  })

  it('requires every token to match (AND) across name, publisher and description', () => {
    expect(runQuery(index, state({ search: 'anthropic word' })).ordered.map((s) => s.slug)).toEqual(['docx'])
    expect(runQuery(index, state({ search: 'vercel zzz' })).total).toBe(0)
  })

  it('matches the category label so people can search by task area', () => {
    expect(runQuery(index, state({ search: 'frontend' })).ordered.map((s) => s.slug)).toEqual(['react-patterns'])
  })

  it('filters by category, catalog and creator', () => {
    expect(runQuery(index, state({ category: 'documents-office' })).total).toBe(2)
    expect(runQuery(index, state({ catalog: 'anthropic' })).total).toBe(2)
    expect(runQuery(index, state({ creator: 'vercel-labs' })).ordered).toEqual([findSkills])
  })

  it('reports facet counts that ignore their own filter', () => {
    const result = runQuery(index, state({ category: 'frontend-web' }))
    expect(result.total).toBe(1)
    expect(result.categoryCounts.get('documents-office')).toBe(2)
    expect(result.categoryCounts.get('frontend-web')).toBe(1)
    expect(result.catalogCounts.get('community')).toBe(1)
    expect(result.creatorCounts.get('anthropics')).toBeUndefined()
  })

  it('counts multi-catalog skills in every catalog they appear in', () => {
    const result = runQuery(index, state())
    expect(result.catalogCounts.get('anthropic')).toBe(2)
    expect(result.catalogCounts.get('community')).toBe(3)
  })
})

describe('sorting', () => {
  it('sorts by installs descending with unknown installs last', () => {
    const slugs = runQuery(index, state({ groupBy: 'none' })).ordered.map((s) => s.slug)
    expect(slugs.slice(0, 2)).toEqual(['find-skills', 'pptx'])
    expect(slugs.slice(2).sort()).toEqual(['docx', 'react-patterns'])
  })

  it('reverses with an ascending direction', () => {
    const slugs = runQuery(index, state({ groupBy: 'none', sortDirection: 'asc' })).ordered.map((s) => s.slug)
    expect(slugs.slice(-2)).toEqual(['pptx', 'find-skills'])
  })

  it('sorts by name using each key natural direction', () => {
    const result = runQuery(
      index,
      state({ groupBy: 'none', sortKey: 'name', sortDirection: DEFAULT_DIRECTION.name }),
    )
    expect(result.ordered.map((s) => s.name)).toEqual(['DOCX', 'Find Skills', 'PPTX', 'React Patterns'])
  })

  it('sorts by listing count', () => {
    const result = runQuery(index, state({ groupBy: 'none', sortKey: 'listings' }))
    expect(result.ordered[0]).toBe(pptx)
  })

  it('uses relevance to order skills with equal installs while searching', () => {
    const descriptionOnly = makeSkill({ slug: 'alpha-deploy', name: 'Alpha Deploy', description: 'Ship React apps.' })
    const nameMatch = makeSkill({ slug: 'react-tools', name: 'React Tools', description: 'Misc helpers.' })
    const local = createIndex({ skills: [descriptionOnly, nameMatch], sources })
    const byRelevance = runQuery(local, state({ groupBy: 'none', search: 'react' })).ordered.map((s) => s.slug)
    expect(byRelevance).toEqual(['react-tools', 'alpha-deploy'])
    // Without a search the same skills fall back to alphabetical order.
    const alphabetical = runQuery(local, state({ groupBy: 'none' })).ordered.map((s) => s.slug)
    expect(alphabetical).toEqual(['alpha-deploy', 'react-tools'])
  })

  it('exposes the best skill by the active sort as the default selection', () => {
    expect(runQuery(index, state()).top).toBe(findSkills)
    expect(runQuery(index, state({ search: 'nothing-matches' })).top).toBeUndefined()
  })
})

describe('best match', () => {
  const popular = makeSkill({ slug: 'markitdown', name: 'Markitdown', description: 'Converts files, including Azure Document Intelligence output.', installs: 9_000 })
  const named = makeSkill({ slug: 'azure-cost', name: 'Azure Cost', description: 'Estimate cloud spend.' })
  const local = createIndex({ skills: [popular, named], sources })

  it('ranks name matches above more popular description matches while searching', () => {
    const result = runQuery(local, state({ groupBy: 'none', search: 'azure' }))
    expect(result.ordered.map((s) => s.slug)).toEqual(['azure-cost', 'markitdown'])
    expect(result.top).toBe(named)
  })

  it('keeps an explicitly chosen sort while searching', () => {
    const result = runQuery(local, state({ groupBy: 'none', search: 'azure', sortKey: 'installs' }))
    expect(result.ordered.map((s) => s.slug)).toEqual(['markitdown', 'azure-cost'])
  })

  it('resolves the automatic sort from whether a search is active', () => {
    expect(effectiveSort(state())).toEqual({ key: 'installs', direction: 'desc' })
    expect(effectiveSort(state({ search: 'azure' }))).toEqual({ key: 'relevance', direction: 'desc' })
    expect(effectiveSort(state({ search: ' , ' }))).toEqual({ key: 'installs', direction: 'desc' })
    expect(effectiveSort(state({ search: 'azure', sortKey: 'name' }))).toEqual({ key: 'name', direction: 'asc' })
    expect(effectiveSort(state({ sortKey: 'installs', sortDirection: 'asc' }))).toEqual({ key: 'installs', direction: 'asc' })
  })

  it('falls back to the default sort when best match is pinned but the search is cleared', () => {
    expect(effectiveSort(state({ sortKey: 'relevance', sortDirection: 'asc' }))).toEqual({ key: 'installs', direction: 'desc' })
  })
})

describe('grouping', () => {
  it('groups by category in sidebar order and omits empty groups', () => {
    const groups = runQuery(index, state()).groups
    expect(groups.map((g) => g.label)).toEqual(['Documents & Office', 'Frontend & Web', 'AI & Agent Engineering'])
    expect(groups[0].skills.map((s) => s.slug)).toEqual(['pptx', 'docx'])
  })

  it('groups by publisher, largest group first', () => {
    const groups = runQuery(index, state({ groupBy: 'publisher' })).groups
    expect(groups[0].label).toBe('Anthropic')
    expect(groups[0].skills).toHaveLength(2)
  })

  it('groups by catalog using each skill primary catalog, in catalog order', () => {
    const groups = runQuery(index, state({ groupBy: 'catalog' })).groups
    expect(groups.map((g) => g.label)).toEqual(['Anthropic Skills', 'Community Collections'])
    expect(groups[0].skills.map((s) => s.slug)).toEqual(['pptx', 'docx'])
  })

  it('returns one unlabeled-style group when grouping is off', () => {
    const groups = runQuery(index, state({ groupBy: 'none' })).groups
    expect(groups).toHaveLength(1)
    expect(groups[0].skills).toHaveLength(4)
    expect(runQuery(index, state({ groupBy: 'none', search: 'zzz' })).groups).toEqual([])
  })

  it('groups by category by default, but lists results flat while searching unless a grouping is chosen', () => {
    expect(runQuery(index, state()).groupBy).toBe('category')
    expect(runQuery(index, state({ search: 'anthropic' })).groupBy).toBe('none')
    expect(runQuery(index, state({ search: ' , ' })).groupBy).toBe('category')
    expect(runQuery(index, state({ search: 'anthropic', groupBy: 'publisher' })).groupBy).toBe('publisher')
    expect(runQuery(index, state({ groupBy: 'none' })).groupBy).toBe('none')
  })
})

describe('helpers', () => {
  it('lists creators by skill count', () => {
    expect(listCreators([pptx, docx, findSkills, react])).toEqual([
      { id: 'anthropics', name: 'Anthropic', count: 2 },
      { id: 'acme', name: 'Acme', count: 1 },
      { id: 'vercel-labs', name: 'Vercel', count: 1 },
    ])
  })

  it('detects active filters', () => {
    expect(hasActiveFilters(DEFAULT_QUERY)).toBe(false)
    expect(hasActiveFilters(state({ search: '  ' }))).toBe(false)
    expect(hasActiveFilters(state({ creator: 'acme' }))).toBe(true)
  })
})
