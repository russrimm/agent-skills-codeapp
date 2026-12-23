import { parse } from 'yaml'
import { MAX_DESCRIPTION_LENGTH } from './limits.ts'
import { collapseWhitespace, truncateAtWord } from './util.ts'

export interface ParsedSkillMarkdown {
  name: string | null
  description: string | null
  /** Markdown after the frontmatter block. */
  body: string
  /** True when the YAML block was malformed and the tolerant line parser was used. */
  usedFallback: boolean
}

const SLUG_PATTERN = /^[a-z0-9][a-z0-9._-]*$/

function splitFrontmatter(content: string): { block: string | null; body: string } {
  const text = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = text.split('\n')
  let start = 0
  while (start < lines.length && lines[start].trim() === '') start++
  if (start >= lines.length || lines[start].trim() !== '---') return { block: null, body: text }
  for (let end = start + 1; end < lines.length; end++) {
    if (/^(---|\.\.\.)\s*$/.test(lines[end])) {
      return { block: lines.slice(start + 1, end).join('\n'), body: lines.slice(end + 1).join('\n') }
    }
  }
  return { block: null, body: text }
}

function asText(value: unknown): string | null {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return null
}

function stripQuotes(value: string): string {
  const match = value.match(/^(["'])([\s\S]*)\1$/)
  return match ? match[2] : value
}

/** Reads top-level `name:` and `description:` keys line by line; used when the YAML block does not parse. */
function parseTolerant(block: string): { name: string | null; description: string | null } {
  const lines = block.split('\n')
  const values = new Map<string, string>()
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^(name|description):\s*(.*)$/)
    if (!match) continue
    const key = match[1]
    if (values.has(key)) continue
    const parts: string[] = []
    const first = match[2].trim()
    if (!/^[>|][+-]?\d*$/.test(first)) parts.push(first)
    while (i + 1 < lines.length && (lines[i + 1].trim() === '' || /^\s/.test(lines[i + 1]))) {
      parts.push(lines[++i].trim())
    }
    values.set(key, stripQuotes(collapseWhitespace(parts.join(' '))))
  }
  return { name: values.get('name') || null, description: values.get('description') || null }
}

export function parseSkillMarkdown(content: string): ParsedSkillMarkdown {
  const { block, body } = splitFrontmatter(content)
  if (block === null) return { name: null, description: null, body, usedFallback: false }

  try {
    const data: unknown = parse(block, { logLevel: 'error' })
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      return { ...parseTolerant(block), body, usedFallback: true }
    }
    const record = data as Record<string, unknown>
    return { name: asText(record.name), description: asText(record.description), body, usedFallback: false }
  } catch {
    return { ...parseTolerant(block), body, usedFallback: true }
  }
}

/** Strips inline-code and bold markers, collapses whitespace, and caps the text at {@link MAX_DESCRIPTION_LENGTH} characters on a word boundary. */
export function normalizeDescription(raw: string | null): string | null {
  if (raw === null) return null
  const text = collapseWhitespace(raw.replace(/\*\*|`/g, ''))
  return text === '' ? null : truncateAtWord(text, MAX_DESCRIPTION_LENGTH)
}

function kebabCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, '-')
    .replace(/^[-._]+|-+$/g, '')
}

export interface SlugInput {
  frontmatterName: string | null
  /** Repo-relative directory that holds the SKILL.md ("" for the repo root). */
  dir: string
  /** `owner/name` */
  repo: string
}

/**
 * The frontmatter name wins when it is already slug-like (after lowercasing);
 * otherwise the containing directory name is used, and the repo name for a root SKILL.md.
 */
export function deriveSlug({ frontmatterName, dir, repo }: SlugInput): string | null {
  const name = frontmatterName?.trim().toLowerCase() ?? ''
  if (SLUG_PATTERN.test(name)) return name
  const folder = dir === '' ? repo.slice(repo.indexOf('/') + 1) : dir.slice(dir.lastIndexOf('/') + 1)
  const slug = SLUG_PATTERN.test(folder.toLowerCase()) ? folder.toLowerCase() : kebabCase(folder)
  return SLUG_PATTERN.test(slug) ? slug : null
}
