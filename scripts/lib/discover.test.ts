import { describe, expect, it } from 'vitest'
import { buildListings, defaultIgnoreReason, isRescuable, selectSkillPaths } from './discover.ts'
import { parseSkillPaths, cloneUrl, describeCloneFailure, isPermanentCloneFailure, parseHeadBranch, repoCacheName } from './fetch-repos.ts'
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

describe('isRescuable', () => {
  it('allows a skill that only a hidden folder keeps out, or that no default rule objects to', () => {
    expect(isRescuable('.claude/skills/x/SKILL.md')).toBe(true)
    expect(isRescuable('skills/b/SKILL.md')).toBe(true)
  })

  it('never allows test, fixture, example, dependency, or translation folders, even inside a hidden one', () => {
    expect(isRescuable('tests/oracle/.claude/skills/audit/SKILL.md')).toBe(false)
    expect(isRescuable('.claude/examples/x/SKILL.md')).toBe(false)
    expect(isRescuable('node_modules/pkg/SKILL.md')).toBe(false)
    expect(isRescuable('docs/ja/x/SKILL.md')).toBe(false)
  })
})

describe('selectSkillPaths', () => {
  const paths = ['skills/.curated/a/SKILL.md', 'skills/b/SKILL.md', 'other/c/SKILL.md', '.hidden/d/SKILL.md']

  it('applies the default ignore rules without an include list', () => {
    const { kept, dropped, ignored } = selectSkillPaths(paths, {})
    expect(kept).toEqual(['skills/b/SKILL.md', 'other/c/SKILL.md'])
    expect(dropped.get('hidden-folder')).toBe(2)
    expect(ignored).toEqual(['skills/.curated/a/SKILL.md', '.hidden/d/SKILL.md'])
  })

  it('lets an include glob bypass the default rules and drops everything else', () => {
    const { kept, dropped, ignored } = selectSkillPaths(paths, { include: ['skills/.curated/**'] })
    expect(kept).toEqual(['skills/.curated/a/SKILL.md'])
    expect(dropped.get('outside-include')).toBe(3)
    expect(ignored).toHaveLength(3)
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

  it('drops skills without a description and template placeholders, and says which files and why', () => {
    const { listings, dropped, rejected } = buildListings(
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
    expect(rejected).toEqual([
      { path: 'a/SKILL.md', slug: 'a', reason: 'no-description' },
      { path: 'template/SKILL.md', slug: 'template-skill', reason: 'template-placeholder' },
    ])
  })

  it('leaves out descriptions written mostly in another script, but keeps English ones that mention a few foreign words', () => {
    const { listings, dropped, rejected } = buildListings(
      [
        file('lark-doc/SKILL.md', 'name: lark-doc\ndescription: 飞书云文档内容操作：读取、创建、编辑文档，插入或下载图片附件'),
        file('monetize/SKILL.md', 'name: monetize\ndescription: Use when someone asks how to earn more from their own experience, including 副业 and 变现 questions, or pastes a résumé.'),
      ],
      context,
    )
    expect(listings.map((listing) => listing.slug)).toEqual(['monetize'])
    expect(dropped.get('not-english')).toBe(1)
    expect(rejected).toEqual([{ path: 'lark-doc/SKILL.md', slug: 'lark-doc', reason: 'not-english' }])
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

  it('reads the branch from a HEAD file and treats a detached HEAD as no branch', () => {
    expect(parseHeadBranch('ref: refs/heads/main\n')).toBe('main')
    expect(parseHeadBranch('ref: refs/heads/release/1.x')).toBe('release/1.x')
    expect(parseHeadBranch('3f786850e387550fdab836ed7e6dc881de23001b\n')).toBeNull()
  })

  it('treats a refused anonymous clone as permanent and says so plainly', () => {
    const refused = "fatal: could not read Username for 'https://github.com': terminal prompts disabled"
    expect(isPermanentCloneFailure(refused)).toBe(true)
    expect(isPermanentCloneFailure('fatal: unable to get password from user')).toBe(true)
    expect(describeCloneFailure(refused)).toBe('repository not found, private, or renamed')
    expect(isPermanentCloneFailure('fatal: unable to access: Could not resolve host: github.com')).toBe(false)
    expect(describeCloneFailure('Could not resolve host')).toBe('Could not resolve host')
  })
})
