import { displayName } from '../../src/domain/format.ts'
import { isOfficialRepo, publisherDisplayName } from '../../src/domain/publishers.ts'
import type { CatalogData, CatalogSource, InstallsSnapshot, Skill } from '../../src/domain/types.ts'
import { classify } from './classify.ts'
import { mergeListings } from './merge.ts'
import type { Candidate, MergedGroup } from './merge.ts'
import { installKey } from './installs.ts'
import { resolveCategoryOverride, unusedOverrideKeys } from './overrides.ts'
import { computeStats } from './stats.ts'
import type { CatalogConfig, CategoryOverrides, Listing } from './types.ts'
import { extractWorkflow } from './workflows.ts'
import type { CuratedWorkflows } from './workflows.ts'
import { compareStrings } from './util.ts'

export interface AssembleInput {
  catalogs: readonly CatalogConfig[]
  listings: readonly Listing[]
  /** Leaderboard install counts keyed by {@link installKey}. */
  installs: ReadonlyMap<string, number>
  overrides: CategoryOverrides
  curated: CuratedWorkflows
  /** ISO timestamp stored as `generatedAt`. */
  now: string
  installsSnapshot?: InstallsSnapshot
}

export interface AssembleResult {
  data: CatalogData
  warnings: string[]
  /** Category override keys that match no skill. */
  unusedOverrides: string[]
}

function sourceUrlFor(listing: Listing): string {
  const dir = listing.dir === '' ? '' : `/${listing.dir.split('/').map(encodeURIComponent).join('/')}`
  return `https://github.com/${listing.repo}/tree/${listing.branch}${dir}`
}

/** Install count of the first listing (canonical first) that appears in the leaderboard snapshot. */
function lookupInstalls(group: MergedGroup, installs: ReadonlyMap<string, number>, aliases: ReadonlyMap<string, readonly string[]>): number | null {
  for (const { listing } of group.members) {
    for (const repo of [listing.repo, ...(aliases.get(listing.repo.toLowerCase()) ?? [])]) {
      const count = installs.get(installKey(repo, listing.slug))
      if (count !== undefined) return count
    }
  }
  return null
}

function toSkill(group: MergedGroup, input: AssembleInput, aliases: ReadonlyMap<string, readonly string[]>): Skill {
  const { listing } = group.canonical
  const id = `${listing.repo}/${listing.slug}`
  const owner = listing.repo.split('/')[0]
  const name = displayName(listing.slug)
  // The canonical listing's catalog leads; the others follow in catalogs.json order.
  const catalogOrder = new Map<string, number>()
  for (const member of group.members) catalogOrder.set(member.listing.catalogId, member.catalogIndex)
  const otherCatalogs = [...catalogOrder]
    .filter(([catalogId]) => catalogId !== listing.catalogId)
    .sort(([idA, indexA], [idB, indexB]) => indexA - indexB || compareStrings(idA, idB))
    .map(([catalogId]) => catalogId)
  const workflow = input.curated[id] ?? extractWorkflow({ description: listing.description, body: listing.body })

  const skill: Skill = {
    id,
    slug: listing.slug,
    name,
    description: listing.description,
    category: resolveCategoryOverride(input.overrides, id) ?? classify({ slug: listing.slug, name, description: listing.description, dir: listing.dir }),
    publisher: publisherDisplayName(owner),
    publisherId: owner,
    official: isOfficialRepo(listing.repo),
    repo: listing.repo,
    repoSkillCount: listing.repoSkillCount,
    sourceUrl: sourceUrlFor(listing),
    installCommand: `npx skills add ${listing.repo} --skill ${listing.slug}`,
    installs: lookupInstalls(group, input.installs, aliases),
    catalogs: [listing.catalogId, ...otherCatalogs],
  }
  if (workflow) skill.workflow = workflow
  return skill
}

/** Merges duplicate listings, classifies, attaches installs and workflows, and computes the header stats. */
export function assembleCatalog(input: AssembleInput): AssembleResult {
  const warnings: string[] = []
  const repoIndex = new Map<string, number>()
  const aliases = new Map<string, readonly string[]>()
  const catalogIndex = new Map<string, number>()
  input.catalogs.forEach((catalog, index) => {
    catalogIndex.set(catalog.id, index)
    for (const repo of catalog.repos) {
      repoIndex.set(repo.repo.toLowerCase(), repoIndex.size)
      if (repo.aliases) aliases.set(repo.repo.toLowerCase(), repo.aliases)
    }
  })

  const candidates: Candidate[] = input.listings.map((listing) => ({
    listing,
    official: isOfficialRepo(listing.repo),
    catalogIndex: catalogIndex.get(listing.catalogId) ?? Number.MAX_SAFE_INTEGER,
    repoIndex: repoIndex.get(listing.repo.toLowerCase()) ?? Number.MAX_SAFE_INTEGER,
  }))

  const skills = mergeListings(candidates)
    .map((group) => toSkill(group, input, aliases))
    .sort((a, b) => compareStrings(a.id, b.id))

  const counts = new Map<string, number>()
  for (const { catalogId } of input.listings) counts.set(catalogId, (counts.get(catalogId) ?? 0) + 1)
  const sources: CatalogSource[] = input.catalogs
    .filter((catalog) => (counts.get(catalog.id) ?? 0) > 0)
    .map((catalog) => ({ id: catalog.id, name: catalog.name, url: catalog.url, description: catalog.description, listings: counts.get(catalog.id) ?? 0 }))

  const ids = new Set(skills.map((skill) => skill.id))
  const unusedOverrides = unusedOverrideKeys(input.overrides, ids)
  for (const id of Object.keys(input.curated)) if (!ids.has(id)) warnings.push(`curated workflow for unknown skill "${id}"`)

  const data: CatalogData = {
    generatedAt: input.now,
    sources,
    stats: computeStats({ skills, sources }),
    ...(input.installsSnapshot ? { installsSnapshot: input.installsSnapshot } : {}),
    skills,
  }
  return { data, warnings, unusedOverrides }
}
