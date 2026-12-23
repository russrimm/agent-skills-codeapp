import { existsSync, readFileSync } from 'node:fs'
import { CATEGORY_ORDER } from '../../src/domain/categories.ts'
import type { CategoryId } from '../../src/domain/types.ts'
import { matchesGlob } from './glob.ts'
import type { CategoryOverrides } from './types.ts'

/**
 * Reads `{ "<skill id or glob>": "<category id>" }`; a missing file means no
 * overrides. Keys starting with "$" are comments.
 */
export function loadCategoryOverrides(file: string): CategoryOverrides {
  if (!existsSync(file)) return {}
  const data: unknown = JSON.parse(readFileSync(file, 'utf8'))
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error(`${file}: expected an object keyed by skill id`)
  const known = new Set<string>(CATEGORY_ORDER)
  const overrides: Record<string, CategoryId> = {}
  for (const [key, category] of Object.entries(data)) {
    if (key.startsWith('$')) continue
    if (typeof category !== 'string' || !known.has(category)) throw new Error(`${file}: "${key}" has unknown category ${JSON.stringify(category)}`)
    overrides[key] = category as CategoryId
  }
  return overrides
}

/** An exact skill id wins; otherwise the longest matching `*` pattern does. */
export function resolveCategoryOverride(overrides: CategoryOverrides, id: string): CategoryId | undefined {
  const exact = overrides[id]
  if (exact) return exact
  let best: string | null = null
  for (const key of Object.keys(overrides)) {
    if (key.includes('*') && matchesGlob(id, key) && (best === null || key.length > best.length)) best = key
  }
  return best === null ? undefined : overrides[best]
}

/** Override keys that match none of the skill ids, so stale entries do not linger unnoticed. */
export function unusedOverrideKeys(overrides: CategoryOverrides, ids: Iterable<string>): string[] {
  const all = [...ids]
  return Object.keys(overrides).filter((key) => (key.includes('*') ? !all.some((id) => matchesGlob(id, key)) : !all.includes(key)))
}
