import { describe, expect, it } from 'vitest'
import { assembleCatalog } from './assemble.ts'
import type { AssembleInput } from './assemble.ts'
import { installKey } from './installs.ts'
import type { CatalogConfig, Listing } from './types.ts'
import { validateCatalog } from './validate.ts'

const catalogs: CatalogConfig[] = [
  { id: 'anthropic', name: 'Anthropic Skills', url: 'https://github.com/anthropics/skills', description: 'First party.', license: 'Mixed', repos: [{ repo: 'anthropics/skills', license: 'Mixed' }] },
  {
    id: 'community',
    name: 'Community',
    url: 'https://example.com',
    description: 'Independent authors.',
    license: 'MIT',
    repos: [{ repo: 'acme/tools', license: 'MIT', aliases: ['acme/old-tools'] }, { repo: 'zed/extras', license: 'MIT' }],
  },
  { id: 'empty', name: 'Empty', url: 'https://example.com/empty', description: 'Nothing listed.', license: 'MIT', repos: [{ repo: 'nobody/none', license: 'MIT' }] },
]

function listing(catalogId: string, repo: string, slug: string, description: string, dir = `skills/${slug}`, body = ''): Listing {
  return { catalogId, repo, slug, description, dir, body, repoSkillCount: 3, branch: 'main' }
}

const pptxDescription = 'Create slide decks and presentations with PowerPoint files'
const workflowBody = '## Workflow\n1. Read the brief.\n2. Draft the outline.\n3. Build the slides.'

function input(overrides: Partial<AssembleInput> = {}): AssembleInput {
  return {
    catalogs,
    listings: [
      listing('anthropic', 'anthropics/skills', 'pptx', pptxDescription, 'skills/pptx', workflowBody),
      listing('community', 'acme/tools', 'pptx', pptxDescription),
      listing('community', 'acme/tools', 'deploy', 'Deploy a React application to Vercel'),
      listing('community', 'zed/extras', 'deploy', 'Deploy database schema migrations to PostgreSQL clusters', 'skills/my skill'),
      listing('community', 'zed/extras', 'solo', 'Something unique'),
    ],
    installs: new Map([
      [installKey('anthropics/skills', 'pptx'), 284008],
      [installKey('acme/old-tools', 'deploy'), 99],
    ]),
    overrides: {},
    curated: {},
    now: '2026-12-22T00:00:00.000Z',
    ...overrides,
  }
}

describe('assembleCatalog', () => {
  const { data, warnings } = assembleCatalog(input())
  const byId = (id: string) => data.skills.find((skill) => skill.id === id)!

  it('merges duplicates, sorts by id, and computes the header stats', () => {
    expect(data.skills.map((skill) => skill.id)).toEqual(['acme/tools/deploy', 'anthropics/skills/pptx', 'zed/extras/deploy', 'zed/extras/solo'])
    expect(data.stats).toEqual({ skills: 4, listings: 5, duplicatesMerged: 1, creators: 3, catalogs: 2 })
    expect(warnings).toEqual([])
  })

  it('lists only catalogs that contributed listings, in catalog order', () => {
    expect(data.sources.map((source) => [source.id, source.listings])).toEqual([
      ['anthropic', 1],
      ['community', 4],
    ])
  })

  it('makes the official publisher canonical and lists the canonical catalog first', () => {
    const pptx = byId('anthropics/skills/pptx')
    expect(pptx).toMatchObject({ publisher: 'Anthropic', publisherId: 'anthropics', official: true, category: 'documents-office' })
    expect(pptx.catalogs).toEqual(['anthropic', 'community'])
    expect(pptx.installCommand).toBe('npx skills add anthropics/skills --skill pptx')
    expect(pptx.sourceUrl).toBe('https://github.com/anthropics/skills/tree/main/skills/pptx')
  })

  it('does not badge community collections hosted by an official publisher', () => {
    const { data: hosted } = assembleCatalog(
      input({
        listings: [
          listing('community', 'github/awesome-copilot', 'azure-cost', 'Estimate Azure costs for a workload'),
          listing('community', 'github/copilot-cli', 'tui', 'Drive the terminal interface'),
        ],
        installs: new Map(),
      }),
    )
    expect(Object.fromEntries(hosted.skills.map((skill) => [skill.id, skill.official]))).toEqual({
      'github/awesome-copilot/azure-cost': false,
      'github/copilot-cli/tui': true,
    })
  })

  it('fills installs by repo and slug, including repo aliases', () => {
    expect(byId('anthropics/skills/pptx').installs).toBe(284008)
    expect(byId('acme/tools/deploy').installs).toBe(99)
    expect(byId('zed/extras/solo').installs).toBeNull()
  })

  it('encodes folder names in source links', () => {
    expect(byId('zed/extras/deploy').sourceUrl).toBe('https://github.com/zed/extras/tree/main/skills/my%20skill')
  })

  it('generates workflows from the body of the canonical listing', () => {
    expect(byId('anthropics/skills/pptx').workflow?.nodes.filter((node) => node.kind === 'step')).toHaveLength(3)
    expect(byId('acme/tools/deploy').workflow).toBeUndefined()
  })

  it('produces data that passes validation', () => {
    expect(validateCatalog(data)).toEqual([])
  })

  it('prefers curated workflows and exact or pattern category overrides, and warns about stale entries', () => {
    const curated = {
      'anthropics/skills/pptx': {
        nodes: [
          { id: 'start', kind: 'start' as const, label: 'Begin' },
          { id: 'one', kind: 'step' as const, label: 'Only step' },
          { id: 'end', kind: 'end' as const, label: 'Finish' },
        ],
        edges: [
          { from: 'start', to: 'one' },
          { from: 'one', to: 'end' },
        ],
      },
      'ghost/repo/skill': { nodes: [], edges: [] },
    }
    const result = assembleCatalog(input({ curated, overrides: { 'zed/extras/*': 'testing-qa', 'zed/extras/solo': 'security-compliance', 'nobody/*': 'other' } }))
    const skill = (id: string) => result.data.skills.find((candidate) => candidate.id === id)!
    expect(skill('anthropics/skills/pptx').workflow).toBe(curated['anthropics/skills/pptx'])
    expect(skill('zed/extras/deploy').category).toBe('testing-qa')
    expect(skill('zed/extras/solo').category).toBe('security-compliance')
    expect(result.warnings).toEqual(['curated workflow for unknown skill "ghost/repo/skill"'])
    expect(result.unusedOverrides).toEqual(['nobody/*'])
  })

  it('records the installs snapshot ahead of the skills', () => {
    const snapshot = { source: 'skills.sh leaderboard', url: 'https://www.skills.sh/', capturedAt: '2026-12-22T10:00:00.000Z', skills: 600 }
    const result = assembleCatalog(input({ installsSnapshot: snapshot }))
    expect(Object.keys(result.data)).toEqual(['generatedAt', 'sources', 'stats', 'installsSnapshot', 'skills'])
  })
})

