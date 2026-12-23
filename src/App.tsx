import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { DetailPane } from './components/DetailPane.tsx'
import { Header } from './components/Header.tsx'
import { Logo } from './components/Logo.tsx'
import { ResultsPane } from './components/ResultsPane.tsx'
import { Sidebar } from './components/Sidebar.tsx'
import { DEFAULT_QUERY, createIndex, hasActiveFilters, listCreators, runQuery } from './domain/query.ts'
import type { CatalogData, CategoryId, QueryState, Skill } from './domain/types.ts'
import { useCatalog } from './hooks/useCatalog.ts'
import { cn } from './lib/cn.ts'

function Splash({ message, isError = false }: { message: string; isError?: boolean }) {
  return (
    <div className="grid h-full place-items-center bg-neutral-950 p-6 text-center">
      <div className="flex max-w-md flex-col items-center gap-4">
        <Logo className="size-10" />
        <p role={isError ? 'alert' : 'status'} className={cn('text-sm', isError ? 'text-red-400' : 'text-neutral-400')}>
          {message}
        </p>
      </div>
    </div>
  )
}

function CatalogView({ data }: { data: CatalogData }) {
  const index = useMemo(() => createIndex(data), [data])
  const creators = useMemo(() => listCreators(data.skills), [data.skills])

  const [query, setQuery] = useState<QueryState>(DEFAULT_QUERY)
  const deferredQuery = useDeferredValue(query)
  const result = useMemo(() => runQuery(index, deferredQuery), [index, deferredQuery])

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  // With nothing chosen (or the choice filtered out) show the best match, like the reference design.
  const selected = useMemo(() => result.ordered.find((skill) => skill.id === selectedId) ?? result.top, [result, selectedId])

  const patchQuery = useCallback((changes: Partial<QueryState>) => setQuery((current) => ({ ...current, ...changes })), [])
  const selectSkill = useCallback((skill: Skill) => {
    setSelectedId(skill.id)
    setDetailOpen(true)
  }, [])
  const selectCategory = useCallback(
    (category: CategoryId | null) => {
      patchQuery({ category })
      setCategoriesOpen(false)
    },
    [patchQuery],
  )
  const clearFilters = useCallback(
    () => setQuery((current) => ({ ...DEFAULT_QUERY, groupBy: current.groupBy, sortKey: current.sortKey, sortDirection: current.sortDirection })),
    [],
  )

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setCategoriesOpen(false)
      setDetailOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-neutral-950 text-neutral-50">
      <Header
        data={data}
        search={query.search}
        onSearchChange={(search) => patchQuery({ search })}
        searchInputRef={searchInputRef}
        onOpenCategories={() => setCategoriesOpen(true)}
      />
      <main className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,46fr)_minmax(0,54fr)] xl:grid-cols-[257px_minmax(0,46fr)_minmax(0,54fr)]">
        {categoriesOpen && (
          <button
            type="button"
            aria-label="Close categories"
            onClick={() => setCategoriesOpen(false)}
            className="fixed inset-0 z-30 cursor-default bg-black/60 xl:hidden"
          />
        )}
        <Sidebar
          stats={data.stats}
          categoryCounts={result.categoryCounts}
          selected={query.category}
          onSelect={selectCategory}
          className={cn(
            'hidden xl:block',
            categoriesOpen && 'max-xl:fixed max-xl:inset-y-0 max-xl:left-0 max-xl:z-40 max-xl:block max-xl:w-[257px] max-xl:shadow-2xl',
          )}
        />
        <ResultsPane
          result={result}
          sources={data.sources}
          creators={creators}
          query={query}
          onQueryChange={patchQuery}
          selectedId={selected?.id}
          onSelect={selectSkill}
          filtersActive={hasActiveFilters(query)}
          onClearFilters={clearFilters}
        />
        <DetailPane
          skill={selected}
          sources={data.sources}
          onBack={() => setDetailOpen(false)}
          className={detailOpen ? 'max-md:fixed max-md:inset-0 max-md:z-30 max-md:bg-neutral-950' : 'max-md:hidden'}
        />
      </main>
    </div>
  )
}

export default function App() {
  const catalog = useCatalog()
  if (catalog.status === 'loading') return <Splash message="Loading the catalog…" />
  if (catalog.status === 'error') return <Splash message={catalog.message} isError />
  return <CatalogView data={catalog.data} />
}
