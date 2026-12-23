import type { RefObject } from 'react'
import { Menu } from 'lucide-react'
import type { CatalogData } from '../domain/types.ts'
import { AboutDialog } from './AboutDialog.tsx'
import { Logo } from './Logo.tsx'
import { SearchBox } from './SearchBox.tsx'

interface HeaderProps {
  data: CatalogData
  search: string
  onSearchChange: (value: string) => void
  searchInputRef: RefObject<HTMLInputElement | null>
  onOpenCategories: () => void
}

export function Header({ data, search, onSearchChange, searchInputRef, onOpenCategories }: HeaderProps) {
  return (
    <header className="relative flex h-[61px] shrink-0 items-center border-b border-white/10 bg-zinc-950">
      <div className="flex shrink-0 items-center gap-3 pl-3.5 xl:w-[257px]">
        <button
          type="button"
          onClick={onOpenCategories}
          aria-label="Show categories"
          className="grid size-8 place-items-center rounded-md text-neutral-300 hover:bg-white/10 xl:hidden"
        >
          <Menu aria-hidden="true" className="size-5" />
        </button>
        <Logo className="size-[29px] shrink-0 max-sm:hidden" />
        <h1 className="text-sm font-[650] whitespace-nowrap max-md:sr-only">Agent Skills Catalog</h1>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-4 px-4 pr-3">
        <SearchBox value={search} onChange={onSearchChange} skillCount={data.stats.skills} inputRef={searchInputRef} />
        <div className="ml-auto shrink-0">
          <AboutDialog data={data} />
        </div>
      </div>
    </header>
  )
}
