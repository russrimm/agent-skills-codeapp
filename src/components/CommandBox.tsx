import { Check, Copy } from 'lucide-react'
import { useCopy } from '../hooks/useCopy.ts'

interface CommandBoxProps {
  command: string
}

export function CommandBox({ command }: CommandBoxProps) {
  const { copied, copy } = useCopy()
  return (
    <div className="flex min-h-9 items-start justify-between gap-3 rounded-xl border border-white/10 bg-neutral-900 py-[7px] pr-3.5 pl-3">
      <code className="min-w-0 flex-1 font-mono text-xs leading-5 break-all">
        <span aria-hidden="true" className="mr-1.5 text-neutral-400 select-none">
          $
        </span>
        {command}
      </code>
      <button
        type="button"
        onClick={() => void copy(command)}
        className="flex h-5 shrink-0 items-center gap-1.5 rounded-md text-xs font-medium hover:text-neutral-300"
      >
        {copied ? <Check aria-hidden="true" className="size-4 text-brand" /> : <Copy aria-hidden="true" className="size-4" />}
        {copied ? 'Copied' : 'Copy'}
        <span className="sr-only">install command</span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? 'Install command copied to the clipboard' : ''}
      </span>
    </div>
  )
}
