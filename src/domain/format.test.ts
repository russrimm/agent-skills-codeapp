import { describe, expect, it } from 'vitest'
import { displayName, formatCompact, formatFull, initialOf, pluralize } from './format.ts'

describe('displayName', () => {
  it('title-cases slugs and upper-cases known acronyms', () => {
    expect(displayName('find-skills')).toBe('Find Skills')
    expect(displayName('pptx')).toBe('PPTX')
    expect(displayName('minimax-docx')).toBe('Minimax DOCX')
    expect(displayName('azure-ai')).toBe('Azure AI')
  })

  it('does not treat vendor prefixes as acronyms', () => {
    expect(displayName('gws-slides')).toBe('Gws Slides')
    expect(displayName('doc')).toBe('Doc')
  })

  it('handles separators and empty input', () => {
    expect(displayName('react_native--best practices')).toBe('React Native Best Practices')
    expect(displayName('')).toBe('')
  })
})

describe('number formatting', () => {
  it('formats compact counts for list rows', () => {
    expect(formatCompact(246_000)).toBe('246K')
    expect(formatCompact(4_900_000)).toBe('4.9M')
    expect(formatCompact(999)).toBe('999')
    expect(formatCompact(999_400)).toBe('999.4K')
  })

  it('formats full counts with grouping', () => {
    expect(formatFull(4_100_000)).toBe('4,100,000')
  })

  it('pluralizes with grouped counts', () => {
    expect(pluralize(14, 'skill')).toBe('14 skills')
    expect(pluralize(1, 'skill')).toBe('1 skill')
    expect(pluralize(2085, 'skill')).toBe('2,085 skills')
  })
})

describe('initialOf', () => {
  it('returns the first letter or digit, upper-cased', () => {
    expect(initialOf('Vercel')).toBe('V')
    expect(initialOf('  ./acme')).toBe('A')
    expect(initialOf('3M')).toBe('3')
    expect(initialOf('***')).toBe('?')
  })
})
