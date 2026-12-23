import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cn } from '../../lib/cn.ts'

export interface ComboboxOption {
  id: string
  label: string
  count: number
}

interface FilterComboboxProps {
  ariaLabel: string
  /** Text shown in the trigger when nothing is selected, for example "All 396 creators". */
  allLabel: string
  /** Label for the first menu entry that clears the filter. */
  clearLabel: string
  options: readonly ComboboxOption[]
  value: string | null
  onChange: (value: string | null) => void
  icon?: ReactNode
  searchPlaceholder: string
  className?: string
}

const MAX_VISIBLE = 200

export function FilterCombobox({ ariaLabel, allLabel, clearLabel, options, value, onChange, icon, searchPlaceholder, className }: FilterComboboxProps) {
  const [open, setOpen] = useState(false)
  const [term, setTerm] = useState('')
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])

  const selected = options.find((option) => option.id === value)
  const triggerText = selected ? selected.label : allLabel
  const filtered = useMemo(() => {
    const needle = term.trim().toLowerCase()
    const matches = needle ? options.filter((option) => option.label.toLowerCase().includes(needle)) : options
    return matches.slice(0, MAX_VISIBLE)
  }, [options, term])

  function pick(next: string | null) {
    onChange(next)
    setOpen(false)
  }

  function move(from: number, delta: number) {
    const next = optionRefs.current[Math.max(0, Math.min(from + delta, filtered.length))]
    next?.focus()
  }

  function onOptionKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      move(index, 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      move(index, -1)
    }
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setTerm('')
      }}
    >
      <Popover.Trigger
        // The accessible name must contain the visible text (WCAG 2.5.3 Label in Name).
        aria-label={`${ariaLabel}: ${triggerText}`}
        className={cn('flex h-8 w-full min-w-0 items-center gap-2 rounded-lg border border-white/10 px-3 text-sm hover:bg-white/5 data-[state=open]:bg-white/5', className)}
      >
        {icon}
        <span className="min-w-0 flex-1 truncate text-left">{triggerText}</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-neutral-400" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label={ariaLabel}
          align="start"
          sideOffset={6}
          className="z-50 w-[max(var(--radix-popover-trigger-width),16rem)] overflow-hidden rounded-lg border border-white/10 bg-neutral-900 shadow-2xl"
        >
          <div className="flex items-center gap-2 border-b border-white/10 px-3">
            <Search aria-hidden="true" className="size-4 shrink-0 text-neutral-400" />
            <input
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  optionRefs.current[0]?.focus()
                }
              }}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-9 w-full bg-transparent text-sm placeholder:text-neutral-500 focus-visible:outline-offset-[-2px]"
            />
          </div>
          <ul role="listbox" aria-label={ariaLabel} className="max-h-72 overflow-y-auto p-1">
            <li role="presentation">
              <button
                ref={(node) => {
                  optionRefs.current[0] = node
                }}
                type="button"
                role="option"
                aria-selected={value === null}
                onClick={() => pick(null)}
                onKeyDown={(event) => onOptionKeyDown(event, 0)}
                className="relative flex h-8 w-full items-center gap-2 rounded-md pr-3 pl-8 text-left text-sm hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none"
              >
                {value === null ? <Check aria-hidden="true" className="absolute left-2 size-4" /> : null}
                {clearLabel}
              </button>
            </li>
            {filtered.map((option, index) => (
              <li key={option.id} role="presentation">
                <button
                  ref={(node) => {
                    optionRefs.current[index + 1] = node
                  }}
                  type="button"
                  role="option"
                  aria-selected={value === option.id}
                  onClick={() => pick(option.id)}
                  onKeyDown={(event) => onOptionKeyDown(event, index + 1)}
                  className="relative flex h-8 w-full items-center gap-2 rounded-md pr-3 pl-8 text-left text-sm hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none"
                >
                  {value === option.id ? <Check aria-hidden="true" className="absolute left-2 size-4" /> : null}
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  <span className="text-xs text-neutral-400 tabular-nums">{option.count}</span>
                </button>
              </li>
            ))}
          </ul>
          {filtered.length === 0 ? (
            <p role="status" className="border-t border-white/10 px-3 py-4 text-center text-sm text-neutral-400">
              No matches
            </p>
          ) : null}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
