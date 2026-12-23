import { CATEGORY_ORDER } from '../../src/domain/categories.ts'
import { displayName } from '../../src/domain/format.ts'
import { isOfficialRepo, publisherDisplayName } from '../../src/domain/publishers.ts'
import { MAX_DESCRIPTION_LENGTH, MAX_LABEL_LENGTH } from './limits.ts'
import { computeStats } from './stats.ts'
import { compareStrings } from './util.ts'

const NODE_KINDS = new Set(['start', 'step', 'decision', 'end'])
const CATEGORY_IDS = new Set<string>(CATEGORY_ORDER)
// The install command is copied into a terminal, so its parts must not contain shell metacharacters.
const SAFE_SLUG = /^[a-z0-9][a-z0-9._-]*$/
const SAFE_REPO = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9._-]+$/

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0
const isIsoDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value))

/** Checks the flowchart invariants the detail pane relies on. Returns one message per problem. */
export function validateWorkflow(workflow: unknown, where = 'workflow'): string[] {
  if (!isRecord(workflow) || !Array.isArray(workflow.nodes) || !Array.isArray(workflow.edges)) {
    return [`${where}: must be an object with "nodes" and "edges" arrays`]
  }
  const errors: string[] = []
  const kinds = new Map<string, string>()

  for (const [index, node] of workflow.nodes.entries()) {
    const at = `${where}.nodes[${index}]`
    if (!isRecord(node)) {
      errors.push(`${at}: must be an object`)
      continue
    }
    if (!isText(node.id)) errors.push(`${at}.id: must be a non-empty string`)
    else if (kinds.has(node.id)) errors.push(`${at}.id: duplicate node id "${node.id}"`)
    if (typeof node.kind !== 'string' || !NODE_KINDS.has(node.kind)) errors.push(`${at}.kind: must be start, step, decision, or end`)
    if (!isText(node.label)) errors.push(`${at}.label: must be a non-empty string`)
    else if (node.label.length > MAX_LABEL_LENGTH) errors.push(`${at}.label: longer than ${MAX_LABEL_LENGTH} characters`)
    if (isText(node.id) && typeof node.kind === 'string' && !kinds.has(node.id)) kinds.set(node.id, node.kind)
  }

  const starts = [...kinds.values()].filter((kind) => kind === 'start').length
  if (starts !== 1) errors.push(`${where}: must have exactly one start node (found ${starts})`)
  if (![...kinds.values()].includes('step')) errors.push(`${where}: must have at least one step node`)

  const outgoing = new Map<string, { to: string; label?: unknown }[]>()
  for (const [index, edge] of workflow.edges.entries()) {
    const at = `${where}.edges[${index}]`
    if (!isRecord(edge) || !isText(edge.from) || !isText(edge.to)) {
      errors.push(`${at}: must have string "from" and "to"`)
      continue
    }
    if (!kinds.has(edge.from)) errors.push(`${at}.from: unknown node "${edge.from}"`)
    if (!kinds.has(edge.to)) errors.push(`${at}.to: unknown node "${edge.to}"`)
    if (edge.from === edge.to) errors.push(`${at}: self-loop on "${edge.from}"`)
    if (edge.label !== undefined && !isText(edge.label)) errors.push(`${at}.label: must be a non-empty string when present`)
    const list = outgoing.get(edge.from) ?? []
    list.push({ to: edge.to, label: edge.label })
    outgoing.set(edge.from, list)
  }

  for (const [id, kind] of kinds) {
    const edges = outgoing.get(id) ?? []
    if (kind === 'end' && edges.length > 0) errors.push(`${where}: end node "${id}" must not have outgoing edges`)
    if (kind === 'decision') {
      if (edges.length < 2) errors.push(`${where}: decision "${id}" needs at least two outgoing edges`)
      if (edges.some((edge) => !isText(edge.label))) errors.push(`${where}: every edge leaving decision "${id}" needs a label`)
    } else if (edges.length > 1) {
      errors.push(`${where}: ${kind} node "${id}" has ${edges.length} outgoing edges; only decisions may branch`)
    }
  }

  const start = [...kinds.entries()].find(([, kind]) => kind === 'start')?.[0]
  if (start !== undefined) {
    const seen = new Set([start])
    const queue = [start]
    for (let head = 0; head < queue.length; head++) {
      for (const edge of outgoing.get(queue[head]) ?? []) {
        if (kinds.has(edge.to) && !seen.has(edge.to)) {
          seen.add(edge.to)
          queue.push(edge.to)
        }
      }
    }
    const unreachable = [...kinds.keys()].filter((id) => !seen.has(id))
    if (unreachable.length > 0) errors.push(`${where}: nodes not reachable from start: ${unreachable.join(', ')}`)
  }
  return errors
}

