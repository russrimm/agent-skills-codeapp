import type { Skill } from '../domain/types.ts'

let counter = 0

export function makeSkill(overrides: Partial<Skill> = {}): Skill {
  counter += 1
  const slug = overrides.slug ?? `skill-${counter}`
  const repo = overrides.repo ?? 'acme/skills'
  return {
    id: `${repo}/${slug}`,
    slug,
    name: slug
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' '),
    description: 'A helpful skill.',
    category: 'other',
    publisher: 'Acme',
    publisherId: 'acme',
    official: false,
    repo,
    repoSkillCount: 1,
    sourceUrl: `https://github.com/${repo}/tree/HEAD/skills/${slug}`,
    installCommand: `npx skills add ${repo} --skill ${slug}`,
    installs: null,
    catalogs: ['community'],
    ...overrides,
  }
}
