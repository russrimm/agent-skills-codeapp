import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RepoCheckout } from './fetch-repos.ts'
import { discoverRepo } from './repo-discovery.ts'

const files = vi.hoisted(() => new Map<string, string>())
const readSkillFile = vi.hoisted(() => vi.fn(async (_checkout: unknown, skillPath: string) => files.get(skillPath) ?? null))
vi.mock('./fetch-repos.ts', () => ({ readSkillFile }))

const skill = (name: string, description = `Does ${name}.`) => `---\nname: ${name}\ndescription: ${description}\n---\nBody of ${name}`

function checkout(skillPaths: string[]): RepoCheckout {
  return { repo: 'acme/tools', dir: 'unused', branch: 'main', skillPaths, fromCache: true }
}

beforeEach(() => {
  files.clear()
  readSkillFile.mockClear()
})

describe('discoverRepo', () => {
  const paths = ['.claude/skills/hidden/SKILL.md', 'skills/pdf/SKILL.md', 'template/SKILL.md', 'tests/fixtures/x/SKILL.md']
  const load = () => {
    files.set('.claude/skills/hidden/SKILL.md', skill('hidden'))
    files.set('skills/pdf/SKILL.md', skill('pdf'))
    files.set('template/SKILL.md', skill('template-skill', 'Replace with a description.'))
    files.set('tests/fixtures/x/SKILL.md', skill('x'))
  }
  const run = (config = {}) => discoverRepo({ repo: 'Acme/Tools', catalogId: 'community', checkout: checkout(paths), config, offline: false })

  it('applies the path rules and the content filters, and reports what each dropped', async () => {
    load()
    const found = await run()
    expect(found.listings.map((l) => [l.catalogId, l.repo, l.slug, l.dir, l.branch])).toEqual([['community', 'Acme/Tools', 'pdf', 'skills/pdf', 'main']])
    expect(found).toMatchObject({ skillFiles: 4, kept: 2, unreadable: 0 })
    expect([...found.dropped]).toEqual([
      ['hidden-folder', 1],
      ['test-fixture', 1],
      ['template-placeholder', 1],
    ])
    expect(found.rejected).toEqual([{ path: 'template/SKILL.md', slug: 'template-skill', reason: 'template-placeholder' }])
  })

  it('keeps test fixtures out of reach for good, but not hidden folders', async () => {
    load()
    expect((await run()).excludedPaths).toEqual(['tests/fixtures/x/SKILL.md'])
  })

  it('reads the files the rules left out only when asked, and only once', async () => {
    load()
    const found = await run()
    expect(readSkillFile).toHaveBeenCalledTimes(2)

    const rescued = await found.rescue()
    expect(rescued.listings.map((l) => [l.slug, l.dir, l.repoSkillCount])).toEqual([['hidden', '.claude/skills/hidden', 1]])
    expect(readSkillFile).toHaveBeenCalledTimes(3)
    expect(readSkillFile).toHaveBeenLastCalledWith(expect.anything(), '.claude/skills/hidden/SKILL.md', false)

    expect(await found.rescue()).toBe(rescued)
    expect(readSkillFile).toHaveBeenCalledTimes(3)
  })

  it('lets a rescue reach paths outside the include globs, but still applies the content filters', async () => {
    load()
    files.set('other/extra/SKILL.md', skill('extra'))
    files.set('other/blank/SKILL.md', '---\nname: blank\n---\nNo description here.')
    const found = await discoverRepo({
      repo: 'Acme/Tools',
      catalogId: 'community',
      checkout: checkout([...paths, 'other/extra/SKILL.md', 'other/blank/SKILL.md']),
      config: { include: ['skills/**'] },
      offline: false,
    })
    expect(found.listings.map((l) => l.slug)).toEqual(['pdf'])
    const rescued = await found.rescue()
    expect(rescued.listings.map((l) => l.slug).sort()).toEqual(['extra', 'hidden'])
    expect(rescued.rejected.map((r) => [r.path, r.reason])).toEqual([
      ['other/blank/SKILL.md', 'no-description'],
      ['template/SKILL.md', 'template-placeholder'],
    ])
  })

  it('counts files it could not read', async () => {
    files.set('skills/pdf/SKILL.md', skill('pdf'))
    const found = await discoverRepo({ repo: 'Acme/Tools', catalogId: 'c', checkout: checkout(['skills/pdf/SKILL.md', 'skills/lost/SKILL.md']), config: {}, offline: true })
    expect(found.unreadable).toBe(1)
    expect(found.listings).toHaveLength(1)
  })
})
