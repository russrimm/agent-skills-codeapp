import { memo } from 'react'
import { BadgeCheck, Download, Layers, Workflow } from 'lucide-react'
import { formatCompact } from '../domain/format.ts'
import type { Skill } from '../domain/types.ts'
import { skillButtonId } from '../lib/dom.ts'
import { cn } from '../lib/cn.ts'

interface SkillRowProps {
  skill: Skill
  selected: boolean
  onSelect: (skill: Skill) => void
  onNavigate: (skill: Skill, delta: 1 | -1) => void
}

export const SkillRow = memo(function SkillRow({ skill, selected, onSelect, onNavigate }: SkillRowProps) {
  const listings = skill.catalogs.length
  return (
    <button
      id={skillButtonId(skill.id)}
      type="button"
      onClick={() => onSelect(skill)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          onNavigate(skill, event.key === 'ArrowDown' ? 1 : -1)
        }
      }}
      aria-pressed={selected}
      className={cn('relative block w-full px-5 py-[11.33px] text-left hover:bg-white/[0.03]', selected && 'bg-white/[0.05] hover:bg-white/[0.05]')}
    >
      {selected && <span aria-hidden="true" className="absolute top-3 bottom-3 left-0 w-0.5 rounded-full bg-brand" />}
      <span className="flex items-start justify-between gap-4">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm leading-5 font-semibold">{skill.name}</span>
          {skill.official && <BadgeCheck role="img" aria-label="Official publisher" className="size-4 shrink-0 text-sky-600" />}
        </span>
        <span className="flex shrink-0 items-center gap-2 text-xs leading-5 text-neutral-400">
          {skill.workflow && <Workflow role="img" aria-label="Has a workflow diagram" className="mr-0.5 size-4" />}
          {skill.installs !== null && (
            <span className="flex items-center gap-1.5 tabular-nums">
              <Download aria-hidden="true" className="size-4" />
              <span>{formatCompact(skill.installs)}</span>
              <span className="sr-only">installs</span>
            </span>
          )}
          {listings > 1 && (
            <span className="flex items-center gap-1.5 tabular-nums">
              <Layers aria-hidden="true" className="size-4" />
              <span>{listings}</span>
              <span className="sr-only">catalogs</span>
            </span>
          )}
        </span>
      </span>
      <span className="mt-1.5 block text-xs leading-4 text-neutral-400">{skill.publisher}</span>
      <span className="mt-1 line-clamp-2 text-[13px] leading-[18px]">{skill.description}</span>
    </button>
  )
})
