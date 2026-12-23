import { CATEGORIES } from '../../src/domain/categories.ts'
import type { CategoryId, Skill } from '../../src/domain/types.ts'

export function formatTable(headers: readonly string[], rows: readonly (string | number)[][], align: readonly ('l' | 'r')[]): string {
  const widths = headers.map((header, column) => Math.max(header.length, ...rows.map((row) => String(row[column]).length)))
  const cell = (value: string | number, column: number) => (align[column] === 'r' ? String(value).padStart(widths[column]) : String(value).padEnd(widths[column]))
  const line = (row: readonly (string | number)[]) => row.map(cell).join('  ').trimEnd()
  return [line(headers), widths.map((width) => '-'.repeat(width)).join('  '), ...rows.map(line)].join('\n')
}

export interface CategoryShare {
  id: CategoryId
  label: string
  count: number
  /** Percentage of all skills, 0-100. */
  share: number
}

export function categoryDistribution(skills: readonly Skill[]): CategoryShare[] {
  const counts = new Map<CategoryId, number>()
  for (const skill of skills) counts.set(skill.category, (counts.get(skill.category) ?? 0) + 1)
  return CATEGORIES.map((category) => {
    const count = counts.get(category.id) ?? 0
    return { id: category.id, label: category.label, count, share: skills.length === 0 ? 0 : (count / skills.length) * 100 }
  })
}

/** Evenly spaced entries of `items`, at most `count`, in order. */
function spread<T>(items: readonly T[], count: number): T[] {
  if (count <= 0 || items.length === 0) return []
  if (items.length <= count) return [...items]
  return Array.from({ length: count }, (_, i) => items[Math.floor(((i + 0.5) * items.length) / count)])
}

/** Half of the samples come from workflows with decisions (when there are any), the rest from linear ones. */
export function pickWorkflowSamples(skills: readonly Skill[], count: number): Skill[] {
  const withFlow = skills.filter((skill) => skill.workflow)
  const branching = withFlow.filter((skill) => skill.workflow?.nodes.some((node) => node.kind === 'decision'))
  const linear = withFlow.filter((skill) => !branching.includes(skill))
  const picked = spread(branching, Math.min(branching.length, Math.ceil(count / 2)))
  return [...picked, ...spread(linear, count - picked.length)].sort((a, b) => (a.id < b.id ? -1 : 1))
}
