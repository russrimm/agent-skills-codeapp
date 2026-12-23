import type { Listing } from './types.ts'
import { collapseWhitespace, compareStrings } from './util.ts'

/** Token Jaccard similarity at or above which two same-slug descriptions count as the same skill. */
export const SIMILARITY_THRESHOLD = 0.6

const STOP_WORDS = new Set(
  (
    'a an and are as at be been being but by can do does for from has have how if in into is it its of on or our so such than that the their ' +
    'then there these they this those to up use used uses using via was we were what when whenever where which while who will with within ' +
    'without you your also any all each both more most other some only not no skill skills user users ask asks asked need needs want wants'
  ).split(' '),
)

/** Lowercase alphanumeric slug used to find candidate duplicates across repos. */
export function normalizeSlug(slug: string): string {
  return slug.toLowerCase().replace(/[^a-z0-9]+/g, '')
}

export function descriptionTokens(text: string): Set<string> {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  return new Set(words.filter((word) => !STOP_WORDS.has(word)))
}

export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let shared = 0
  for (const token of a) if (b.has(token)) shared++
  return shared / (a.size + b.size - shared)
}

const TRIGGER_MARKER = /\b(?:when\s*:|use\s+(?:this\s+skill\s+)?(?:when|for|if|whenever)\b|triggers?\s*(?:on|when|:)|do not use)/i
const MIN_HEAD_TOKENS = 4

/** The part of a description that says what the skill does, before its "WHEN: ..." or "Use when ..." trigger list. */
export function descriptionHead(text: string): string {
  const at = text.search(TRIGGER_MARKER)
  return at > 0 ? text.slice(0, at) : text
}

/**
 * Same skill when the descriptions are identical, or when the token Jaccard of
 * the full descriptions, or of their leads without trigger lists, reaches the threshold.
 */
export function areSameSkill(a: string, b: string): boolean {
  if (collapseWhitespace(a).toLowerCase() === collapseWhitespace(b).toLowerCase()) return true
  if (jaccard(descriptionTokens(a), descriptionTokens(b)) >= SIMILARITY_THRESHOLD) return true
  const headA = descriptionTokens(descriptionHead(a))
  const headB = descriptionTokens(descriptionHead(b))
  return headA.size >= MIN_HEAD_TOKENS && headB.size >= MIN_HEAD_TOKENS && jaccard(headA, headB) >= SIMILARITY_THRESHOLD
}

/** A listing together with the facts that decide which duplicate becomes canonical. */
export interface Candidate {
  listing: Listing
  official: boolean
  /** Position of the catalog in catalogs.json. */
  catalogIndex: number
  /** Position of the repo within catalogs.json (across all catalogs). */
  repoIndex: number
}

export interface MergedGroup {
  canonical: Candidate
  /** Every listing of the skill, canonical first. */
  members: Candidate[]
}

/** Official publisher first, then catalog order, then longer description; remaining ties fall back to repo order and id. */
export function compareCandidates(a: Candidate, b: Candidate): number {
  if (a.official !== b.official) return a.official ? -1 : 1
  if (a.catalogIndex !== b.catalogIndex) return a.catalogIndex - b.catalogIndex
  const lengthDelta = b.listing.description.length - a.listing.description.length
  if (lengthDelta !== 0) return lengthDelta
  if (a.repoIndex !== b.repoIndex) return a.repoIndex - b.repoIndex
  return compareStrings(`${a.listing.repo}/${a.listing.slug}`, `${b.listing.repo}/${b.listing.slug}`)
}

/**
 * Merges listings that are the same skill: either the very same skill (same repo, same slug) listed by several
 * catalogs, or one skill published in several repos (equal normalized slug and similar or identical descriptions).
 * Different skills of one repo are never merged, and same-slug skills with different meanings stay separate.
 */
export function mergeListings(candidates: readonly Candidate[]): MergedGroup[] {
  const ordered = [...candidates].sort(compareCandidates)
  const groups: MergedGroup[] = []
  const bySlug = new Map<string, MergedGroup[]>()

  for (const candidate of ordered) {
    const key = normalizeSlug(candidate.listing.slug)
    let sameSlug = bySlug.get(key)
    if (!sameSlug) bySlug.set(key, (sameSlug = []))

    const repo = candidate.listing.repo.toLowerCase()
    const slug = candidate.listing.slug.toLowerCase()
    const home =
      sameSlug.find((group) => group.members.some((member) => member.listing.repo.toLowerCase() === repo && member.listing.slug.toLowerCase() === slug)) ??
      sameSlug.find(
        (group) =>
          group.members.every((member) => member.listing.repo.toLowerCase() !== repo) &&
          areSameSkill(group.canonical.listing.description, candidate.listing.description),
      )
    if (home) {
      home.members.push(candidate)
    } else {
      const group: MergedGroup = { canonical: candidate, members: [candidate] }
      sameSlug.push(group)
      groups.push(group)
    }
  }
  return groups
}
