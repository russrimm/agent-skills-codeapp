import { CATEGORIES } from '../../src/domain/categories.ts'
import type { CategoryDefinition } from '../../src/domain/categories.ts'
import type { CategoryId } from '../../src/domain/types.ts'

export const NAME_WEIGHT = 3
export const PATH_WEIGHT = 2
export const DESCRIPTION_WEIGHT = 1

export interface ClassifyInput {
  slug: string
  name: string
  description: string
  /** Repo-relative folder of the SKILL.md ("" for the repo root). */
  dir: string
}

export interface CategoryScore {
  category: CategoryId
  score: number
  /** Which keywords matched where, such as "name:docx" or "path:marketing". */
  hits: string[]
}

/** Folder names that say nothing about a skill's topic. */
const GENERIC_PATH_SEGMENTS = new Set(['skills', 'skill', 'plugins', 'plugin', 'agents', 'src', 'lib', 'packages', 'docs', 'resources', 'assets'])

/** Phrases such as "this skill" appear in nearly every description and say nothing about its topic. */
const BOILERPLATE = /\b(?:this|the|a|an|each|any|every|these|that)\s+skills?\b/gi

const patternCache = new Map<string, RegExp>()

/** Whole-word, case-insensitive matcher; multi-word phrases accept spaces or hyphens between the words. */
function keywordPattern(keyword: string): RegExp {
  let pattern = patternCache.get(keyword)
  if (!pattern) {
    const body = keyword
      .trim()
      .split(/\s+/)
      .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('[\\s-]+')
    pattern = new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'iu')
    patternCache.set(keyword, pattern)
  }
  return pattern
}

/** Topic-bearing parent folders of a skill, for example "engineering-team" for "engineering-team/skills/code-reviewer". */
export function parentPathText(dir: string): string {
  const segments = dir.split('/').filter(Boolean).slice(0, -1)
  return segments
    .map((segment) => segment.replace(/^\.+/, '').replace(/(?:^|[-_ ])skills?(?=$|[-_ ])/gi, ' ').trim())
    .filter((segment) => segment !== '' && !GENERIC_PATH_SEGMENTS.has(segment.toLowerCase()))
    .join(' ')
}

/**
 * Scores every category: each keyword adds 3 when it appears in the slug or
 * name, 2 in the parent folders, and 1 in the description (once per field,
 * however often it repeats).
 */
export function scoreCategories(input: ClassifyInput, categories: readonly CategoryDefinition[] = CATEGORIES): CategoryScore[] {
  const fields: { label: string; text: string; weight: number }[] = [
    { label: 'name', text: `${input.slug} ${input.name}`, weight: NAME_WEIGHT },
    { label: 'path', text: parentPathText(input.dir), weight: PATH_WEIGHT },
    { label: 'desc', text: input.description.replace(BOILERPLATE, ' '), weight: DESCRIPTION_WEIGHT },
  ]
  return categories.map((category) => {
    let score = 0
    const hits: string[] = []
    for (const keyword of category.keywords) {
      const pattern = keywordPattern(keyword)
      for (const field of fields) {
        if (field.text !== '' && pattern.test(field.text)) {
          score += field.weight
          hits.push(`${field.label}:${keyword}`)
        }
      }
    }
    return { category: category.id, score, hits }
  })
}

/** Highest score wins, ties go to the earlier category, and a score of 0 means "other". */
export function classify(input: ClassifyInput, categories: readonly CategoryDefinition[] = CATEGORIES): CategoryId {
  let best: CategoryScore | null = null
  for (const candidate of scoreCategories(input, categories)) {
    if (candidate.score > 0 && (best === null || candidate.score > best.score)) best = candidate
  }
  return best ? best.category : 'other'
}
