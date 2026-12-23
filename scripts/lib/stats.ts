import type { CatalogSource, CatalogStats, Skill } from '../../src/domain/types.ts'

export type StatsInput = {
  skills: readonly Pick<Skill, 'publisherId'>[]
  sources: readonly Pick<CatalogSource, 'listings'>[]
}

/** Header numbers of the app: unique skills, raw listings, merged duplicates, creators, and contributing catalogs. */
export function computeStats({ skills, sources }: StatsInput): CatalogStats {
  const listings = sources.reduce((total, source) => total + source.listings, 0)
  return {
    skills: skills.length,
    listings,
    duplicatesMerged: listings - skills.length,
    creators: new Set(skills.map((skill) => skill.publisherId)).size,
    catalogs: sources.filter((source) => source.listings > 0).length,
  }
}
