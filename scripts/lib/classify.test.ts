import { describe, expect, it } from 'vitest'
import { CATEGORIES } from '../../src/domain/categories.ts'
import type { CategoryDefinition } from '../../src/domain/categories.ts'
import { classify, parentPathText, scoreCategories } from './classify.ts'

const category = (id: CategoryDefinition['id'], keywords: string[]): CategoryDefinition => ({ id, label: id, icon: 'x', color: '#000', keywords })

const input = (overrides: Partial<Parameters<typeof classify>[0]>) => ({ slug: 'x', name: 'X', description: '', dir: '', ...overrides })

describe('scoreCategories', () => {
  const docs = [category('documents-office', ['docx'])]

  it('weighs name 3, parent folders 2, and description 1', () => {
    const [score] = scoreCategories(input({ slug: 'docx', name: 'Docx', description: 'Edit docx files', dir: 'docx-team/skills/docx' }), docs)
    expect(score.score).toBe(3 + 2 + 1)
    expect(score.hits).toEqual(['name:docx', 'path:docx', 'desc:docx'])
  })

  it('counts a keyword once per field however often it repeats', () => {
    const [score] = scoreCategories(input({ description: 'docx docx docx' }), docs)
    expect(score.score).toBe(1)
  })

  it('matches whole words only, case-insensitively', () => {
    const ai = [category('ai-agent-engineering', ['ai'])]
    expect(scoreCategories(input({ description: 'Send an email to maintain the Chair' }), ai)[0].score).toBe(0)
    expect(scoreCategories(input({ description: 'Build AI features' }), ai)[0].score).toBe(1)
  })

  it('matches phrases across spaces and hyphens, once', () => {
    const coding = [category('coding-workflow', ['pull request'])]
    const [score] = scoreCategories(input({ slug: 'pull-request-helper', name: 'Pull Request Helper', description: 'Open a pull request, then another pull request' }), coding)
    expect(score.score).toBe(3 + 1)
  })

  it('treats regex characters in keywords literally', () => {
    const web = [category('frontend-web', ['next.js', 'ui/ux'])]
    expect(scoreCategories(input({ description: 'Use Next.js for UI/UX' }), web)[0].score).toBe(2)
    expect(scoreCategories(input({ description: 'nextXjs' }), web)[0].score).toBe(0)
  })

  it('ignores the boilerplate phrase "this skill" in descriptions', () => {
    const ai = [category('ai-agent-engineering', ['skill', 'skills'])]
    expect(scoreCategories(input({ description: 'Use this skill whenever the skill applies' }), ai)[0].score).toBe(0)
    expect(scoreCategories(input({ description: 'Teaches agent skills' }), ai)[0].score).toBe(1)
  })
})

describe('classify', () => {
  it('picks the highest score', () => {
    expect(classify(input({ slug: 'pptx', name: 'PPTX', description: 'Create slide decks', dir: 'skills/pptx' }))).toBe('documents-office')
    expect(classify(input({ slug: 'azure-compliance', name: 'Azure Compliance', description: 'Run compliance and security audits with azqr' }))).toBe('security-compliance')
  })

  it('breaks ties in favor of the earlier category', () => {
    // "react" scores 1 for Frontend & Web and "playwright" scores 1 for Testing & QA.
    expect(classify(input({ description: 'react and playwright' }))).toBe('frontend-web')
  })

  it('returns other when nothing matches', () => {
    expect(classify(input({ slug: 'zzz', name: 'Zzz', description: 'Nothing recognizable here' }))).toBe('other')
  })

  it('uses topic-bearing parent folders and skips generic ones', () => {
    expect(parentPathText('engineering-team/skills/code-reviewer')).toBe('engineering-team')
    expect(parentPathText('.github/plugins/azure-sdk-python/skills/x')).toBe('github azure-sdk-python')
    expect(parentPathText('marketing-skill/skills/x')).toBe('marketing')
    expect(parentPathText('x')).toBe('')
    expect(classify(input({ dir: 'marketing-skill/skills/x' }))).toBe('business-marketing')
  })

  it('covers every category id exactly once, ending with other', () => {
    const ids = CATEGORIES.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.at(-1)).toBe('other')
  })
})
