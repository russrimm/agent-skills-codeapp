import { useEffect, type RefObject } from 'react'
import { Search, X } from 'lucide-react'
import { formatFull } from '../domain/format.ts'

interface SearchBoxProps {
  value: string
  onChange: (value: string) => void
  skillCount: number
  inputRef: RefObject<HTMLInputElement | null>
}

const isApplePlatform = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)

export function SearchBox({ value, onChange, skillCount, inputRef }: SearchBoxProps) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [inputRef])

  return (
    <div className="relative w-full max-w-xl">
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-400" />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value) {
            event.stopPropagation()
            onChange('')
          }
        }}
        placeholder={`Search ${formatFull(skillCount)} skills by name, task or publisher`}
        aria-label="Search skills"
        autoComplete="off"
        spellCheck={false}
        className="h-10 w-full appearance-none rounded-xl border border-white/10 bg-white/10 pr-20 pl-9 text-sm text-neutral-50 placeholder:text-neutral-400 focus:border-white/25 [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            onChange('')
            inputRef.current?.focus()
          }}
          aria-label="Clear search"
          className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-neutral-400 hover:bg-white/10 hover:text-neutral-50"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : (
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded-md bg-white/10 px-[3.5px] py-0.5 font-sans text-xs text-neutral-300"
        >
          {isApplePlatform ? '⌘ K' : 'Ctrl K'}
        </kbd>
      )}
    </div>
  )
}
