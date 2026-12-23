import { ArrowLeft, ArrowUpRight, BadgeCheck, Download } from 'lucide-react'
import { getCategory } from '../domain/categories.ts'
import { formatFull, initialOf, pluralize } from '../domain/format.ts'
import type { CatalogSource, Skill } from '../domain/types.ts'
import { countSteps } from '../domain/workflowLayout.ts'
import { cn } from '../lib/cn.ts'
import { CategoryIcon } from './CategoryIcon.tsx'
import { CommandBox } from './CommandBox.tsx'
import { WorkflowDiagram } from './WorkflowDiagram.tsx'

interface DetailPaneProps {
  skill: Skill | undefined
  sources: readonly CatalogSource[]
  onBack: () => void
  className?: string
}

export function DetailPane({ skill, sources, onBack, className }: DetailPaneProps) {
  if (!skill) {
    return (
      <section aria-label="Skill details" className={cn('grid place-items-center overflow-y-auto px-7 text-center', className)}>
        <div>
          <button type="button" onClick={onBack} className="mb-6 flex items-center gap-2 text-sm text-neutral-400 hover:text-neutral-50 md:hidden">
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to list
          </button>
          <p className="text-sm font-medium">No skill selected</p>
          <p className="mt-1 text-sm text-neutral-400">Pick a skill from the list to see how to install it.</p>
        </div>
      </section>
    )
  }

  const category = getCategory(skill.category)
  const listedIn = skill.catalogs.map((id) => sources.find((source) => source.id === id)?.name ?? id)
  const counts = skill.workflow ? countSteps(skill.workflow) : null

  return (
    <section
      aria-label="Skill details"
      className={cn('relative overflow-y-auto pt-6 pr-[26px] pb-10 pl-7 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', className)}
    >
      <button type="button" onClick={onBack} className="mb-4 flex items-center gap-2 text-sm text-neutral-400 hover:text-neutral-50 md:hidden">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to list
      </button>

      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="inline-flex h-[26px] items-center gap-1.5 rounded-full border border-white/10 pr-2.5 pl-2.5 text-xs font-medium">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
            <CategoryIcon name={category.icon} className="size-3.5 shrink-0" />
            {category.label}
          </span>
          {skill.official && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium">
              <BadgeCheck aria-hidden="true" className="size-4 text-sky-600" />
              Official
            </span>
          )}
        </div>
        <a
          href={skill.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border border-white/10 px-2.5 text-sm font-medium hover:bg-white/5"
        >
          View source
          <ArrowUpRight aria-hidden="true" className="size-4" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>

      <div className="mt-4 flex items-start gap-3">
        <div
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-sm font-medium text-neutral-950"
        >
          {initialOf(skill.publisher)}
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-2xl leading-7 font-semibold tracking-tight">{skill.name}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-5 text-neutral-400">
            <span>
              <span className="font-semibold tracking-tight text-neutral-50">{skill.publisher}</span> · {pluralize(skill.repoSkillCount, 'skill')}
            </span>
            <span className="font-mono text-xs">{skill.repo}</span>
            {skill.installs !== null && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Download aria-hidden="true" className="size-4" />
                {formatFull(skill.installs)} installs
              </span>
            )}
          </p>
        </div>
      </div>

      <p className="mt-[18px] max-w-[700px] text-[15px] leading-relaxed">{skill.description}</p>

      <div className="mt-3.5">
        <CommandBox command={skill.installCommand} />
      </div>

      {skill.workflow && counts && (
        <div className="mt-7">
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="text-sm leading-5 font-semibold">Workflow</h3>
            <p className="text-xs text-neutral-400">
              {pluralize(counts.steps, 'step')} · {pluralize(counts.decisions, 'decision')}
            </p>
          </div>
          <div className="mt-2.5">
            <WorkflowDiagram workflow={skill.workflow} title={skill.name} />
          </div>
        </div>
      )}

      {listedIn.length > 0 && (
        <p className="mt-6 text-xs leading-relaxed text-neutral-400">
          Listed in {pluralize(listedIn.length, 'catalog')}: {listedIn.join(', ')}.
        </p>
      )}
    </section>
  )
}
