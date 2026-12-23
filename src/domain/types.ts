/**
 * Shared data contract. The catalog build script (scripts/build-catalog.ts)
 * produces `CatalogData`, and the UI consumes it. Keep this file free of
 * runtime imports so both Vite and Node (tsx) can load it.
 */

export type CategoryId =
  | 'documents-office'
  | 'design-ui-ux'
  | 'frontend-web'
  | 'mobile-desktop'
  | 'coding-workflow'
  | 'testing-qa'
  | 'browser-automation'
  | 'ai-agent-engineering'
  | 'cloud-devops'
  | 'sdks-apis'
  | 'data-databases'
  | 'security-compliance'
  | 'video-image-audio'
  | 'writing-communications'
  | 'productivity-workplace'
  | 'business-marketing'
  | 'science-research'
  | 'other'

export type WorkflowNodeKind = 'start' | 'step' | 'decision' | 'end'

export interface WorkflowNode {
  id: string
  kind: WorkflowNodeKind
  label: string
}

export interface WorkflowEdge {
  from: string
  to: string
  /** Branch label, such as "Yes" or "No". */
  label?: string
}

export interface Workflow {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}

/** A catalog (listing source) that skills are collected from. */
export interface CatalogSource {
  id: string
  name: string
  url: string
  description: string
  /** Number of raw listings contributed before duplicates are merged. */
  listings: number
}

export interface Skill {
  /** Stable identifier: `${repo}/${slug}`, for example "vercel-labs/skills/find-skills". */
  id: string
  /** Skill identifier used by the `skills` CLI, for example "find-skills". */
  slug: string
  /** Display name, for example "Find Skills". */
  name: string
  description: string
  category: CategoryId
  /** Publisher display name, for example "Vercel". */
  publisher: string
  /** GitHub owner login, for example "vercel-labs". */
  publisherId: string
  /** True when the publisher is a verified first-party organization. */
  official: boolean
  /** GitHub repository in owner/name form. */
  repo: string
  /** Number of skills published from the same repository in this catalog. */
  repoSkillCount: number
  /** Link used by "View source". */
  sourceUrl: string
  installCommand: string
  /** Total installs when known; null when no install count is available. */
  installs: number | null
  /** Ids of the catalogs that list this skill. Length is the merged listing count. */
  catalogs: string[]
  workflow?: Workflow
}

export interface CatalogStats {
  skills: number
  listings: number
  duplicatesMerged: number
  creators: number
  catalogs: number
}

/** Provenance of the install counts shown in the UI. */
export interface InstallsSnapshot {
  /** Human-readable source name, for example "skills.sh leaderboard". */
  source: string
  url: string
  /** ISO timestamp of when the snapshot was captured. */
  capturedAt: string
  /** Number of skills with an install count in the snapshot. */
  skills: number
}

export interface CatalogData {
  /** ISO timestamp of the build that produced this data. */
  generatedAt: string
  sources: CatalogSource[]
  stats: CatalogStats
  installsSnapshot?: InstallsSnapshot
  skills: Skill[]
}

export type GroupBy = 'category' | 'publisher' | 'catalog' | 'none'
/** "relevance" ranks by how well a skill matches the search, so it only applies while searching. */
export type SortKey = 'relevance' | 'installs' | 'name' | 'listings'
export type SortDirection = 'desc' | 'asc'

export interface QueryState {
  search: string
  /** Category id, or null for all categories. */
  category: CategoryId | null
  /** Catalog id, or null for all catalogs. */
  catalog: string | null
  /** Publisher id (GitHub owner), or null for all creators. */
  creator: string | null
  /** The grouping the user picked, or null for the automatic one: a flat ranked list while searching, otherwise by category. */
  groupBy: GroupBy | null
  /** The sort the user picked, or null for the automatic one: best match while searching, otherwise most installed. */
  sortKey: SortKey | null
  /** The direction the user picked, or null for the natural direction of the sort in effect. */
  sortDirection: SortDirection | null
}

export interface SkillGroup {
  /** Stable key for React and anchors. */
  key: string
  label: string
  /** Category id when grouping by category; used for the section icon. */
  categoryId?: CategoryId
  skills: Skill[]
}
