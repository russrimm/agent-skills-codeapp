import { describe, expect, it, vi } from 'vitest'
import type { InstallEntry } from './installs.ts'
import { expandLeaderboard, planLeaderboard, unconfiguredRepos } from './leaderboard.ts'
import type { LeaderboardRepo } from './leaderboard.ts'
import type { RepoDiscovery } from './repo-discovery.ts'
import type { CatalogConfig, Listing } from './types.ts'

const entry = (source: string, skillId: string, installs = 100): InstallEntry => ({ source, skillId, name: skillId, installs })

function listing(catalogId: string, repo: string, slug: string, extra: Partial<Listing> = {}): Listing {
  return { catalogId, repo, slug, description: `Does ${slug}.`, dir: `skills/${slug}`, body: `Body of ${slug}`, repoSkillCount: 3, branch: 'main', ...extra }
}

function discovery(repo: string, listings: Listing[], extra: Partial<RepoDiscovery> = {}): RepoDiscovery {
  return {
    repo,
    skillFiles: listings.length,
    kept: listings.length,
    listings,
    dropped: new Map(),
    rejected: [],
    unreadable: 0,
    excludedPaths: [],
    rescue: async () => ({ listings: [], rejected: [] }),
    ...extra,
  }
}

const repos = (...pairs: [string, LeaderboardRepo][]) => new Map(pairs)

const catalogs: CatalogConfig[] = [
  {
    id: 'one',
    name: 'One',
    url: 'https://example.com/one',
    description: 'First catalog.',
    license: 'MIT',
    repos: [
      { repo: 'Acme/Tools', license: 'MIT', aliases: ['acme/old-tools'] },
      { repo: 'K-Dense-AI/sci', license: 'MIT' },
    ],
  },
  { id: 'board', name: 'Board', url: 'https://example.com/board', description: 'The leaderboard.', license: 'Per repository', leaderboard: true, repos: [] },
]

describe('unconfiguredRepos', () => {
  it('lists leaderboard repositories no catalog has, once each, in alphabetical order', () => {
    const entries = [entry('new/b', '1'), entry('new/b', '2'), entry('alpha/a', '3'), entry('acme/tools', 'x')]
    expect(unconfiguredRepos(entries, catalogs)).toEqual(['alpha/a', 'new/b'])
  })

  it('counts former names and other casings of a configured repository as configured', () => {
    expect(unconfiguredRepos([entry('acme/old-tools', 'x'), entry('ACME/TOOLS', 'y'), entry('k-dense-ai/sci', 'z')], catalogs)).toEqual([])
  })

  it('adopts the spelling of an owner a catalog already has, so one owner is not counted twice', () => {
    expect(unconfiguredRepos([entry('k-dense-ai/other', 'z')], catalogs)).toEqual(['K-Dense-AI/other'])
  })

  it('ignores sources that are not owner/name repository names', () => {
    expect(unconfiguredRepos([entry('not a repo', '1'), entry('../evil', '2'), entry('a/b;rm', '3'), entry('solo', '4')], catalogs)).toEqual([])
  })
})

describe('planLeaderboard', () => {
  it('needs nothing when no catalog is the leaderboard', () => {
    expect(planLeaderboard([catalogs[0]], [entry('new/b', '1')])).toEqual({ catalog: undefined, extraRepos: [], warnings: [] })
  })

  it('asks for the repositories that only the leaderboard knows', () => {
    const plan = planLeaderboard(catalogs, [entry('new/b', '1'), entry('acme/tools', '2')])
    expect(plan.catalog?.id).toBe('board')
    expect(plan.extraRepos).toEqual(['new/b'])
    expect(plan.warnings).toEqual([])
  })

  it('leaves the catalog out with a warning when there is no snapshot', () => {
    const plan = planLeaderboard(catalogs, null)
    expect(plan.catalog).toBeUndefined()
    expect(plan.extraRepos).toEqual([])
    expect(plan.warnings).toEqual(['the "Board" catalog is left out because it is built from the skills.sh snapshot'])
  })
})

