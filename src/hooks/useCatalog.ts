import { useEffect, useState } from 'react'
import { loadCatalog } from '../data/loadCatalog.ts'
import type { CatalogData } from '../domain/types.ts'

export type CatalogState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: CatalogData }

export function useCatalog(): CatalogState {
  const [state, setState] = useState<CatalogState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    loadCatalog().then(
      (data) => {
        if (!cancelled) setState({ status: 'ready', data })
      },
      (error: unknown) => {
        if (!cancelled) setState({ status: 'error', message: error instanceof Error ? error.message : 'The catalog could not be loaded.' })
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  return state
}
