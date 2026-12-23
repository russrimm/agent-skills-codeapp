import { readFileSync } from 'node:fs'
import path from 'node:path'
import { DEFAULT_OUT } from './lib/paths.ts'
import { validateCatalog } from './lib/validate.ts'

const file = path.resolve(process.cwd(), process.argv[2] ?? DEFAULT_OUT)

let data: unknown
try {
  data = JSON.parse(readFileSync(file, 'utf8'))
} catch (error) {
  console.error(`Cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}

const problems = validateCatalog(data)
if (problems.length > 0) {
  console.error(`${path.relative(process.cwd(), file) || file} is invalid (${problems.length} problems):`)
  for (const problem of problems.slice(0, 50)) console.error(`  ${problem}`)
  if (problems.length > 50) console.error(`  ... and ${problems.length - 50} more`)
  process.exit(1)
}

const { stats } = data as { stats: { skills: number; listings: number; duplicatesMerged: number; creators: number; catalogs: number } }
console.log(
  `${path.relative(process.cwd(), file) || file} is valid: ${stats.skills} skills, ${stats.listings} listings, ` +
    `${stats.duplicatesMerged} duplicates merged, ${stats.creators} creators, ${stats.catalogs} catalogs`,
)