describe('expandLeaderboard', () => {
  const pdf = listing('one', 'Acme/Tools', 'pdf', { description: 'Work with PDFs.', dir: 'docs/pdf', body: 'PDF body', branch: 'trunk', repoSkillCount: 17 })
  const configuredRepo = (extra: Partial<RepoDiscovery> = {}): LeaderboardRepo => ({
    configured: true,
    discovery: discovery('Acme/Tools', [pdf, listing('one', 'Acme/Tools', 'foo-bar')], extra),
  })

  describe('entries in a repository a catalog lists', () => {
    it('adds a second listing that copies the original under the leaderboard catalog', async () => {
      const result = await expandLeaderboard([entry('acme/tools', 'pdf')], repos(['acme/tools', configuredRepo()]), 'board')
      expect(result.listings).toEqual([{ ...pdf, catalogId: 'board' }])
      expect(result.listings[0]).toMatchObject({ description: 'Work with PDFs.', dir: 'docs/pdf', body: 'PDF body', branch: 'trunk', repoSkillCount: 17 })
      expect(pdf.catalogId).toBe('one')
      expect(result.found).toEqual({ inConfiguredRepos: 1, inNewRepos: 0, rescued: 0, duplicateEntries: 0 })
      expect(result.skipped).toEqual([])
    })

    it('finds the repository by any of its names and in any casing', async () => {
      const shared = configuredRepo()
      const names = repos(['acme/tools', shared], ['acme/old-tools', shared])
      const result = await expandLeaderboard([entry('Acme/Old-Tools', 'PDF')], names, 'board')
      expect(result.listings.map((l) => `${l.repo}/${l.slug}`)).toEqual(['Acme/Tools/pdf'])
    })

    it('tries the exact slug first, then the normalized slug', async () => {
      const result = await expandLeaderboard([entry('acme/tools', 'FOO-BAR'), entry('acme/tools', 'foo_bar')], repos(['acme/tools', configuredRepo()]), 'board')
      // The second entry resolves to the same skill, so it only counts as a repeat.
      expect(result.listings.map((l) => l.slug)).toEqual(['foo-bar'])
      expect(result.found.duplicateEntries).toBe(1)
      const loose = await expandLeaderboard([entry('acme/tools', 'foo_bar')], repos(['acme/tools', configuredRepo()]), 'board')
      expect(loose.listings.map((l) => l.slug)).toEqual(['foo-bar'])
    })

    it('does not guess when the normalized slug fits several skills', async () => {
      const twins = { configured: true, discovery: discovery('Acme/Tools', [listing('one', 'Acme/Tools', 'foo-bar'), listing('one', 'Acme/Tools', 'foobar')]) }
      const result = await expandLeaderboard([entry('acme/tools', 'foo_bar'), entry('acme/tools', 'foobar')], repos(['acme/tools', twins]), 'board')
      expect(result.listings.map((l) => l.slug)).toEqual(['foobar'])
      expect(result.skipped.map((s) => s.reason)).toEqual(['the name matches several skills in the repository'])
    })

    it('counts entries that repeat a skill instead of listing it twice', async () => {
      const result = await expandLeaderboard([entry('acme/tools', 'pdf'), entry('ACME/TOOLS', 'PDF')], repos(['acme/tools', configuredRepo()]), 'board')
      expect(result.listings).toHaveLength(1)
      expect(result.found.duplicateEntries).toBe(1)
    })
  })

  describe('entries in a repository no catalog lists', () => {
    const fresh = (): LeaderboardRepo => ({
      configured: false,
      discovery: discovery('new/tools', [listing('board', 'new/tools', 'a', { repoSkillCount: 3 }), listing('board', 'new/tools', 'b', { repoSkillCount: 3 }), listing('board', 'new/tools', 'c', { repoSkillCount: 3 })]),
    })

    it('keeps only the skills the leaderboard lists', async () => {
      const result = await expandLeaderboard([entry('new/tools', 'a'), entry('new/tools', 'c')], repos(['new/tools', fresh()]), 'board')
      expect(result.listings.map((l) => [l.catalogId, l.repo, l.slug, l.repoSkillCount])).toEqual([
        ['board', 'new/tools', 'a', 3],
        ['board', 'new/tools', 'c', 3],
      ])
      expect(result.found).toEqual({ inConfiguredRepos: 0, inNewRepos: 2, rescued: 0, duplicateEntries: 0 })
    })
  })

  describe('rescuing skills that the path rules left out', () => {
    const hidden = listing('board', 'new/tools', 'hidden-skill', { dir: '.claude/skills/hidden-skill', repoSkillCount: 1 })
    const rescue = vi.fn(async () => ({
      listings: [hidden],
      rejected: [{ path: 'template/SKILL.md', slug: 'template-skill', reason: 'template-placeholder' as const }],
    }))
    const target = (): LeaderboardRepo => ({
      configured: false,
      discovery: discovery('new/tools', [listing('board', 'new/tools', 'a'), listing('board', 'new/tools', 'b')], {
        skillFiles: 5,
        excludedPaths: ['tests/oracle/.claude/skills/audit/SKILL.md'],
        rescue,
      }),
    })

    it('takes a leaderboard-confirmed skill from a hidden folder and counts the repository as it does its other skills', async () => {
      const result = await expandLeaderboard([entry('new/tools', 'hidden-skill')], repos(['new/tools', target()]), 'board')
      expect(result.listings).toEqual([{ ...hidden, catalogId: 'board', repoSkillCount: 2 }])
      expect(result.found).toEqual({ inConfiguredRepos: 0, inNewRepos: 1, rescued: 1, duplicateEntries: 0 })
    })

    it('never takes a skill from a test fixture or past the placeholder filter', async () => {
      const result = await expandLeaderboard([entry('new/tools', 'audit'), entry('new/tools', 'template-skill')], repos(['new/tools', target()]), 'board')
      expect(result.listings).toEqual([])
      expect(result.skipped.map((s) => s.reason)).toEqual([
        'only found in an ignored folder (tests/oracle/.claude/skills/audit/SKILL.md)',
        'filtered out: template placeholder (template/SKILL.md)',
      ])
    })

    it('only looks for rescuable skills when an entry is missing from the repository', async () => {
      rescue.mockClear()
      await expandLeaderboard([entry('new/tools', 'a')], repos(['new/tools', target()]), 'board')
      expect(rescue).not.toHaveBeenCalled()
      await expandLeaderboard([entry('new/tools', 'gone')], repos(['new/tools', target()]), 'board')
      expect(rescue).toHaveBeenCalledTimes(1)
    })
  })

  describe('entries that cannot be found', () => {
    it('skips them with a reason and keeps going', async () => {
      const names = repos(
        ['acme/tools', configuredRepo()],
        ['gone/repo', { configured: false, error: 'repository not found, private, or renamed' }],
        ['empty/repo', { configured: false, discovery: discovery('empty/repo', [], { skillFiles: 0 }) }],
        ['fixtures/repo', { configured: false, discovery: discovery('fixtures/repo', [listing('board', 'fixtures/repo', 'a')], { skillFiles: 2, rejected: [{ path: 'b/SKILL.md', slug: 'b', reason: 'no-description' }] }) }],
      )
      const result = await expandLeaderboard(
        [
          entry('acme/tools', 'pdf'),
          entry('acme/tools', 'renamed-away', 50),
          entry('gone/repo', 'x', 40),
          entry('empty/repo', 'y', 30),
          entry('fixtures/repo', 'b', 20),
          entry('not a repo', 'z', 10),
        ],
        names,
        'board',
      )
      expect(result.listings.map((l) => l.slug)).toEqual(['pdf'])
      expect(result.skipped.map((s) => [s.entry.source, s.entry.skillId, s.reason])).toEqual([
        ['acme/tools', 'renamed-away', 'no skill with this name at HEAD (renamed or removed)'],
        ['gone/repo', 'x', 'clone failed: repository not found, private, or renamed'],
        ['empty/repo', 'y', 'repository has no SKILL.md files at HEAD'],
        ['fixtures/repo', 'b', 'filtered out: SKILL.md has no description (b/SKILL.md)'],
        ['not a repo', 'z', 'not a valid repository name'],
      ])
    })

    it('says when a skill was left out because its description is not in English', async () => {
      const names = repos([
        'new/tools',
        { configured: false, discovery: discovery('new/tools', [listing('board', 'new/tools', 'a')], { skillFiles: 2, rejected: [{ path: 'lark/SKILL.md', slug: 'lark', reason: 'not-english' }] }) },
      ])
      const result = await expandLeaderboard([entry('new/tools', 'lark')], names, 'board')
      expect(result.skipped.map((s) => s.reason)).toEqual(['filtered out: description is not in English (lark/SKILL.md)'])
    })
  })
})
