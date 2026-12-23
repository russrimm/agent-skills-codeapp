import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CACHE_DIR } from './paths.ts'
import { assertPlausibleSnapshot, decodeFlightChunks, installKey, loadHomepage, parseLeaderboard } from './installs.ts'
import type { InstallEntry } from './installs.ts'

const row = (source: string, skillId: string, installs: unknown, name: string = skillId) => ({ source, skillId, name, installs, weeklyInstalls: [1, 2, 3], isOfficial: true })
const flight = (rows: object[]) => `59:["$","$L67",null,{"initialSkills":${JSON.stringify(rows)}}]\n`
const chunk = (text: string) => `<script>self.__next_f.push(${JSON.stringify([1, text])})</script>`
const page = (...chunks: string[]) => `<html><body>${chunks.join('')}</body></html>`

describe('parseLeaderboard', () => {
  it('reads entries from the embedded flight data and ignores other chunks', () => {
    const html = page(
      '<script>self.__next_f.push([0])</script>',
      chunk('1:"$Sreact.fragment"\n2:"/_next/static/chunks/app.js"\n'),
      chunk(flight([row('vercel-labs/skills', 'find-skills', 4908136), row('anthropics/skills', 'pptx', 284008)])),
      '<script>self.__next_f.push([2,"form state"])</script>',
    )
    expect(parseLeaderboard(html)).toEqual<InstallEntry[]>([
      { source: 'vercel-labs/skills', skillId: 'find-skills', name: 'find-skills', installs: 4908136 },
      { source: 'anthropics/skills', skillId: 'pptx', name: 'pptx', installs: 284008 },
    ])
  })

  it('handles objects that are split across chunks', () => {
    const text = flight([row('a/b', 'one', 10), row('c/d', 'two', 20), row('e/f', 'three', 30)])
    const cut = text.indexOf('"two"') + 3
    const entries = parseLeaderboard(page(chunk(text.slice(0, cut)), chunk(text.slice(cut))))
    expect(entries.map((entry) => entry.skillId)).toEqual(['one', 'two', 'three'])
  })

  it('keeps escaped quotes, unicode, and braces inside names intact', () => {
    const entries = parseLeaderboard(page(chunk(flight([row('a/b', 'odd', 5, 'say "hi" {now} \u{1F389}')]))))
    expect(entries[0].name).toBe('say "hi" {now} \u{1F389}')
  })

  it('collapses duplicates case-insensitively and keeps the larger count', () => {
    const entries = parseLeaderboard(page(chunk(flight([row('Vercel-Labs/Skills', 'Find-Skills', 100), row('vercel-labs/skills', 'find-skills', 250)]))))
    expect(entries).toHaveLength(1)
    expect(entries[0].installs).toBe(250)
  })

  it('skips objects without a numeric install count', () => {
    const entries = parseLeaderboard(page(chunk(flight([row('a/b', 'ok', 7), row('a/b', 'text', '12'), row('a/b', 'negative', -1), { source: 'a/b', installs: 3 }]))))
    expect(entries.map((entry) => entry.skillId)).toEqual(['ok'])
  })

  it('returns nothing for a page without leaderboard data', () => {
    expect(parseLeaderboard('<html>nothing here</html>')).toEqual([])
    expect(decodeFlightChunks('self.__next_f.push([1,"unterminated')).toBe('')
  })
})

describe('assertPlausibleSnapshot', () => {
  const filler = (count: number): InstallEntry[] =>
    Array.from({ length: count }, (_, index) => ({ source: `org/repo-${index}`, skillId: `skill-${index}`, name: `skill-${index}`, installs: 1000 + index }))
  const top = (installs: number): InstallEntry => ({ source: 'vercel-labs/skills', skillId: 'find-skills', name: 'find-skills', installs })

  it('accepts a full leaderboard with find-skills in the millions', () => {
    expect(() => assertPlausibleSnapshot([top(4_908_136), ...filler(599)])).not.toThrow()
  })

  it('rejects a snapshot that is too small', () => {
    expect(() => assertPlausibleSnapshot([top(4_908_136), ...filler(10)])).toThrow(/only 11 entries/)
  })

  it('rejects a snapshot where find-skills is missing or too small', () => {
    expect(() => assertPlausibleSnapshot(filler(600))).toThrow(/find-skills/)
    expect(() => assertPlausibleSnapshot([top(999), ...filler(599)])).toThrow(/find-skills/)
  })
})

describe('installKey and loadHomepage', () => {
  it('builds a case-insensitive key from repo and slug', () => {
    expect(installKey('Vercel-Labs/Skills', 'Find-Skills')).toBe('vercel-labs/skills/find-skills')
  })

  it('returns null offline when nothing is cached, without touching the network', async () => {
    const missing = path.join(CACHE_DIR, 'tests-no-such-cache')
    await expect(loadHomepage({ cacheDir: missing, refresh: false, offline: true })).resolves.toBeNull()
  })
})
