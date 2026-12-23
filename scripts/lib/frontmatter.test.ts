import { describe, expect, it } from 'vitest'
import { MAX_DESCRIPTION_LENGTH } from './limits.ts'
import { deriveSlug, normalizeDescription, parseSkillMarkdown } from './frontmatter.ts'

describe('parseSkillMarkdown', () => {
  it('reads a plain name and description and returns the body', () => {
    const parsed = parseSkillMarkdown('---\nname: pdf\ndescription: Work with PDF files.\n---\n# PDF\n\nBody')
    expect(parsed).toEqual({ name: 'pdf', description: 'Work with PDF files.', body: '# PDF\n\nBody', usedFallback: false })
  })

  it('folds multi-line values and block scalars', () => {
    const folded = parseSkillMarkdown('---\nname: a\ndescription: >-\n  First line\n  second line\n---\n')
    expect(folded.description).toBe('First line second line')
    const plain = parseSkillMarkdown('---\nname: a\ndescription: starts here\n  and continues here\n---\n')
    expect(plain.description).toBe('starts here and continues here')
  })

  it('keeps colons inside quoted values', () => {
    const parsed = parseSkillMarkdown('---\nname: "deploy"\ndescription: "Use when: the user asks to deploy"\n---\n')
    expect(parsed.name).toBe('deploy')
    expect(parsed.description).toBe('Use when: the user asks to deploy')
    expect(parsed.usedFallback).toBe(false)
  })

  it('returns nulls when there is no frontmatter or it never closes', () => {
    expect(parseSkillMarkdown('# Just markdown').description).toBeNull()
    expect(parseSkillMarkdown('---\nname: a\ndescription: b\n')).toMatchObject({ name: null, description: null })
  })

  it('falls back to a tolerant parser when the YAML is malformed', () => {
    const parsed = parseSkillMarkdown('---\nname: broken\ndescription: Use when: things break, then fix them\n---\nBody')
    expect(parsed.usedFallback).toBe(true)
    expect(parsed.name).toBe('broken')
    expect(parsed.description).toBe('Use when: things break, then fix them')
  })

  it('tolerant parsing joins indented continuation lines', () => {
    const parsed = parseSkillMarkdown('---\nname: x\ndescription: Do this: now\n  and later\n---\n')
    expect(parsed.usedFallback).toBe(true)
    expect(parsed.description).toBe('Do this: now and later')
  })

  it('handles a BOM, CRLF line endings, and non-string values', () => {
    const parsed = parseSkillMarkdown('\uFEFF---\r\nname: 42\r\ndescription:\r\n  - a\r\n  - b\r\n---\r\nBody')
    expect(parsed.name).toBe('42')
    expect(parsed.description).toBeNull()
    expect(parsed.body).toBe('Body')
  })
})

describe('normalizeDescription', () => {
  it('collapses whitespace and rejects blanks', () => {
    expect(normalizeDescription('  a \n b  ')).toBe('a b')
    expect(normalizeDescription('   ')).toBeNull()
    expect(normalizeDescription(null)).toBeNull()
  })

  it('strips inline-code and bold markers', () => {
    expect(normalizeDescription('Run `npx skills add` and **always** verify')).toBe('Run npx skills add and always verify')
  })

  it('caps long descriptions on a word boundary with an ellipsis', () => {
    const result = normalizeDescription('word '.repeat(300))!
    expect(result.length).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH)
    expect(result.endsWith('word…')).toBe(true)
  })
})

describe('deriveSlug', () => {
  const repo = 'Acme/Widget-Skill'

  it('lowercases a slug-like frontmatter name', () => {
    expect(deriveSlug({ frontmatterName: 'PDF', dir: 'skills/other-folder', repo })).toBe('pdf')
    expect(deriveSlug({ frontmatterName: 'my_skill.v2', dir: 'x', repo })).toBe('my_skill.v2')
  })

  it('uses the folder name when the frontmatter name is not slug-like', () => {
    expect(deriveSlug({ frontmatterName: 'Brand Guidelines', dir: 'skills/brand-guidelines', repo })).toBe('brand-guidelines')
    expect(deriveSlug({ frontmatterName: null, dir: 'skills/pdf', repo })).toBe('pdf')
  })

  it('kebab-cases a folder name that is not slug-like', () => {
    expect(deriveSlug({ frontmatterName: null, dir: 'skills/My Skill', repo })).toBe('my-skill')
  })

  it('uses the repo name for a root SKILL.md', () => {
    expect(deriveSlug({ frontmatterName: null, dir: '', repo })).toBe('widget-skill')
    expect(deriveSlug({ frontmatterName: 'custom', dir: '', repo })).toBe('custom')
  })

  it('returns null when nothing slug-like remains', () => {
    expect(deriveSlug({ frontmatterName: null, dir: 'skills/日本語', repo })).toBeNull()
  })
})
