import { describe, expect, it } from 'vitest'
import { buildListings, defaultIgnoreReason, selectSkillPaths } from './discover.ts'
import { parseSkillPaths, cloneUrl, repoCacheName } from './fetch-repos.ts'
import { globToRegExp, matchesAny } from './glob.ts'

describe('globToRegExp', () => {
  it('keeps * inside a path segment and lets ** cross segments', () => {
    expect(globToRegExp('skills/**').test('skills/a/b/SKILL.md')).toBe(true)
    expect(globToRegExp('skills/**').test('other/skills/a/SKILL.md')).toBe(false)
    expect(globToRegExp('*/SKILL.md').test('pdf/SKILL.md')).toBe(true)
    expect(globToRegExp('*/SKILL.md').test('a/b/SKILL.md')).toBe(false)
    expect(globToRegExp('**/SKILL.md').test('SKILL.md')).toBe(true)
    expect(globToRegExp('**/SKILL.md').test('a/b/SKILL.md')).toBe(true)
  })

  it('escapes regex characters and supports ?', () => {
    expect(globToRegExp('.github/plugins/*/skills/**').test('.github/plugins/aks/skills/x/SKILL.md')).toBe(true)
    expect(globToRegExp('.github/plugins/*/skills/**').test('xgithub/plugins/aks/skills/x/SKILL.md')).toBe(false)
    expect(globToRegExp('gws-?').test('gws-a')).toBe(true)
    expect(globToRegExp('gws-?').test('gws-ab')).toBe(false)
  })

  it('matchesAny is false without globs', () => {
    expect(matchesAny('a', undefined)).toBe(false)
    expect(matchesAny('a/b', ['x', 'a/*'])).toBe(true)
  })
})

describe('defaultIgnoreReason', () => {
  it('flags hidden, dependency, test, example, and translation folders', () => {
    expect(defaultIgnoreReason('.claude/skills/x/SKILL.md')).toBe('hidden-folder')
    expect(defaultIgnoreReason('skills/.curated/x/SKILL.md')).toBe('hidden-folder')
    expect(defaultIgnoreReason('node_modules/pkg/SKILL.md')).toBe('node_modules')
    expect(defaultIgnoreReason('scripts/fixtures/x/SKILL.md')).toBe('test-fixture')
    expect(defaultIgnoreReason('pkg/__tests__/x/SKILL.md')).toBe('test-fixture')
    expect(defaultIgnoreReason('examples/demo/SKILL.md')).toBe('example')
    expect(defaultIgnoreReason('docs/zh-CN/skills/x/SKILL.md')).toBe('translation-mirror')
    expect(defaultIgnoreReason('docs/ja/x/SKILL.md')).toBe('translation-mirror')
  })

  it('keeps ordinary paths, including docs folders that are not locales', () => {
    expect(defaultIgnoreReason('SKILL.md')).toBeNull()
    expect(defaultIgnoreReason('skills/pdf/SKILL.md')).toBeNull()
    expect(defaultIgnoreReason('docs/api/x/SKILL.md')).toBeNull()
  })
})

describe('selectSkillPaths', () => {
  const paths = ['skills/.curated/a/SKILL.md', 'skills/b/SKILL.md', 'other/c/SKILL.md', '.hidden/d/SKILL.md']

  it('applies the default ignore rules without an include list', () => {
    const { kept, dropped } = selectSkillPaths(paths, {})
    expect(kept).toEqual(['skills/b/SKILL.md', 'other/c/SKILL.md'])
    expect(dropped.get('hidden-folder')).toBe(2)
  })

  it('lets an include glob bypass the default rules and drops everything else', () => {
    const { kept, dropped } = selectSkillPaths(paths, { include: ['skills/.curated/**'] })
    expect(kept).toEqual(['skills/.curated/a/SKILL.md'])
    expect(dropped.get('outside-include')).toBe(3)
  })

  it('exclude globs always win', () => {
    const { kept } = selectSkillPaths(paths, { include: ['skills/**'], exclude: ['skills/.curated/**'] })
    expect(kept).toEqual(['skills/b/SKILL.md'])
  })
})

describe('buildListings', () => {
  const context = { catalogId: 'community', repo: 'Acme/tools', branch: 'main' }
  const file = (path: string, frontmatter: string) => ({ path, content: `---\n${frontmatter}\n---\nBody of ${path}` })

  it('builds listings and counts the skills of the repo', () => {
    const { listings } = buildListings(
      [file('skills/pdf/SKILL.md', 'name: pdf\ndescription: Work with PDFs.'), file('skills/docx/SKILL.md', 'description: Edit Word files.')],
      context,
    )
    expect(listings.map((listing) => [listing.slug, listing.dir, listing.repoSkillCount])).toEqual([
      ['docx', 'skills/docx', 2],
      ['pdf', 'skills/pdf', 2],
    ])
    expect(listings[1].body).toContain('Body of skills/pdf/SKILL.md')
  })

  it('collapses folders that produce the same slug, keeping the first by path', () => {
    const { listings, dropped } = buildListings(
      [file('b/x/SKILL.md', 'name: x\ndescription: second'), file('a/x/SKILL.md', 'name: x\ndescription: first')],
      context,
    )
    expect(listings).toHaveLength(1)
    expect(listings[0].description).toBe('first')
    expect(dropped.get('same-slug-in-repo')).toBe(1)
  })

  it('drops skills without a description and template placeholders', () => {
    const { listings, dropped } = buildListings(
      [
        file('a/SKILL.md', 'name: a'),
        file('template/SKILL.md', 'name: template-skill\ndescription: Replace with description of the skill and when Claude should use it.'),
        file('b/SKILL.md', 'name: b\ndescription: Real skill.'),
      ],
      context,
    )
    expect(listings.map((listing) => listing.slug)).toEqual(['b'])
    expect(dropped.get('no-description')).toBe(1)
    expect(dropped.get('template-placeholder')).toBe(1)
  })
})

describe('repository helpers', () => {
  it('lists regular-file SKILL.md blobs from ls-tree -z output and skips symlinks', () => {
    const output = [
      '100644 blob aaa\tskills/pdf/SKILL.md',
      '120000 blob bbb\tlinked/SKILL.md',
      '100644 blob ccc\tSKILL.md',
      '100644 blob ddd\tREADME.md',
      '040000 tree eee\tdocs',
      '100644 blob fff\tnotSKILL.md',
      '',
    ].join('\0')
    expect(parseSkillPaths(output)).toEqual(['SKILL.md', 'skills/pdf/SKILL.md'])
  })

  it('derives cache names and clone urls', () => {
    expect(repoCacheName('Acme/tools')).toBe('Acme__tools')
    expect(cloneUrl('Acme/tools')).toBe('https://github.com/Acme/tools.git')
  })
})