describe('assembleCatalog with a leaderboard catalog', () => {
  const config = (id: string, repos: string[], leaderboard = false): CatalogConfig => ({
    id,
    name: id,
    url: `https://example.com/${id}`,
    description: `The ${id} catalog.`,
    license: 'MIT',
    ...(leaderboard ? { leaderboard: true } : {}),
    repos: repos.map((repo) => ({ repo, license: 'MIT' })),
  })
  // Config order is deliberately not alphabetical: alpha, zulu, mike, skills-sh.
  const configs = [config('alpha', ['a/skills']), config('zulu', ['z/skills']), config('mike', ['m/skills']), config('skills-sh', [], true)]
  const description = 'Guide for creating high-quality MCP servers that let LLMs interact with external services'
  const listings = [
    listing('alpha', 'a/skills', 'mcp-builder', description),
    listing('zulu', 'z/skills', 'mcp-builder', description),
    listing('mike', 'm/skills', 'mcp-builder', description),
    listing('skills-sh', 'a/skills', 'mcp-builder', description),
    listing('zulu', 'z/skills', 'solo', 'Something that only the zulu catalog has'),
    listing('skills-sh', 'z/skills', 'solo', 'Something that only the zulu catalog has'),
    listing('skills-sh', 'newcomer/tools', 'thing', 'A skill that only the leaderboard knows'),
  ]
  const { data } = assembleCatalog({
    catalogs: configs,
    listings,
    installs: new Map([[installKey('newcomer/tools', 'thing'), 1234]]),
    overrides: {},
    curated: {},
    now: '2026-12-22T00:00:00.000Z',
  })
  const byId = (id: string) => data.skills.find((skill) => skill.id === id)!

  it('merges a leaderboard copy into its original, listing the canonical catalog first and the rest in config order', () => {
    expect(byId('a/skills/mcp-builder').catalogs).toEqual(['alpha', 'zulu', 'mike', 'skills-sh'])
    expect(byId('z/skills/solo').catalogs).toEqual(['zulu', 'skills-sh'])
  })

  it('keeps skills that only the leaderboard lists, with their install count', () => {
    expect(byId('newcomer/tools/thing')).toMatchObject({ catalogs: ['skills-sh'], installs: 1234, official: false })
  })

  it('counts leaderboard listings in the stats and the sources', () => {
    expect(data.sources.map((source) => [source.id, source.listings])).toEqual([
      ['alpha', 1],
      ['zulu', 2],
      ['mike', 1],
      ['skills-sh', 3],
    ])
    expect(data.stats).toEqual({ skills: 3, listings: 7, duplicatesMerged: 4, creators: 3, catalogs: 4 })
  })

  it('passes validation', () => {
    expect(validateCatalog(data)).toEqual([])
  })

  it('leaves the leaderboard out of the sources when it contributed nothing', () => {
    const result = assembleCatalog({ catalogs: configs, listings: listings.filter((l) => l.catalogId !== 'skills-sh'), installs: new Map(), overrides: {}, curated: {}, now: data.generatedAt })
    expect(result.data.sources.map((source) => source.id)).toEqual(['alpha', 'zulu', 'mike'])
    expect(result.data.stats.catalogs).toBe(3)
    expect(validateCatalog(result.data)).toEqual([])
  })
})
