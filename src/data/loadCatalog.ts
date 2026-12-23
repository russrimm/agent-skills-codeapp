import type { CatalogData } from '../domain/types.ts'

// A glob (instead of a static import) keeps the build working before the dataset is generated
// and splits the data into its own lazily loaded chunk.
const generated = import.meta.glob('./catalog.json', { import: 'default' })

function isCatalogData(value: unknown): value is CatalogData {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<CatalogData>
  return Array.isArray(candidate.skills) && Array.isArray(candidate.sources) && typeof candidate.stats === 'object'
}

export async function loadCatalog(): Promise<CatalogData> {
  if (import.meta.env.DEV) {
    // Development-only fixture that mirrors the reference design; stripped from production builds.
    const fixture = new URLSearchParams(window.location.search).get('fixture')
    if (fixture === 'reference') return (await import('../test/referenceCatalog.ts')).referenceCatalog
  }

  const load = generated['./catalog.json']
  if (!load) {
    throw new Error('The catalog data is missing. Run "npm run catalog:build" to generate src/data/catalog.json.')
  }
  const data = await load()
  if (!isCatalogData(data)) throw new Error('The catalog data is malformed. Rebuild it with "npm run catalog:build".')
  return data
}
