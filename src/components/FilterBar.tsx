import { ArrowDown, ArrowUp, Library, Rows3, Users } from 'lucide-react'
import type { CreatorOption } from '../domain/query.ts'
import type { CatalogSource, GroupBy, QueryState, SortKey } from '../domain/types.ts'
import { effectiveGroupBy, effectiveSort, isSearching } from '../domain/query.ts'
import { formatFull } from '../domain/format.ts'
import { FilterCombobox } from './ui/FilterCombobox.tsx'
import { FilterSelect, type SelectOption } from './ui/FilterSelect.tsx'

const GROUP_OPTIONS: readonly SelectOption<GroupBy>[] = [
  { value: 'category', label: 'Category' },
  { value: 'publisher', label: 'Publisher' },
  { value: 'catalog', label: 'Catalog' },
  { value: 'none', label: 'None' },
]

const SORT_OPTIONS: readonly SelectOption<SortKey>[] = [
  { value: 'installs', label: 'Most installed' },
  { value: 'name', label: 'Name' },
  { value: 'listings', label: 'Most listed' },
]

const SEARCH_SORT_OPTIONS: readonly SelectOption<SortKey>[] = [{ value: 'relevance', label: 'Best match' }, ...SORT_OPTIONS]

const ALL_CATALOGS = '__all__'

interface FilterBarProps {
  sources: readonly CatalogSource[]
  creators: readonly CreatorOption[]
  catalogCounts: ReadonlyMap<string, number>
  creatorCounts: ReadonlyMap<string, number>
  query: QueryState
  onChange: (changes: Partial<QueryState>) => void
}

export function FilterBar({ sources, creators, catalogCounts, creatorCounts, query, onChange }: FilterBarProps) {
  const catalogOptions: SelectOption<string>[] = [
    { value: ALL_CATALOGS, label: `All ${formatFull(sources.length)} catalogs` },
    ...sources.map((source) => ({ value: source.id, label: source.name, count: catalogCounts.get(source.id) ?? 0 })),
  ]
  const creatorOptions = creators.map((creator) => ({ id: creator.id, label: creator.name, count: creatorCounts.get(creator.id) ?? 0 }))
  const sort = effectiveSort(query)
  const descending = sort.direction === 'desc'
  const DirectionIcon = descending ? ArrowDown : ArrowUp

  return (
    <div className="mt-2.5 grid grid-cols-2 gap-2">
      <FilterSelect
        ariaLabel="Group skills by"
        label="Group"
        icon={<Rows3 aria-hidden="true" className="size-4 shrink-0 text-neutral-400" />}
        value={effectiveGroupBy(query)}
        options={GROUP_OPTIONS}
        onChange={(groupBy) => onChange({ groupBy })}
      />
      <div className="flex min-w-0 gap-2">
        <FilterSelect
          ariaLabel="Sort skills by"
          label="Sort"
          value={sort.key}
          options={isSearching(query.search) ? SEARCH_SORT_OPTIONS : SORT_OPTIONS}
          onChange={(sortKey) => onChange({ sortKey, sortDirection: null })}
        />
        <button
          type="button"
          // Flipping the direction also pins the sort in effect, so it no longer follows the search.
          onClick={() => onChange({ sortKey: sort.key, sortDirection: descending ? 'asc' : 'desc' })}
          aria-label={descending ? 'Sorted descending. Switch to ascending' : 'Sorted ascending. Switch to descending'}
          className="grid size-8 shrink-0 place-items-center rounded-lg border border-white/10 hover:bg-white/5"
        >
          <DirectionIcon aria-hidden="true" className="size-4" />
        </button>
      </div>
      <FilterSelect
        ariaLabel="Filter by catalog"
        icon={<Library aria-hidden="true" className="size-4 shrink-0 text-neutral-400" />}
        value={query.catalog ?? ALL_CATALOGS}
        options={catalogOptions}
        onChange={(catalog) => onChange({ catalog: catalog === ALL_CATALOGS ? null : catalog })}
      />
      <FilterCombobox
        ariaLabel="Filter by creator"
        allLabel={`All ${formatFull(creators.length)} creators`}
        clearLabel="All creators"
        searchPlaceholder="Find a creator"
        icon={<Users aria-hidden="true" className="size-4 shrink-0 text-neutral-400" />}
        options={creatorOptions}
        value={query.creator}
        onChange={(creator) => onChange({ creator })}
      />
    </div>
  )
}