function validateSource(source: unknown, index: number, ids: Set<string>, errors: string[]): void {
  const at = `sources[${index}]`
  if (!isRecord(source)) {
    errors.push(`${at}: must be an object`)
    return
  }
  if (!isText(source.id)) errors.push(`${at}.id: must be a non-empty string`)
  else if (ids.has(source.id)) errors.push(`${at}.id: duplicate catalog id "${source.id}"`)
  else ids.add(source.id)
  for (const key of ['name', 'url', 'description'] as const) {
    if (!isText(source[key])) errors.push(`${at}.${key}: must be a non-empty string`)
  }
  if (!isCount(source.listings)) errors.push(`${at}.listings: must be a non-negative integer`)
}

function validateSkill(skill: unknown, index: number, sourceOrder: ReadonlyMap<string, number>, errors: string[]): void {
  const label = isRecord(skill) && isText(skill.id) ? `skills[${index}] (${skill.id})` : `skills[${index}]`
  if (!isRecord(skill)) {
    errors.push(`${label}: must be an object`)
    return
  }
  const text = (key: string): string | null => {
    const value = skill[key]
    if (!isText(value)) {
      errors.push(`${label}.${key}: must be a non-empty string`)
      return null
    }
    return value
  }
  const id = text('id')
  const slug = text('slug')
  const name = text('name')
  const description = text('description')
  const publisher = text('publisher')
  const publisherId = text('publisherId')
  const repo = text('repo')
  const sourceUrl = text('sourceUrl')
  const installCommand = text('installCommand')

  if (description !== null && description.length > MAX_DESCRIPTION_LENGTH) {
    errors.push(`${label}.description: longer than ${MAX_DESCRIPTION_LENGTH} characters`)
  }
  if (typeof skill.category !== 'string' || !CATEGORY_IDS.has(skill.category)) {
    errors.push(`${label}.category: unknown category ${JSON.stringify(skill.category)}`)
  }
  if (typeof skill.official !== 'boolean') errors.push(`${label}.official: must be a boolean`)
  if (!isCount(skill.repoSkillCount) || skill.repoSkillCount < 1) errors.push(`${label}.repoSkillCount: must be an integer >= 1`)
  if (skill.installs !== null && !isCount(skill.installs)) errors.push(`${label}.installs: must be a non-negative integer or null`)

  if (!Array.isArray(skill.catalogs) || skill.catalogs.length === 0) {
    errors.push(`${label}.catalogs: must be a non-empty array`)
  } else {
    const unique = new Set<unknown>(skill.catalogs)
    if (unique.size !== skill.catalogs.length) errors.push(`${label}.catalogs: contains duplicates`)
    for (const catalog of skill.catalogs) {
      if (typeof catalog !== 'string' || !sourceOrder.has(catalog)) errors.push(`${label}.catalogs: unknown catalog ${JSON.stringify(catalog)}`)
    }
    // The canonical listing's catalog comes first; the rest follow the order of `sources`.
    const positions = skill.catalogs.slice(1).flatMap((catalog) => {
      const position = typeof catalog === 'string' ? sourceOrder.get(catalog) : undefined
      return position === undefined ? [] : [position]
    })
    if (positions.some((position, at) => at > 0 && position < positions[at - 1])) {
      errors.push(`${label}.catalogs: after the first entry, catalogs must follow the order of "sources"`)
    }
  }
  if (skill.workflow !== undefined) errors.push(...validateWorkflow(skill.workflow, `${label}.workflow`))

  if (id !== null && slug !== null && repo !== null && id !== `${repo}/${slug}`) errors.push(`${label}.id: must equal repo/slug`)
  if (slug !== null && !SAFE_SLUG.test(slug)) errors.push(`${label}.slug: must be lowercase letters, digits, ".", "_" or "-"`)
  if (repo !== null && !SAFE_REPO.test(repo)) errors.push(`${label}.repo: must be owner/name using letters, digits, ".", "_" or "-"`)
  if (repo !== null && publisherId !== null && repo.split('/')[0] !== publisherId) errors.push(`${label}.publisherId: must be the repo owner`)
  if (name !== null && slug !== null && name !== displayName(slug)) errors.push(`${label}.name: must equal displayName(slug)`)
  if (publisherId !== null && publisher !== null && publisher !== publisherDisplayName(publisherId)) {
    errors.push(`${label}.publisher: does not match publishers.ts`)
  }
  if (repo !== null && skill.official !== isOfficialRepo(repo)) errors.push(`${label}.official: does not match publishers.ts`)
  if (installCommand !== null && repo !== null && slug !== null && installCommand !== `npx skills add ${repo} --skill ${slug}`) {
    errors.push(`${label}.installCommand: must be "npx skills add <repo> --skill <slug>"`)
  }
  if (sourceUrl !== null && repo !== null && !sourceUrl.startsWith(`https://github.com/${repo}/tree/`)) {
    errors.push(`${label}.sourceUrl: must start with https://github.com/${repo}/tree/`)
  }
}

