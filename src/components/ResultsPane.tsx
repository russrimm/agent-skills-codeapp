import { SearchX } from 'lucide-react'
import type { CreatorOption, QueryResult } from '../domain/query.ts'
import { pluralize } from '../domain/format.ts'
import type { CatalogSource, QueryState, Skill } from '../domain/types.ts'
import { cn } from '../lib/cn.ts'
import { FilterBar } from './FilterBar.tsx'
import { SkillList } from './SkillList.tsx'

interface ResultsPaneProps {
  result: QueryResult
  sources: readonly CatalogSource[]
  creators: readonly CreatorOption[]
  query: QueryState
  onQueryChange: (changes: Partial<QueryState>) => void
  selectedId: string | undefined
  onSelect: (skill: Skill) => void
  filtersActive: boolean
  onClearFilters: () => void
  className?: string
}

export function ResultsPane({
  result,
  sources,
  creators,
  query,
  onQueryChange,
  selectedId,
  onSelect,
  filtersActive,
  onClearFilters,
  className,
}: ResultsPaneProps) {
  return (
    <section aria-label="Skills" className={cn('flex min-h-0 flex-col border-r border-white/10', className)}>
      <div className="shrink-0 border-b border-white/10 px-4 pt-3 pb-3">
        <h2 aria-live="polite" className="text-sm leading-5 font-semibold">
          {pluralize(result.total, 'skill')}
        </h2>
        <FilterBar
          sources={sources}
          creators={creators}
          catalogCounts={result.catalogCounts}
          creatorCounts={result.creatorCounts}
          query={query}
          onChange={onQueryChange}
        />
      </div>

      {result.total === 0 ? (
        <div className="grid flex-1 place-items-center px-6 text-center">
          <div>
            <SearchX aria-hidden="true" className="mx-auto size-8 text-neutral-500" />
            <p className="mt-3 text-sm font-medium">No skills match</p>
            <p className="mt-1 text-sm text-neutral-400">Try a different search, or remove a filter.</p>
            {filtersActive && (
              <button
                type="button"
                onClick={onClearFilters}
                className="mt-4 h-8 rounded-lg border border-white/10 px-3 text-sm font-medium hover:bg-white/5"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <SkillList
          groups={result.groups}
          ordered={result.ordered}
          selectedId={selectedId}
          showHeaders={result.groupBy !== 'none'}
          onSelect={onSelect}
        />
      )}
    </section>
  )
}
