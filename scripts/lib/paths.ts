import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const DATA_DIR = path.join(ROOT_DIR, 'scripts', 'data')
export const CACHE_DIR = path.join(ROOT_DIR, '.cache')
export const DEFAULT_OUT = path.join(ROOT_DIR, 'src', 'data', 'catalog.json')

export const CATALOGS_FILE = path.join(DATA_DIR, 'catalogs.json')
export const OVERRIDES_FILE = path.join(DATA_DIR, 'category-overrides.json')
export const CURATED_WORKFLOWS_FILE = path.join(DATA_DIR, 'curated-workflows.json')
