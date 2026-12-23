import { describe, expect, it } from 'vitest'
import { isOfficialRepo } from './publishers.ts'

describe('isOfficialRepo', () => {
  it('trusts repositories owned by an official publisher, ignoring case', () => {
    expect(isOfficialRepo('anthropics/skills')).toBe(true)
    expect(isOfficialRepo('Microsoft/skills')).toBe(true)
  })

  it('does not trust independent authors', () => {
    expect(isOfficialRepo('wshobson/agents')).toBe(false)
    expect(isOfficialRepo('skills')).toBe(false)
  })

  it('does not trust community collections that an official publisher only hosts', () => {
    expect(isOfficialRepo('github/awesome-copilot')).toBe(false)
    expect(isOfficialRepo('GitHub/Awesome-Copilot')).toBe(false)
  })
})
