import { describe, expect, it } from 'vitest'
import { areSameSkill, compareCandidates, descriptionHead, descriptionTokens, jaccard, mergeListings, normalizeSlug } from './merge.ts'
import type { Candidate } from './merge.ts'
import type { Listing } from './types.ts'

function candidate(repo: string, slug: string, description: string, extra: Partial<Candidate> = {}): Candidate {
  const listing: Listing = { catalogId: 'community', repo, slug, description, dir: `skills/${slug}`, body: '', repoSkillCount: 1, branch: 'main' }
  return { listing, official: false, catalogIndex: 0, repoIndex: 0, ...extra }
}

describe('similarity helpers', () => {
  it('normalizes slugs to lowercase alphanumerics', () => {
    expect(normalizeSlug('Foo_Bar-1.x')).toBe('foobar1x')
  })

  it('tokenizes without stop words and skill boilerplate', () => {
    expect([...descriptionTokens('Use this skill when the user asks to deploy Docker apps')].sort()).toEqual(['apps', 'deploy', 'docker'])
  })

  it('computes the Jaccard index and treats empty sets as dissimilar', () => {
    expect(jaccard(new Set(['a', 'b', 'c']), new Set(['b', 'c', 'd']))).toBeCloseTo(0.5)
    expect(jaccard(new Set(), new Set(['a']))).toBe(0)
  })

  it('splits a description before its trigger list', () => {
    expect(descriptionHead('Does a thing. WHEN: a, b')).toBe('Does a thing. ')
    expect(descriptionHead('Does a thing. Use this skill when asked.')).toBe('Does a thing. ')
    expect(descriptionHead('Use when asked')).toBe('Use when asked')
  })
})

describe('areSameSkill', () => {
  it('accepts identical descriptions even when stop words dominate', () => {
    expect(areSameSkill('Use it when you can.', 'use it   when you CAN.')).toBe(true)
  })

  it('accepts descriptions with a token Jaccard of at least 0.6', () => {
    const a = 'Create effective agent configuration files with consistent structure and validation'
    const b = 'Create effective agent configuration files with consistent structure and linting'
    expect(areSameSkill(a, b)).toBe(true)
  })

  it('rejects same-slug skills that differ in meaning', () => {
    expect(areSameSkill('Deploy a React application to Vercel with preview URLs', 'Deploy database schema migrations to PostgreSQL clusters')).toBe(false)
  })

  it('compares the lead of descriptions whose trigger lists differ', () => {
    const lead = 'Analyze Azure resource groups and generate detailed Mermaid architecture diagrams showing the relationships between individual resources.'
    const a = `${lead} Use this skill when the user asks for a diagram of their Azure resources or help in understanding how the resources relate to each other.`
    const b = `${lead} WHEN: create architecture diagram, visualize Azure resources, show resource relationships, generate Mermaid diagram, analyze resource group, diagram my resources, architecture visualization, resource topology, map Azure infrastructure.`
    expect(jaccard(descriptionTokens(a), descriptionTokens(b))).toBeLessThan(0.6)
    expect(areSameSkill(a, b)).toBe(true)
  })
})

describe('mergeListings', () => {
  it('merges true duplicates and keeps the earlier catalog as canonical', () => {
    const description = 'Guide for creating high-quality MCP servers that let LLMs interact with external services'
    const groups = mergeListings([
      candidate('b/skills', 'mcp-builder', description, { catalogIndex: 2 }),
      candidate('a/skills', 'mcp-builder', `${description}.`, { catalogIndex: 1 }),
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].canonical.listing.repo).toBe('a/skills')
    expect(groups[0].members.map((member) => member.listing.repo)).toEqual(['a/skills', 'b/skills'])
  })

  it('keeps same-slug skills with different meanings apart', () => {
    const groups = mergeListings([
      candidate('a/x', 'deploy', 'Deploy a React application to Vercel with preview URLs'),
      candidate('b/y', 'deploy', 'Deploy database schema migrations to PostgreSQL clusters', { repoIndex: 1 }),
    ])
    expect(groups).toHaveLength(2)
  })

  it('never merges two listings from the same repo', () => {
    const groups = mergeListings([candidate('a/x', 'foo-bar', 'Identical description here'), candidate('a/x', 'foobar', 'Identical description here')])
    expect(groups).toHaveLength(2)
  })

  it('prefers official publishers, then earlier catalogs, then longer descriptions', () => {
    const official = candidate('o/x', 's', 'short', { official: true, catalogIndex: 5 })
    const early = candidate('e/x', 's', 'short', { catalogIndex: 0 })
    const longer = candidate('l/x', 's', 'a much longer description', { catalogIndex: 0 })
    expect([early, longer, official].sort(compareCandidates).map((c) => c.listing.repo)).toEqual(['o/x', 'l/x', 'e/x'])
  })

  it('falls back to repo order for fully tied duplicates', () => {
    const description = 'Exactly the same description'
    const groups = mergeListings([candidate('z/x', 's', description, { repoIndex: 2 }), candidate('a/x', 's', description, { repoIndex: 1 })])
    expect(groups[0].canonical.listing.repo).toBe('a/x')
  })
})
