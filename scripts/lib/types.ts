import type { CategoryId } from '../../src/domain/types.ts'

/** One GitHub repository that a catalog collects skills from. */
export interface RepoConfig {
  /** `owner/name` with the canonical casing used for ids and links. */
  repo: string
  /** SPDX identifier or a short license note, recorded for attribution. */
  license: string
  /** Former or alternate `owner/name` spellings, used only to match leaderboard install counts. */
  aliases?: string[]
  /** When present, only SKILL.md paths matching one of these globs are kept (and they bypass the default ignore rules). */
  include?: string[]
  /** SKILL.md paths matching one of these globs are always dropped. */
  exclude?: string[]
  /** Why this repo is in the catalog, or why it is filtered the way it is. */
  note?: string
}

export interface CatalogConfig {
  id: string
  name: string
  url: string
  description: string
  /** Summary of the license situation of the catalog's content. */
  license: string
  /**
   * True for the catalog that is filled from the skills.sh leaderboard snapshot instead of from
   * repositories of its own. It lists skills that other catalogs also list, so it must come last.
   */
  leaderboard?: boolean
  repos: RepoConfig[]
}

/** A parsed, validated skill listing before duplicates across repos are merged. */
export interface Listing {
  catalogId: string
  repo: string
  slug: string
  description: string
  /** Repo-relative directory of the SKILL.md. */
  dir: string
  /** Markdown after the frontmatter, used for workflow extraction. */
  body: string
  /** Number of valid skills discovered in the same repo after filtering. */
  repoSkillCount: number
  /** Default branch of the repo (or "HEAD" when unknown). */
  branch: string
}

export type CategoryOverrides = Readonly<Record<string, CategoryId>>
