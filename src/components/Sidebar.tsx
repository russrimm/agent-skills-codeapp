import { CATEGORIES } from '../domain/categories.ts'
import { formatFull } from '../domain/format.ts'
import type { CatalogStats, CategoryId } from '../domain/types.ts'
import { cn } from '../lib/cn.ts'
import { CategoryIcon } from './CategoryIcon.tsx'

interface SidebarProps {
  stats: CatalogStats
  /** Facet counts for the current search and filters. */
  categoryCounts: ReadonlyMap<CategoryId, number>
  selected: CategoryId | null
  onSelect: (category: CategoryId | null) => void
  className?: string
}

/** The largest category fills slightly less than the full track, as in the reference design. */
const FILL_SCALE = 95.3

export function Sidebar({ stats, categoryCounts, selected, onSelect, className }: SidebarProps) {
  const visible = CATEGORIES.filter((c) => (categoryCounts.get(c.id) ?? 0) > 0 || c.id === selected)
  const allCount = [...categoryCounts.values()].reduce((sum, n) => sum + n, 0)
  const max = Math.max(1, ...visible.map((c) => categoryCounts.get(c.id) ?? 0))

  return (
    <aside aria-label="Categories" className={cn('relative overflow-y-auto bg-neutral-900', className)}>
      <div className="px-[13px] pt-[15px]">
        <p className="text-sm leading-5 font-semibold">{formatFull(stats.skills)} skills</p>
        <p className="mt-1 text-xs leading-relaxed text-neutral-400">
          {formatFull(stats.listings)} listings from {formatFull(stats.catalogs)} catalogs · {formatFull(stats.duplicatesMerged)} duplicates
          merged
        </p>
      </div>

      <h2 className="mt-[22px] px-[13px] text-xs leading-4 font-medium tracking-wide text-neutral-400 uppercase">Categories</h2>

      <nav aria-label="Filter by category" className="mt-1.5 pb-3">
        <ul className="px-2.5">
          <li>
            <button
              type="button"
              onClick={() => onSelect(null)}
              aria-pressed={selected === null}
              className={cn(
                'relative flex h-[33px] w-full items-center gap-2 rounded-lg pr-2.5 pl-[3.5px] text-left text-sm font-medium hover:bg-white/5',
                selected === null && 'bg-brand/8 hover:bg-brand/8',
              )}
            >
              {selected === null && <span aria-hidden="true" className="absolute top-1/2 -left-[4.5px] h-[25px] w-0.5 -translate-y-1/2 rounded-full bg-brand" />}
              <span className="flex-1">All skills</span>
              <span className="text-xs tabular-nums">{formatFull(allCount)}</span>
            </button>
          </li>
          {visible.map((category) => {
            const count = categoryCounts.get(category.id) ?? 0
            const active = selected === category.id
            return (
              <li key={category.id}>
                <button
                  type="button"
                  onClick={() => onSelect(active ? null : category.id)}
                  aria-pressed={active}
                  className={cn(
                    'relative flex w-full items-center rounded-lg py-[7px] pr-2.5 pl-[3.5px] text-left hover:bg-white/5',
                    active && 'bg-brand/8 hover:bg-brand/8',
                    count === 0 && 'opacity-50',
                  )}
                >
                  {active && <span aria-hidden="true" className="absolute top-1/2 -left-[4.5px] h-[25px] w-0.5 -translate-y-1/2 rounded-full bg-brand" />}
                  <CategoryIcon name={category.icon} className="mr-2.5 size-4 shrink-0 text-neutral-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm leading-5" title={category.label}>
                      {category.label}
                    </span>
                    <span aria-hidden="true" className="mt-1 block h-1 overflow-hidden rounded-full bg-neutral-800">
                      <span className="block h-full rounded-full" style={{ width: `${(count / max) * FILL_SCALE}%`, backgroundColor: category.color }} />
                    </span>
                  </span>
                  <span className="w-[25.5px] shrink-0 text-right text-xs text-neutral-400 tabular-nums">{formatFull(count)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
    </aside>
  )
}
