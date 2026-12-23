import { existsSync, readFileSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { assembleCatalog } from './lib/assemble.ts'
import { scoreCategories } from './lib/classify.ts'
import { loadCatalogs, findLeaderboardCatalog } from './lib/catalogs.ts'
import type { DropCounts } from './lib/discover.ts'
import { fetchRepos } from './lib/fetch-repos.ts'
import { SKILLS_SH_URL, SNAPSHOT_SOURCE, assertPlausibleSnapshot, installKey, loadHomepage, parseLeaderboard } from './lib/installs.ts'
import type { InstallEntry } from './lib/installs.ts'
import { expandLeaderboard, planLeaderboard } from './lib/leaderboard.ts'
import type { LeaderboardExpansion, LeaderboardRepo } from './lib/leaderboard.ts'
import { loadCategoryOverrides, resolveCategoryOverride } from './lib/overrides.ts'
import { CACHE_DIR, CATALOGS_FILE, CURATED_WORKFLOWS_FILE, DEFAULT_OUT, OVERRIDES_FILE } from './lib/paths.ts'
import { discoverRepo } from './lib/repo-discovery.ts'
import { categoryDistribution, formatTable, pickWorkflowSamples } from './lib/report.ts'
import type { Listing } from './lib/types.ts'
import { compareStrings } from './lib/util.ts'
import { validateCatalog } from './lib/validate.ts'
import { loadCuratedWorkflows, renderWorkflow } from './lib/workflows.ts'
import type { InstallsSnapshot } from '../src/domain/types.ts'

const USAGE = `Builds src/data/catalog.json from the configured skill catalogs.

Usage: npx tsx scripts/build-catalog.ts [options]

  --refresh            Re-fetch every GitHub repository and the skills.sh homepage
  --refresh-repos      Re-fetch only the GitHub repositories (configured ones and those found through the skills.sh leaderboard)
  --refresh-installs   Re-fetch only the skills.sh homepage (one request)
  --offline            Use the cache only; never touch the network
  --out <path>         Output file (default: src/data/catalog.json)
  --now <iso>          Pin generatedAt so two runs can be diffed byte for byte
  --samples <n>        Print n generated workflows as text
  --explain <id>       Show how a skill was categorized (repeatable)
  --help               Show this message
`

function parseOptions() {
  const { values } = parseArgs({
    options: {
      refresh: { type: 'boolean', default: false },
      'refresh-repos': { type: 'boolean', default: false },
      'refresh-installs': { type: 'boolean', default: false },
      offline: { type: 'boolean', default: false },
      out: { type: 'string' },
      now: { type: 'string' },
      samples: { type: 'string', default: '0' },
      explain: { type: 'string', multiple: true, default: [] },
      help: { type: 'boolean', default: false },
    },
    strict: true,
  })
  const samples = Number(values.samples)
  if (!Number.isInteger(samples) || samples < 0) throw new Error('--samples must be a non-negative integer')
  const now = values.now === undefined ? new Date() : new Date(values.now)
  if (Number.isNaN(now.getTime())) throw new Error(`--now is not a valid date: ${values.now}`)
  return {
    help: values.help,
    offline: values.offline,
    refreshRepos: !values.offline && (values.refresh || values['refresh-repos']),
    refreshInstalls: !values.offline && (values.refresh || values['refresh-installs']),
    out: values.out === undefined ? DEFAULT_OUT : path.resolve(process.cwd(), values.out),
    now: now.toISOString(),
    samples,
    explain: values.explain,
  }
}

function describeDrops(drops: DropCounts): string {
  return [...drops].map(([reason, count]) => `${reason} ${count}`).join(', ')
}

function formatInstalls(count: number): string {
  return count.toLocaleString('en-US')
}

/** Records how long each phase of the build took, for the closing line of the summary. */
function stopwatch() {
  let last = Date.now()
  const laps: string[] = []
  return {
    lap(label: string): void {
      const now = Date.now()
      laps.push(`${label} ${((now - last) / 1000).toFixed(1)}s`)
      last = now
    },
    describe: () => laps.join(', '),
  }
}

/** The skills.sh block of the summary: how the leaderboard entries were resolved, and why some were not. */
function describeLeaderboard(entries: readonly InstallEntry[], expansion: LeaderboardExpansion, newRepos: { fetched: number; failed: string[] }): string {
  const { found } = expansion
  const lines = [
    `skills.sh leaderboard: ${entries.length} entries in ${new Set(entries.map((entry) => entry.source.toLowerCase())).size} repositories`,
    `  found ${expansion.listings.length}: ${found.inConfiguredRepos} in configured repositories, ${found.inNewRepos} in ${newRepos.fetched} new repositories` +
      (found.rescued > 0 ? ` (${found.rescued} from a hidden folder or outside the include globs)` : '') +
      (found.duplicateEntries > 0 ? `; ${found.duplicateEntries} entries repeat a skill already found` : ''),
    `  new repositories: ${newRepos.fetched} fetched, ${newRepos.failed.length} failed${newRepos.failed.length > 0 ? ` (${newRepos.failed.join(', ')})` : ''}`,
    `  skipped ${expansion.skipped.length}${expansion.skipped.length > 0 ? ':' : ''}`,
  ]
  if (expansion.skipped.length > 0) {
    const rows = [...expansion.skipped]
      .sort((a, b) => compareStrings(a.entry.source, b.entry.source) || b.entry.installs - a.entry.installs || compareStrings(a.entry.skillId, b.entry.skillId))
      .map(({ entry, reason }) => [entry.source, entry.skillId, formatInstalls(entry.installs), reason])
    lines.push('', formatTable(['Repository', 'Skill', 'Installs', 'Reason'], rows, ['l', 'l', 'r', 'l']))
  }
  return lines.join('\n')
}

async function main(): Promise<void> {
  const options = parseOptions()
  if (options.help) {
    console.log(USAGE)
    return
  }
  const started = Date.now()
  const clock = stopwatch()
  const warnings: string[] = []
  const catalogs = loadCatalogs(CATALOGS_FILE)
  const overrides = loadCategoryOverrides(OVERRIDES_FILE)
  const curated = loadCuratedWorkflows(CURATED_WORKFLOWS_FILE)

  // The snapshot comes first: it supplies install counts and tells which extra repositories the leaderboard catalog needs.
  let entries: InstallEntry[] | null = null
  let installs = new Map<string, number>()
  let installsSnapshot: InstallsSnapshot | undefined
  const homepage = await loadHomepage({ cacheDir: CACHE_DIR, refresh: options.refreshInstalls, offline: options.offline })
  if (homepage) {
    entries = parseLeaderboard(homepage.html)
    assertPlausibleSnapshot(entries)
    installs = new Map(entries.map((entry) => [installKey(entry.source, entry.skillId), entry.installs]))
    installsSnapshot = { source: SNAPSHOT_SOURCE, url: SKILLS_SH_URL, capturedAt: homepage.capturedAt, skills: entries.length }
  } else {
    warnings.push('skills.sh snapshot is not cached and --offline was given; install counts are empty')
  }
  const plan = planLeaderboard(catalogs, entries)
  warnings.push(...plan.warnings)
  clock.lap('snapshot')

  const configured = catalogs.flatMap((catalog) => catalog.repos.map((config) => ({ catalog, config })))
  const results = await fetchRepos([...configured.map(({ config }) => config.repo), ...plan.extraRepos], {
    cacheDir: CACHE_DIR,
    refresh: options.refreshRepos,
    offline: options.offline,
    onEvent: (message) => console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${message}`),
  })
  clock.lap('repositories')

  const listings: Listing[] = []
  const rows: (string | number)[][] = []
  const leaderboardRepos = new Map<string, LeaderboardRepo>()
  for (const [index, { catalog, config }] of configured.entries()) {
    const result = results[index]
    const names = [config.repo, ...(config.aliases ?? [])].map((name) => name.toLowerCase())
    if (!result.ok) {
      warnings.push(`skipped ${config.repo}: ${result.reason}`)
      rows.push([catalog.id, config.repo, '-', '-', 0, 'SKIPPED'])
      for (const name of names) leaderboardRepos.set(name, { configured: true, error: result.reason })
      continue
    }
    const discovery = await discoverRepo({ repo: config.repo, catalogId: catalog.id, checkout: result.checkout, config, offline: options.offline })
    if (config.include && discovery.kept === 0) warnings.push(`${config.repo}: include globs matched no SKILL.md files`)
    if (discovery.unreadable > 0) warnings.push(`${config.repo}: ${discovery.unreadable} SKILL.md files could not be read`)
    listings.push(...discovery.listings)
    rows.push([catalog.id, config.repo, discovery.skillFiles, discovery.kept, discovery.listings.length, describeDrops(discovery.dropped)])
    for (const name of names) leaderboardRepos.set(name, { configured: true, discovery })
  }

  const newRepos = { fetched: 0, failed: [] as string[] }
  const leaderboardCatalog = plan.catalog
  if (leaderboardCatalog) {
    for (const [index, repo] of plan.extraRepos.entries()) {
      const result = results[configured.length + index]
      if (!result.ok) {
        warnings.push(`skipped leaderboard repository ${repo}: ${result.reason}`)
        newRepos.failed.push(repo)
        leaderboardRepos.set(repo.toLowerCase(), { configured: false, error: result.reason })
        continue
      }
      const discovery = await discoverRepo({ repo, catalogId: leaderboardCatalog.id, checkout: result.checkout, config: {}, offline: options.offline })
      if (discovery.unreadable > 0) warnings.push(`${repo}: ${discovery.unreadable} SKILL.md files could not be read`)
      newRepos.fetched++
      leaderboardRepos.set(repo.toLowerCase(), { configured: false, discovery })
    }
  }
  clock.lap('discovery')

  const expansion = leaderboardCatalog && entries ? await expandLeaderboard(entries, leaderboardRepos, leaderboardCatalog.id) : undefined
  if (expansion) listings.push(...expansion.listings)
  clock.lap('leaderboard')

  const assembled = assembleCatalog({ catalogs, listings, installs, overrides, curated, now: options.now, installsSnapshot })
  warnings.push(...assembled.warnings)
  if (assembled.unusedOverrides.length > 0 && findLeaderboardCatalog(catalogs) && !leaderboardCatalog) {
    // Many overrides target skills that only the skills.sh catalog lists, so they cannot match without it.
    warnings.push(`${assembled.unusedOverrides.length} category overrides match no skill, most likely because the skills.sh catalog is left out`)
  } else {
    for (const key of assembled.unusedOverrides) warnings.push(`category override "${key}" matches no skill`)
  }
  const { data } = assembled
  clock.lap('assemble')

  const problems = validateCatalog(data)
  if (problems.length > 0) {
    console.error(`The generated catalog is invalid (${problems.length} problems):`)
    for (const problem of problems.slice(0, 30)) console.error(`  ${problem}`)
    process.exitCode = 1
    return
  }

  const json = `${JSON.stringify(data, null, 2)}\n`
  const unchanged = existsSync(options.out) && readFileSync(options.out, 'utf8') === json
  if (!unchanged) {
    await mkdir(path.dirname(options.out), { recursive: true })
    await writeFile(options.out, json)
  }

  console.log(`\n${formatTable(['Catalog', 'Repository', 'SKILL.md', 'Kept', 'Listings', 'Filtered'], rows, ['l', 'l', 'r', 'r', 'r', 'l'])}`)
  if (expansion && entries) console.log(`\n${describeLeaderboard(entries, expansion, newRepos)}`)

  const { stats } = data
  console.log(
    `\n${stats.skills} skills / ${stats.listings} listings from ${stats.catalogs} catalogs / ${stats.duplicatesMerged} duplicates merged / ${stats.creators} creators`,
  )
  console.log('\n' + formatTable(['Catalog', 'Listings'], data.sources.map((source) => [source.name, source.listings]), ['l', 'r']))
  const distribution = categoryDistribution(data.skills)
  console.log('\n' + formatTable(['Category', 'Skills', 'Share'], distribution.map((row) => [row.label, row.count, `${row.share.toFixed(1)}%`]), ['l', 'r', 'r']))

  const withInstalls = data.skills.filter((skill) => skill.installs !== null).length
  const withWorkflow = data.skills.filter((skill) => skill.workflow).length
  const curatedUsed = data.skills.filter((skill) => curated[skill.id]).length
  const duplicated = data.skills.filter((skill) => skill.catalogs.length >= 2).length
  console.log(
    `\nInstalls: ${withInstalls} of ${stats.skills} skills have a leaderboard count (${installsSnapshot?.skills ?? 0} entries in the snapshot)` +
      `\nWorkflows: ${withWorkflow} skills (${((withWorkflow / Math.max(stats.skills, 1)) * 100).toFixed(1)}%), ${curatedUsed} curated` +
      `\nListed in 2+ catalogs: ${duplicated}`,
  )

  for (const sample of pickWorkflowSamples(data.skills, options.samples)) {
    console.log(`\n--- ${sample.id}: ${sample.description.slice(0, 90)}\n${renderWorkflow(sample.workflow!)}`)
  }

  for (const id of options.explain) {
    const listing = listings.find((candidate) => `${candidate.repo}/${candidate.slug}` === id)
    const skill = data.skills.find((candidate) => candidate.id === id)
    if (!listing || !skill) {
      console.log(`\nexplain: no skill with id "${id}"`)
      continue
    }
    const scores = scoreCategories({ slug: skill.slug, name: skill.name, description: skill.description, dir: listing.dir })
      .filter((score) => score.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
    console.log(`\nexplain ${id}: chosen ${skill.category}${resolveCategoryOverride(overrides, id) ? ' (override)' : ''}`)
    for (const score of scores) console.log(`  ${String(score.score).padStart(3)}  ${score.category}  ${score.hits.join(' ')}`)
  }

  if (warnings.length > 0) {
    console.log(`\nWarnings (${warnings.length}):`)
    for (const warning of warnings) console.log(`  - ${warning}`)
  }
  console.log(
    `\n${unchanged ? 'Unchanged' : 'Wrote'} ${path.relative(process.cwd(), options.out) || options.out} in ${((Date.now() - started) / 1000).toFixed(1)}s (${clock.describe()})`,
  )
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  if (error instanceof Error && /^(Unknown option|Invalid)/.test(error.message)) console.error(`\n${USAGE}`)
  process.exitCode = 1
})
