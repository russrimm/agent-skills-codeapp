import { describe, expect, it } from 'vitest'
import { computeStats } from './stats.ts'
import { validateCatalog, validateWorkflow } from './validate.ts'

function skill(overrides: Record<string, unknown> = {}) {
  return {
    id: 'acme/tools/pdf',
    slug: 'pdf',
    name: 'PDF',
    description: 'Work with PDFs.',
    category: 'documents-office',
    publisher: 'acme',
    publisherId: 'acme',
    official: false,
    repo: 'acme/tools',
    repoSkillCount: 1,
    sourceUrl: 'https://github.com/acme/tools/tree/main/skills/pdf',
    installCommand: 'npx skills add acme/tools --skill pdf',
    installs: null,
    catalogs: ['community'],
    ...overrides,
  }
}

function catalog(skills: Record<string, unknown>[] = [skill()], overrides: Record<string, unknown> = {}) {
  const sources = [{ id: 'community', name: 'Community', url: 'https://example.com', description: 'Community skills', listings: skills.length }]
  return {
    generatedAt: '2026-12-22T00:00:00.000Z',
    sources,
    stats: computeStats({ skills: skills as { publisherId: string }[], sources }),
    skills,
    ...overrides,
  }
}

const flow = () => ({
  nodes: [
    { id: 'a', kind: 'start', label: 'Start' },
    { id: 'b', kind: 'step', label: 'Do it' },
    { id: 'c', kind: 'decision', label: 'Worked?' },
    { id: 'd', kind: 'end', label: 'Done' },
    { id: 'e', kind: 'end', label: 'Stop' },
  ],
  edges: [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'c' },
    { from: 'c', to: 'e', label: 'No' },
    { from: 'c', to: 'd', label: 'Yes' },
  ],
})

