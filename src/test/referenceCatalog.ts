import curated from '../../scripts/data/curated-workflows.json'
import { CATEGORIES } from '../domain/categories.ts'
import type { CatalogData, CatalogSource, CategoryId, Skill, Workflow } from '../domain/types.ts'

/**
 * Development-only dataset that reproduces the state shown in the reference design
 * (2,085 skills, eight catalogs, the same category counts and the same first skills).
 * Everything except the eight named skills is generated filler. Open the app with
 * `?fixture=reference` in development to use it for visual comparisons.
 */

const sources: CatalogSource[] = [
  ['anthropic', 'Anthropic Skills'],
  ['openai', 'OpenAI Skills'],
  ['microsoft', 'Microsoft Skills'],
  ['github', 'GitHub Awesome Copilot'],
  ['vercel', 'Vercel Skills'],
  ['google-workspace', 'Google Workspace CLI'],
  ['minimax', 'MiniMax Skills'],
  ['community', 'Community Collections'],
].map(([id, name]) => ({ id, name, url: `https://example.com/${id}`, description: `${name} (reference fixture)`, listings: 0 }))

const CATEGORY_COUNTS: Record<CategoryId, number> = {
  'documents-office': 43,
  'design-ui-ux': 100,
  'frontend-web': 54,
  'mobile-desktop': 64,
  'coding-workflow': 301,
  'testing-qa': 94,
  'browser-automation': 43,
  'ai-agent-engineering': 268,
  'cloud-devops': 179,
  'sdks-apis': 163,
  'data-databases': 75,
  'security-compliance': 65,
  'video-image-audio': 142,
  'writing-communications': 58,
  'productivity-workplace': 174,
  'business-marketing': 130,
  'science-research': 90,
  other: 42,
}

function simpleWorkflow(): Workflow {
  return {
    nodes: [
      { id: 'a', kind: 'start', label: 'Task involves this file type' },
      { id: 'b', kind: 'step', label: 'Read the instructions' },
      { id: 'c', kind: 'step', label: 'Run the matching script' },
      { id: 'd', kind: 'step', label: 'Verify the result' },
      { id: 'e', kind: 'end', label: 'Task complete' },
    ],
    edges: [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'c', to: 'd' },
      { from: 'd', to: 'e' },
    ],
  }
}

function named(overrides: Partial<Skill> & Pick<Skill, 'slug' | 'name' | 'description' | 'publisher' | 'publisherId' | 'repo'>): Skill {
  return {
    id: `${overrides.repo}/${overrides.slug}`,
    category: 'documents-office',
    official: true,
    repoSkillCount: 20,
    sourceUrl: `https://github.com/${overrides.repo}/tree/HEAD/skills/${overrides.slug}`,
    installCommand: `npx skills add ${overrides.repo} --skill ${overrides.slug}`,
    installs: null,
    catalogs: ['anthropic'],
    ...overrides,
  }
}

