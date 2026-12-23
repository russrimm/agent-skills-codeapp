import type { ReactNode } from 'react'
import * as Select from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'

export interface SelectOption<T extends string> {
  value: T
  label: string
  /** Optional trailing count shown in the menu only. */
  count?: number
}

interface FilterSelectProps<T extends string> {
  ariaLabel: string
  value: T
  options: readonly SelectOption<T>[]
  onChange: (value: T) => void
  /** Muted prefix shown before the value, for example "Group". */
  label?: string
  icon?: ReactNode
  className?: string
}

export function FilterSelect<T extends string>({ ariaLabel, value, options, onChange, label, icon, className }: FilterSelectProps<T>) {
  return (
    <Select.Root value={value} onValueChange={(next) => onChange(next as T)}>
      <Select.Trigger
        aria-label={ariaLabel}
        className={`flex h-8 w-full min-w-0 items-center gap-2 rounded-lg border border-white/10 px-3 text-sm hover:bg-white/5 data-[state=open]:bg-white/5 ${className ?? ''}`}
      >
        {icon}
        {label ? <span className="shrink-0 text-neutral-400">{label}</span> : null}
        <span className="min-w-0 flex-1 truncate text-left">
          <Select.Value />
        </span>
        <Select.Icon asChild>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-neutral-400" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={6}
          align="start"
          className="z-50 max-h-[min(24rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-white/10 bg-neutral-900 shadow-2xl"
        >
          <Select.Viewport className="p-1">
            {options.map((option) => (
              <Select.Item
                key={option.value}
                value={option.value}
                className="relative flex h-8 cursor-default items-center gap-2 rounded-md pr-3 pl-8 text-sm outline-none select-none data-[highlighted]:bg-white/10"
              >
                <Select.ItemIndicator className="absolute left-2 grid place-items-center">
                  <Check aria-hidden="true" className="size-4" />
                </Select.ItemIndicator>
                <Select.ItemText>{option.label}</Select.ItemText>
                {option.count === undefined ? null : <span className="ml-auto pl-4 text-xs text-neutral-400 tabular-nums">{option.count}</span>}
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}