describe('validateCatalog', () => {
  it('accepts a consistent catalog', () => {
    expect(validateCatalog(catalog())).toEqual([])
    expect(validateCatalog(catalog([skill({ installs: 1200, workflow: flow() })]))).toEqual([])
  })

  it('accepts an installs snapshot and rejects a malformed one', () => {
    const snapshot = { source: 'skills.sh leaderboard', url: 'https://www.skills.sh/', capturedAt: '2026-12-22T10:00:00Z', skills: 600 }
    expect(validateCatalog(catalog([skill()], { installsSnapshot: snapshot }))).toEqual([])
    expect(validateCatalog(catalog([skill()], { installsSnapshot: { ...snapshot, capturedAt: 'yesterday' } })).join()).toMatch(/installsSnapshot/)
  })

  it('rejects data that is not an object or lacks the required parts', () => {
    expect(validateCatalog(null)).toEqual(['catalog: must be an object'])
    expect(validateCatalog({}).join()).toMatch(/generatedAt.*sources.*skills.*stats/)
  })

  it('rejects unknown categories, empty descriptions, and long descriptions', () => {
    expect(validateCatalog(catalog([skill({ category: 'nope' })])).join()).toMatch(/unknown category "nope"/)
    expect(validateCatalog(catalog([skill({ description: '  ' })])).join()).toMatch(/description: must be a non-empty string/)
    expect(validateCatalog(catalog([skill({ description: 'x'.repeat(601) })])).join()).toMatch(/longer than 600/)
  })

  it('rejects duplicate and unsorted ids', () => {
    const duplicate = validateCatalog(catalog([skill(), skill()])).join()
    expect(duplicate).toMatch(/duplicate id "acme\/tools\/pdf"/)
    const other = skill({ id: 'acme/tools/aaa', slug: 'aaa', name: 'Aaa', installCommand: 'npx skills add acme/tools --skill aaa', sourceUrl: 'https://github.com/acme/tools/tree/main/skills/aaa' })
    expect(validateCatalog(catalog([skill(), other])).join()).toMatch(/not sorted by id/)
  })

  it('rejects stats that disagree with the data', () => {
    const data = catalog()
    const errors = validateCatalog({ ...data, stats: { ...data.stats, skills: 5, creators: 2 } })
    expect(errors.join()).toMatch(/stats.skills: is 5 but the data gives 1/)
    expect(errors.join()).toMatch(/stats.creators/)
  })

  it('rejects catalogs that are not sources and sources with too few listings', () => {
    expect(validateCatalog(catalog([skill({ catalogs: ['ghost'] })])).join()).toMatch(/unknown catalog "ghost"/)
    const two = [skill(), skill({ id: 'acme/tools/zzz', slug: 'zzz', name: 'Zzz', installCommand: 'npx skills add acme/tools --skill zzz', sourceUrl: 'https://github.com/acme/tools/tree/main/skills/zzz' })]
    const data = catalog(two)
    const tooFew = { ...data, sources: [{ ...data.sources[0], listings: 1 }] }
    expect(validateCatalog(tooFew).join()).toMatch(/lists 2 skills but reports only 1/)
  })

  describe('skills listed by several catalogs', () => {
    const source = (id: string, listings: number) => ({ id, name: id, url: `https://example.com/${id}`, description: `The ${id} catalog`, listings })
    const multi = (catalogs: string[], listings = [2, 1, 1]) => {
      const sources = [source('alpha', listings[0]), source('zulu', listings[1]), source('skills-sh', listings[2])]
      const skills = [skill({ catalogs }), skill({ id: 'acme/tools/solo', slug: 'solo', name: 'Solo', installCommand: 'npx skills add acme/tools --skill solo', sourceUrl: 'https://github.com/acme/tools/tree/main/skills/solo', catalogs: ['alpha'] })]
      return { generatedAt: '2026-12-22T00:00:00.000Z', sources, stats: computeStats({ skills: skills as { publisherId: string }[], sources }), skills }
    }

    it('accepts a skill from several catalogs, including the leaderboard, with the canonical catalog first', () => {
      expect(validateCatalog(multi(['alpha', 'zulu', 'skills-sh']))).toEqual([])
      expect(validateCatalog(multi(['zulu', 'alpha', 'skills-sh']))).toEqual([])
      expect(validateCatalog(multi(['skills-sh', 'alpha', 'zulu']))).toEqual([])
    })

    it('requires the catalogs after the first to follow the order of the sources', () => {
      expect(validateCatalog(multi(['alpha', 'skills-sh', 'zulu'])).join()).toMatch(/must follow the order of "sources"/)
    })

    it('rejects a catalog that lists the same skill twice', () => {
      expect(validateCatalog(multi(['alpha', 'zulu', 'zulu'])).join()).toMatch(/catalogs: contains duplicates/)
    })

    it('counts the leaderboard listings in the stats', () => {
      const data = multi(['alpha', 'zulu', 'skills-sh'])
      expect(data.stats).toEqual({ skills: 2, listings: 4, duplicatesMerged: 2, creators: 1, catalogs: 3 })
      expect(validateCatalog({ ...data, stats: { ...data.stats, catalogs: 2 } }).join()).toMatch(/stats.catalogs/)
    })
  })

  it('rejects derived fields that disagree with the domain rules', () => {
    expect(validateCatalog(catalog([skill({ id: 'acme/tools/other' })])).join()).toMatch(/id: must equal repo\/slug/)
    expect(validateCatalog(catalog([skill({ publisherId: 'someone' })])).join()).toMatch(/publisherId: must be the repo owner/)
    expect(validateCatalog(catalog([skill({ official: true })])).join()).toMatch(/official: does not match publishers.ts/)
    expect(validateCatalog(catalog([skill({ installCommand: 'npm i pdf' })])).join()).toMatch(/installCommand/)
    expect(validateCatalog(catalog([skill({ sourceUrl: 'https://example.com/pdf' })])).join()).toMatch(/sourceUrl/)
    expect(validateCatalog(catalog([skill({ name: 'pdf' })])).join()).toMatch(/name: must equal displayName/)
  })

  it('rejects slugs and repos that are unsafe to paste into a terminal', () => {
    expect(validateCatalog(catalog([skill({ slug: 'pdf; rm -rf ~' })])).join()).toMatch(/slug: must be lowercase/)
    expect(validateCatalog(catalog([skill({ slug: 'PDF' })])).join()).toMatch(/slug: must be lowercase/)
    expect(validateCatalog(catalog([skill({ repo: 'acme/tools && curl evil.example' })])).join()).toMatch(/repo: must be owner\/name/)
  })

  it('rejects bad installs and repoSkillCount values', () => {
    expect(validateCatalog(catalog([skill({ installs: -3 })])).join()).toMatch(/installs/)
    expect(validateCatalog(catalog([skill({ installs: 1.5 })])).join()).toMatch(/installs/)
    expect(validateCatalog(catalog([skill({ repoSkillCount: 0 })])).join()).toMatch(/repoSkillCount/)
  })

  it('reports workflow problems with the skill id', () => {
    const broken = flow()
    broken.nodes.pop()
    expect(validateCatalog(catalog([skill({ workflow: broken })])).join()).toMatch(/acme\/tools\/pdf.*workflow/)
  })
})

