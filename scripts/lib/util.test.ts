import { describe, expect, it } from 'vitest'
import { collapseWhitespace, compareStrings, parentDir, sentenceCase, truncateAtWord } from './util.ts'

describe('truncateAtWord', () => {
  it('returns short text unchanged', () => {
    expect(truncateAtWord('Short text', 20)).toBe('Short text')
  })

  it('cuts on a word boundary and appends an ellipsis within the limit', () => {
    const result = truncateAtWord('The quick brown fox jumps over the lazy dog', 20)
    expect(result).toBe('The quick brown fox…')
    expect(result.length).toBeLessThanOrEqual(20)
  })

  it('does not leave dangling punctuation before the ellipsis', () => {
    expect(truncateAtWord('alpha, beta, gamma, delta', 13)).toBe('alpha, beta…')
  })

  it('hard-cuts a single long word', () => {
    expect(truncateAtWord('abcdefghijklmnopqrstuvwxyz', 10)).toBe('abcdefghi…')
  })
})

describe('string helpers', () => {
  it('collapses whitespace', () => {
    expect(collapseWhitespace('  a \n\t b   c ')).toBe('a b c')
  })

  it('compares by code unit, independent of locale', () => {
    expect(['b', 'B', 'a'].sort(compareStrings)).toEqual(['B', 'a', 'b'])
  })

  it('finds the parent folder of a path', () => {
    expect(parentDir('skills/pdf/SKILL.md')).toBe('skills/pdf')
    expect(parentDir('SKILL.md')).toBe('')
  })

  it('upper-cases only the first letter', () => {
    expect(sentenceCase('run the build')).toBe('Run the build')
    expect(sentenceCase('')).toBe('')
  })
})
