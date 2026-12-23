import { describe, expect, it } from 'vitest'
import { parseCatalogs, loadCatalogs } from './catalogs.ts'
import { loadCategoryOverrides, resolveCategoryOverride, unusedOverrideKeys } from './overrides.ts'
import { CATALOGS_FILE, OVERRIDES_FILE } from './paths.ts'

describe('resolveCategoryOverride', () => {
  const overrides = { 'a/b/*': 'testing-qa', 'a/b/c*': 'other', 'a/b/cd': 'documents-office' } as const

  it('lets an exact id beat any pattern', () => {
    expect(resolveCategoryOverride(overrides, 'a/b/cd')).toBe('documents-office')
  })

  it('lets the longest matching pattern win', () => {
    expect(resolveCategoryOverride(overrides, 'a/b/cat')).toBe('other')
    expect(resolveCategoryOverride(overrides, 'a/b/zzz')).toBe('testing-qa')
  })

  it('returns undefined when nothing matches', () => {
    expect(resolveCategoryOverride(overrides, 'x/y/z')).toBeUndefined()
    expect(resolveCategoryOverride(overrides, 'a/b/c/d')).toBeUndefined()
  })

  it('reports keys that match no skill', () => {
    expect(unusedOverrideKeys({ 'a/b/*': 'other', 'a/b/gone': 'other', 'q/*': 'other' }, ['a/b/x', 'a/b/y'])).toEqual(['a/b/gone', 'q/*'])
  })
})

describe('data files', () => {
  it('loads the category overrides with valid category ids', () => {
    const overrides = loadCategoryOverrides(OVERRIDES_FILE)
    expect(overrides['vercel-labs/skills/find-skills']).toBe('ai-agent-engineering')
    expect(Object.keys(overrides).some((key) => key.includes('*'))).toBe(true)
    expect(loadCategoryOverrides(`${OVERRIDES_FILE}.missing`)).toEqual({})
  })

  it('loads the catalogs in priority order', () => {
    const catalogs = loadCatalogs(CATALOGS_FILE)
    expect(catalogs.map((catalog) => catalog.id)).toEqual(['anthropic', 'openai', 'microsoft', 'github', 'vercel', 'google-workspace', 'minimax', 'community'])
    expect(catalogs.every((catalog) => catalog.repos.every((repo) => repo.license.length > 0))).toBe(true)
  })
})

describe('parseCatalogs', () => {
  const catalog = (id: string, repos: unknown[]) => ({ id, name: id, url: 'https://example.com', description: 'd', license: 'MIT', repos })

  it('accepts string and object repo entries', () => {
    const [parsed] = parseCatalogs({ catalogs: [catalog('one', ['a/b', { repo: 'c/d', license: 'MIT', include: ['skills/**'], aliases: ['c/old'] }])] })
    expect(parsed.repos).toEqual([
      { repo: 'a/b', license: 'See repository' },
      { repo: 'c/d', license: 'MIT', aliases: ['c/old'], include: ['skills/**'] },
    ])
  })

  it('rejects malformed configuration', () => {
    expect(() => parseCatalogs({})).toThrow(/"catalogs" array/)
    expect(() => parseCatalogs({ catalogs: [catalog('One', ['a/b'])] })).toThrow(/lowercase letters/)
    expect(() => parseCatalogs({ catalogs: [catalog('one', ['not a repo'])] })).toThrow(/owner\/name/)
    expect(() => parseCatalogs({ catalogs: [catalog('one', [])] })).toThrow(/non-empty array/)
    expect(() => parseCatalogs({ catalogs: [catalog('one', [{ repo: 'a/b', include: 'x' }])] })).toThrow(/array of non-empty strings/)
  })

  it('rejects duplicate catalog ids and repositories regardless of case', () => {
    expect(() => parseCatalogs({ catalogs: [catalog('one', ['a/b']), catalog('one', ['c/d'])] })).toThrow(/duplicate catalog id/)
    expect(() => parseCatalogs({ catalogs: [catalog('one', ['a/b']), catalog('two', ['A/B'])] })).toThrow(/more than once/)
  })
})