/** Validates a parsed catalog.json against the `CatalogData` contract. Returns one message per problem. */
export function validateCatalog(data: unknown): string[] {
  if (!isRecord(data)) return ['catalog: must be an object']
  const errors: string[] = []

  if (!isIsoDate(data.generatedAt)) errors.push('generatedAt: must be an ISO timestamp')
  if (!Array.isArray(data.sources) || data.sources.length === 0) errors.push('sources: must be a non-empty array')
  if (!Array.isArray(data.skills)) errors.push('skills: must be an array')
  if (!isRecord(data.stats)) errors.push('stats: must be an object')

  if (data.installsSnapshot !== undefined) {
    const snapshot = data.installsSnapshot
    if (!isRecord(snapshot) || !isText(snapshot.source) || !isText(snapshot.url) || !isIsoDate(snapshot.capturedAt) || !isCount(snapshot.skills)) {
      errors.push('installsSnapshot: needs source, url, an ISO capturedAt, and a skills count')
    }
  }
  if (!Array.isArray(data.sources) || !Array.isArray(data.skills) || !isRecord(data.stats)) return errors

  const sources = data.sources as unknown[]
  const skills = data.skills as unknown[]
  const sourceIds = new Set<string>()
  sources.forEach((source, index) => validateSource(source, index, sourceIds, errors))
  const sourceOrder = new Map([...sourceIds].map((id, position) => [id, position]))
  skills.forEach((skill, index) => validateSkill(skill, index, sourceOrder, errors))

  const seen = new Set<string>()
  let previousId = ''
  for (const skill of skills) {
    if (!isRecord(skill) || !isText(skill.id)) continue
    if (seen.has(skill.id)) errors.push(`skills: duplicate id "${skill.id}"`)
    seen.add(skill.id)
    if (compareStrings(previousId, skill.id) > 0) errors.push(`skills: not sorted by id at "${skill.id}"`)
    previousId = skill.id
  }

  const wellFormedSources = sources.filter((source): source is { id: string; listings: number } => isRecord(source) && isText(source.id) && isCount(source.listings))
  const wellFormedSkills = skills.filter((skill): skill is { publisherId: string; catalogs: unknown } => isRecord(skill) && isText(skill.publisherId))
  const expected = computeStats({ skills: wellFormedSkills, sources: wellFormedSources })
  const stats = data.stats
  for (const key of Object.keys(expected) as (keyof typeof expected)[]) {
    if (stats[key] !== expected[key]) errors.push(`stats.${key}: is ${JSON.stringify(stats[key])} but the data gives ${expected[key]}`)
  }
  if (expected.duplicatesMerged < 0) errors.push('stats: fewer listings than skills')

  for (const source of wellFormedSources) {
    const listed = wellFormedSkills.filter((skill) => Array.isArray(skill.catalogs) && skill.catalogs.includes(source.id)).length
    if (listed > source.listings) errors.push(`sources: "${source.id}" lists ${listed} skills but reports only ${source.listings} listings`)
  }
  return errors
}
