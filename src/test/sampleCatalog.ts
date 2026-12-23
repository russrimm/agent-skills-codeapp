import type { CatalogData, Workflow } from '../domain/types.ts'
import { makeSkill } from './fixtures.ts'

const flow: Workflow = {
  nodes: [
    { id: 'a', kind: 'start', label: 'Task begins' },
    { id: 'b', kind: 'step', label: 'Do the work' },
    { id: 'c', kind: 'decision', label: 'Looks right?' },
    { id: 'd', kind: 'end', label: 'Done' },
    { id: 'e', kind: 'end', label: 'Try again' },
  ],
  edges: [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'c' },
    { from: 'c', to: 'e', label: 'No' },
    { from: 'c', to: 'd', label: 'Yes' },
  ],
}

/** Small catalog with predictable ordering for component tests. */
export const sampleCatalog: CatalogData = {
  generatedAt: '2026-12-01T00:00:00.000Z',
  sources: [
    { id: 'anthropic', name: 'Anthropic Skills', url: 'https://example.com/anthropic', description: 'Official skills.', listings: 3 },
    { id: 'community', name: 'Community Collections', url: 'https://example.com/community', description: 'Shared skills.', listings: 3 },
  ],
  stats: { skills: 5, listings: 6, duplicatesMerged: 1, creators: 4, catalogs: 2 },
  installsSnapshot: { source: 'skills.sh leaderboard', url: 'https://www.skills.sh/', capturedAt: '2026-12-22T00:00:00.000Z', skills: 3 },
  skills: [
    makeSkill({
      slug: 'pptx',
      name: 'PPTX',
      description: 'Work with PowerPoint presentations.',
      category: 'documents-office',
      publisher: 'Anthropic',
      publisherId: 'anthropics',
      official: true,
      repo: 'anthropics/skills',
      installs: 246_000,
      catalogs: ['anthropic', 'community'],
      workflow: flow,
    }),
    makeSkill({
      slug: 'docx',
      name: 'DOCX',
      description: 'Create and edit Word documents.',
      category: 'documents-office',
      publisher: 'Anthropic',
      publisherId: 'anthropics',
      official: true,
      repo: 'anthropics/skills',
      catalogs: ['anthropic'],
    }),
    makeSkill({
      slug: 'find-skills',
      name: 'Find Skills',
      description: 'Helps users discover and install agent skills.',
      category: 'ai-agent-engineering',
      publisher: 'Vercel',
      publisherId: 'vercel-labs',
      official: true,
      repo: 'vercel-labs/skills',
      repoSkillCount: 14,
      installs: 4_100_000,
      catalogs: ['community'],
      workflow: flow,
    }),
    makeSkill({
      slug: 'react-patterns',
      name: 'React Patterns',
      description: 'Component patterns for React applications.',
      category: 'frontend-web',
      publisher: 'Acme',
      publisherId: 'acme',
      repo: 'acme/skills',
      installs: 1_200,
      catalogs: ['community'],
    }),
    makeSkill({
      slug: 'zig-tools',
      name: 'Zig Tools',
      description: 'Build helpers for Zig projects.',
      category: 'other',
      publisher: 'Zed',
      publisherId: 'zed',
      repo: 'zed/skills',
      catalogs: ['community'],
    }),
  ],
}
