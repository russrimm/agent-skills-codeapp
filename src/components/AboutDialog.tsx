import * as Dialog from '@radix-ui/react-dialog'
import { ArrowUpRight, Info, X } from 'lucide-react'
import { formatFull } from '../domain/format.ts'
import type { CatalogData } from '../domain/types.ts'

interface AboutDialogProps {
  data: CatalogData
}

const CREATOR = {
  name: 'Russ Rimmerman',
  links: [
    { label: 'GitHub', href: 'https://github.com/russrimm' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/russrimm' },
  ],
} as const

function formatDate(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
}

export function AboutDialog({ data }: AboutDialogProps) {
  const { stats, sources, installsSnapshot } = data
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="flex items-center gap-2 rounded-md text-sm font-medium text-neutral-50 hover:text-neutral-300"
        >
          <Info aria-hidden="true" className="size-4" />
          About
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[85dvh] w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-white/10 bg-neutral-900 p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="text-lg font-semibold">About Agent Skills Catalog</Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              className="grid size-8 shrink-0 place-items-center rounded-md text-neutral-400 hover:bg-white/10 hover:text-neutral-50"
            >
              <X aria-hidden="true" className="size-4" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-2 text-sm leading-relaxed text-neutral-400">
            A searchable view of agent skills (SKILL.md packages) from {formatFull(stats.catalogs)} public catalogs. A skill that is listed
            in more than one catalog appears once, with every catalog it belongs to.
          </Dialog.Description>

          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Skills', stats.skills],
              ['Listings', stats.listings],
              ['Duplicates merged', stats.duplicatesMerged],
              ['Creators', stats.creators],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/10 px-3 py-2">
                <dt className="text-xs text-neutral-400">{label}</dt>
                <dd className="text-base font-semibold">{formatFull(Number(value))}</dd>
              </div>
            ))}
          </dl>

          <h3 className="mt-6 text-xs font-medium tracking-wide text-neutral-400 uppercase">Catalogs</h3>
          <ul className="mt-2 divide-y divide-white/10 rounded-xl border border-white/10">
            {sources.map((source) => (
              <li key={source.id} className="flex items-start justify-between gap-4 px-3 py-2.5">
                <div className="min-w-0">
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-medium hover:underline"
                  >
                    {source.name}
                    <ArrowUpRight aria-hidden="true" className="size-3.5 text-neutral-400" />
                  </a>
                  <p className="text-xs leading-relaxed text-neutral-400">{source.description}</p>
                </div>
                <span className="shrink-0 text-xs text-neutral-400 tabular-nums">{formatFull(source.listings)} listings</span>
              </li>
            ))}
          </ul>

          <h3 className="mt-6 text-xs font-medium tracking-wide text-neutral-400 uppercase">How to read the data</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-neutral-300">
            <li>
              Install counts come from a {installsSnapshot?.source ?? 'leaderboard'} snapshot
              {installsSnapshot ? ` captured ${formatDate(installsSnapshot.capturedAt)}` : ''}. Skills outside that snapshot have no count.
            </li>
            <li>The verified badge marks skills that a vendor publishes from its own repository. Community collections are not badged, even when a vendor hosts them.</li>
            <li>Categories are assigned from keywords in each skill, so treat them as a guide.</li>
            <li>The catalog is in English, so skills whose descriptions are written in another language are left out.</li>
            <li>Workflow diagrams are derived from a skill&rsquo;s own instructions. Skills without a clear step-by-step flow have none.</li>
            <li>Names and descriptions belong to their authors. Use View source to read each skill&rsquo;s license.</li>
          </ul>

          <h3 className="mt-6 text-xs font-medium tracking-wide text-neutral-400 uppercase">Created by</h3>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-white/10 px-3 py-2.5">
            <p className="text-sm font-medium">{CREATOR.name}</p>
            <ul className="flex items-center gap-4">
              {CREATOR.links.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-medium hover:underline"
                  >
                    {link.label}
                    <ArrowUpRight aria-hidden="true" className="size-3.5 text-neutral-400" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-5 text-xs text-neutral-500">Data built {formatDate(data.generatedAt)}.</p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
