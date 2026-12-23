import { readFileSync } from 'node:fs'
import type { CatalogConfig, RepoConfig } from './types.ts'

const CATALOG_ID = /^[a-z0-9][a-z0-9-]*$/
const REPO_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9._-]+$/

function fail(message: string): never {
  throw new Error(`Invalid catalogs config: ${message}`)
}

/** True for `owner/name` made of letters, digits, ".", "_" and "-" only. */
export function isRepoName(value: string): boolean {
  return REPO_NAME.test(value)
}

function requireString(value: unknown, where: string): string {
  if (typeof value !== 'string' || value.trim() === '') fail(`${where} must be a non-empty string`)
  return value.trim()
}

function optionalGlobs(value: unknown, where: string): string[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || item === '')) {
    fail(`${where} must be an array of non-empty strings`)
  }
  return value as string[]
}

function parseRepo(raw: unknown, where: string): RepoConfig {
  if (typeof raw === 'string') {
    if (!REPO_NAME.test(raw)) fail(`${where} "${raw}" is not in owner/name form`)
    return { repo: raw, license: 'See repository' }
  }
  if (typeof raw !== 'object' || raw === null) fail(`${where} must be a string or an object`)
  const entry = raw as Record<string, unknown>
  const repo = requireString(entry.repo, `${where}.repo`)
  if (!REPO_NAME.test(repo)) fail(`${where}.repo "${repo}" is not in owner/name form`)
  const config: RepoConfig = { repo, license: requireString(entry.license ?? 'See repository', `${where}.license`) }
  const aliases = optionalGlobs(entry.aliases, `${where}.aliases`)
  if (aliases) config.aliases = aliases
  const include = optionalGlobs(entry.include, `${where}.include`)
  if (include) config.include = include
  const exclude = optionalGlobs(entry.exclude, `${where}.exclude`)
  if (exclude) config.exclude = exclude
  if (entry.note !== undefined) config.note = requireString(entry.note, `${where}.note`)
  return config
}

/** Validates the parsed JSON of `catalogs.json` and normalizes repo entries. */
export function parseCatalogs(json: unknown): CatalogConfig[] {
  if (typeof json !== 'object' || json === null || !Array.isArray((json as { catalogs?: unknown }).catalogs)) {
    fail('expected an object with a "catalogs" array')
  }
  const rawCatalogs = (json as { catalogs: unknown[] }).catalogs
  if (rawCatalogs.length === 0) fail('"catalogs" must not be empty')

  const ids = new Set<string>()
  // Every configured name (repo or alias, lowercase) must resolve to exactly one repository.
  const names = new Map<string, string>()
  const catalogs = rawCatalogs.map((raw, index): CatalogConfig => {
    const where = `catalogs[${index}]`
    if (typeof raw !== 'object' || raw === null) fail(`${where} must be an object`)
    const entry = raw as Record<string, unknown>
    const id = requireString(entry.id, `${where}.id`)
    if (!CATALOG_ID.test(id)) fail(`${where}.id "${id}" must be lowercase letters, digits, and hyphens`)
    if (ids.has(id)) fail(`duplicate catalog id "${id}"`)
    ids.add(id)

    if (entry.leaderboard !== undefined && typeof entry.leaderboard !== 'boolean') fail(`${where}.leaderboard must be true or false`)
    const leaderboard = entry.leaderboard === true
    if (leaderboard && entry.repos !== undefined && (!Array.isArray(entry.repos) || entry.repos.length > 0)) {
      fail(`${where} is a leaderboard catalog, which is filled from the skills.sh snapshot and must not list repos`)
    }
    if (!leaderboard && (!Array.isArray(entry.repos) || entry.repos.length === 0)) fail(`${where}.repos must be a non-empty array`)
    const catalogRepos = leaderboard ? [] : (entry.repos as unknown[]).map((repo, i) => parseRepo(repo, `${where}.repos[${i}]`))
    for (const { repo, aliases = [] } of catalogRepos) {
      if (names.has(repo.toLowerCase())) fail(`repository "${repo}" is listed more than once`)
      for (const name of [repo, ...aliases]) {
        const owner = names.get(name.toLowerCase())
        if (owner !== undefined && owner !== repo) fail(`"${name}" refers to both "${owner}" and "${repo}"`)
        names.set(name.toLowerCase(), repo)
      }
    }
    const catalog: CatalogConfig = {
      id,
      name: requireString(entry.name, `${where}.name`),
      url: requireString(entry.url, `${where}.url`),
      description: requireString(entry.description, `${where}.description`),
      license: requireString(entry.license, `${where}.license`),
      repos: catalogRepos,
    }
    if (leaderboard) catalog.leaderboard = true
    return catalog
  })

  const leaderboards = catalogs.filter((catalog) => catalog.leaderboard)
  if (leaderboards.length > 1) fail('only one catalog can be the leaderboard')
  if (leaderboards.length === 1 && catalogs[catalogs.length - 1] !== leaderboards[0]) {
    fail(`the leaderboard catalog "${leaderboards[0].id}" must be the last catalog so that its copies never outrank the originals`)
  }
  return catalogs
}

export function loadCatalogs(file: string): CatalogConfig[] {
  return parseCatalogs(JSON.parse(readFileSync(file, 'utf8')))
}

/** The catalog that is filled from the skills.sh leaderboard, when one is configured. */
export function findLeaderboardCatalog(catalogs: readonly CatalogConfig[]): CatalogConfig | undefined {
  return catalogs.find((catalog) => catalog.leaderboard)
}

/** Lowercase names of every configured repository, former names (aliases) included, mapped to the configured spelling. */
export function configuredRepoNames(catalogs: readonly CatalogConfig[]): Map<string, string> {
  const names = new Map<string, string>()
  for (const catalog of catalogs) {
    for (const { repo, aliases = [] } of catalog.repos) {
      for (const name of [repo, ...aliases]) names.set(name.toLowerCase(), repo)
    }
  }
  return names
}