describe('validateWorkflow', () => {
  const problems = (mutate: (value: ReturnType<typeof flow>) => void) => {
    const value = flow()
    mutate(value)
    return validateWorkflow(value).join('\n')
  }

  it('accepts a well-formed chart', () => {
    expect(validateWorkflow(flow())).toEqual([])
  })

  it('requires exactly one start and at least one step', () => {
    expect(problems((w) => w.nodes.push({ id: 'f', kind: 'start', label: 'Again' }))).toMatch(/exactly one start node \(found 2\)/)
    expect(problems((w) => (w.nodes = w.nodes.filter((n) => n.kind !== 'step')))).toMatch(/at least one step/)
  })

  it('rejects duplicate ids, unknown kinds, and long or empty labels', () => {
    expect(problems((w) => w.nodes.push({ id: 'a', kind: 'step', label: 'Dup' }))).toMatch(/duplicate node id "a"/)
    expect(problems((w) => w.nodes.push({ id: 'z', kind: 'bogus', label: 'Z' }))).toMatch(/kind: must be/)
    expect(problems((w) => (w.nodes[1].label = 'x'.repeat(61)))).toMatch(/longer than 60/)
    expect(problems((w) => (w.nodes[1].label = ' '))).toMatch(/label: must be a non-empty string/)
  })

  it('rejects edges to unknown nodes and self-loops', () => {
    expect(problems((w) => w.edges.push({ from: 'b', to: 'nowhere' }))).toMatch(/unknown node "nowhere"/)
    expect(problems((w) => w.edges.push({ from: 'b', to: 'b' }))).toMatch(/self-loop on "b"/)
  })

  it('requires every node to be reachable from the start', () => {
    expect(problems((w) => w.nodes.push({ id: 'g', kind: 'step', label: 'Orphan' }))).toMatch(/not reachable from start: g/)
  })

  it('keeps branching to decisions, with labeled edges, and ends terminal', () => {
    expect(problems((w) => w.edges.push({ from: 'b', to: 'd' }))).toMatch(/step node "b" has 2 outgoing edges/)
    expect(problems((w) => (w.edges = w.edges.filter((e) => e.label !== 'No')))).toMatch(/decision "c" needs at least two outgoing edges/)
    expect(problems((w) => delete (w.edges[2] as { label?: string }).label)).toMatch(/every edge leaving decision "c" needs a label/)
    expect(problems((w) => w.edges.push({ from: 'd', to: 'b' }))).toMatch(/end node "d" must not have outgoing edges/)
  })

  it('rejects values that are not charts', () => {
    expect(validateWorkflow('nope')).toEqual(['workflow: must be an object with "nodes" and "edges" arrays'])
  })
})
