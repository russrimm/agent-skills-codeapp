import { memo, useCallback } from 'react'
import type { Skill, SkillGroup } from '../domain/types.ts'
import { getCategory } from '../domain/categories.ts'
import { formatFull } from '../domain/format.ts'
import { skillButtonId } from '../lib/dom.ts'
import { CategoryIcon } from './CategoryIcon.tsx'
import { SkillRow } from './SkillRow.tsx'

interface SkillListProps {
  groups: readonly SkillGroup[]
  /** Skills in display order, used for arrow-key navigation. */
  ordered: readonly Skill[]
  selectedId: string | undefined
  showHeaders: boolean
  onSelect: (skill: Skill) => void
}

export const SkillList = memo(function SkillList({ groups, ordered, selectedId, showHeaders, onSelect }: SkillListProps) {
  const navigate = useCallback(
    (from: Skill, delta: 1 | -1) => {
      const index = ordered.findIndex((skill) => skill.id === from.id)
      const next = ordered[index + delta]
      if (!next) return
      onSelect(next)
      document.getElementById(skillButtonId(next.id))?.focus()
    },
    [ordered, onSelect],
  )
  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto">
      {groups.map((group) => (
        <section key={group.key} aria-label={group.label}>
          {showHeaders && (
            <h2 className="sticky top-0 z-10 flex h-8 items-center gap-1.5 border-b border-white/10 bg-zinc-950 px-4 text-xs font-medium tracking-wide text-neutral-400 uppercase">
              {group.categoryId && <CategoryIcon name={getCategory(group.categoryId).icon} className="size-4 shrink-0" />}
              <span className="min-w-0 flex-1 truncate">{group.label}</span>
              <span className="tabular-nums">{formatFull(group.skills.length)}</span>
            </h2>
          )}
          <ul className="py-[4.67px]">
            {group.skills.map((skill) => (
              <li key={skill.id} className="skill-row">
                <SkillRow skill={skill} selected={skill.id === selectedId} onSelect={onSelect} onNavigate={navigate} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
})