const namedSkills: Skill[] = [
  named({
    slug: 'pptx',
    name: 'PPTX',
    description: 'Use this skill any time a .pptx or .potx file is involved in any way — as input, output, or both.',
    publisher: 'Anthropic',
    publisherId: 'anthropics',
    repo: 'anthropics/skills',
    installs: 246_000,
    catalogs: ['anthropic', 'github', 'vercel', 'community', 'microsoft'],
    workflow: simpleWorkflow(),
  }),
  named({
    slug: 'docx',
    name: 'DOCX',
    description: 'Create, read, edit, or manipulate Word documents (.docx files) or Word templates (.dotx files).',
    publisher: 'Anthropic',
    publisherId: 'anthropics',
    repo: 'anthropics/skills',
    catalogs: ['anthropic', 'github', 'community', 'microsoft'],
    workflow: simpleWorkflow(),
  }),
  named({
    slug: 'pdf',
    name: 'PDF',
    description:
      'Do anything with PDF files. This includes reading or extracting text/tables from PDFs, combining or merging multiple PDFs into one, splitting PDFs apart, rotating pages, adding watermarks, creating new PDFs, filling PDF forms, encrypting and decrypting PDFs, and extracting images.',
    publisher: 'Anthropic',
    publisherId: 'anthropics',
    repo: 'anthropics/skills',
    catalogs: ['anthropic', 'github', 'community', 'microsoft'],
    workflow: simpleWorkflow(),
  }),
  named({
    slug: 'xlsx',
    name: 'XLSX',
    description:
      'Use this skill any time a spreadsheet file is the primary input or output. This means any task where the user wants to: open, read, edit, or fix an existing .xlsx, .xlsm, .xltx, .csv, or .tsv file (for example, adding columns or computing formulas).',
    publisher: 'Anthropic',
    publisherId: 'anthropics',
    repo: 'anthropics/skills',
    catalogs: ['anthropic', 'github', 'community', 'microsoft'],
    workflow: simpleWorkflow(),
  }),
  named({
    slug: 'doc',
    name: 'Doc',
    description: 'Read, create, and edit .docx documents with formatting and layout fidelity.',
    publisher: 'OpenAI',
    publisherId: 'openai',
    repo: 'openai/skills',
    repoSkillCount: 44,
    catalogs: ['openai'],
  }),
  named({
    slug: 'gws-slides',
    name: 'Gws Slides',
    description: 'Read and write Google Slides presentations.',
    publisher: 'Google Workspace',
    publisherId: 'googleworkspace',
    repo: 'googleworkspace/cli',
    repoSkillCount: 95,
    catalogs: ['google-workspace'],
  }),
  named({
    slug: 'minimax-docx',
    name: 'Minimax DOCX',
    description: 'Professional DOCX document creation and editing using OpenXML SDK',
    publisher: 'MiniMax',
    publisherId: 'minimax-ai',
    repo: 'MiniMax-AI/skills',
    repoSkillCount: 23,
    catalogs: ['minimax'],
  }),
  named({
    slug: 'find-skills',
    name: 'Find Skills',
    description:
      'Helps users discover and install agent skills when they ask questions like "how do I do X", "find a skill for X", "is there a skill that can…", or express interest in extending capabilities.',
    publisher: 'Vercel',
    publisherId: 'vercel-labs',
    repo: 'vercel-labs/skills',
    repoSkillCount: 14,
    category: 'ai-agent-engineering',
    installs: 4_100_000,
    catalogs: ['vercel', 'community'],
    workflow: curated['vercel-labs/skills/find-skills'] as Workflow,
  }),
]

function buildFiller(): Skill[] {
  const taken = new Map<CategoryId, number>()
  for (const skill of namedSkills) taken.set(skill.category, (taken.get(skill.category) ?? 0) + 1)

  const filler: Skill[] = []
  let creator = 0
  for (const category of CATEGORIES) {
    const missing = CATEGORY_COUNTS[category.id] - (taken.get(category.id) ?? 0)
    for (let n = 1; n <= missing; n += 1) {
      const id = String(creator % 391).padStart(3, '0')
      creator += 1
      const slug = `zz-${category.id}-${String(n).padStart(3, '0')}`
      filler.push({
        id: `creator-${id}/skills/${slug}`,
        slug,
        name: `Zz ${category.label} ${n}`,
        description: 'Generated filler that keeps the reference counts accurate.',
        category: category.id,
        publisher: `Creator ${id}`,
        publisherId: `creator-${id}`,
        official: false,
        repo: `creator-${id}/skills`,
        repoSkillCount: 1,
        sourceUrl: `https://github.com/creator-${id}/skills`,
        installCommand: `npx skills add creator-${id}/skills --skill ${slug}`,
        installs: null,
        catalogs: ['community'],
      })
    }
  }
  return filler
}

export const referenceCatalog: CatalogData = {
  generatedAt: '2026-12-22T00:00:00.000Z',
  sources,
  stats: { skills: 2085, listings: 2509, duplicatesMerged: 402, creators: 396, catalogs: 8 },
  skills: [...namedSkills, ...buildFiller()],
}
