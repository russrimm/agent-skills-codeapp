const ACRONYMS = new Set([
  'ai', 'api', 'apis', 'aws', 'cli', 'css', 'csv', 'ci', 'cd', 'cms', 'crm', 'db', 'docx', 'gcp', 'html', 'http', 'https', 'ios', 'json',
  'jwt', 'llm', 'llms', 'mcp', 'ml', 'oauth', 'pdf', 'pptx', 'qa', 'rag', 'rest', 'rss', 'sdk', 'sdks', 'seo', 'sql', 'svg', 'tdd', 'tts',
  'ui', 'ux', 'xlsx', 'xml', 'yaml',
])

/** Turns a CLI skill slug such as "find-skills" into a display name such as "Find Skills". */
export function displayName(slug: string): string {
  const words = slug
    .split(/[-_\s]+/)
    .map((w) => w.trim())
    .filter(Boolean)
  if (words.length === 0) return slug
  return words
    .map((word) => {
      const lower = word.toLowerCase()
      if (ACRONYMS.has(lower)) return lower.toUpperCase()
      return lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join(' ')
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const full = new Intl.NumberFormat('en-US')

/** Compact install count for list rows, for example 246000 -> "246K". */
export function formatCompact(value: number): string {
  return compact.format(value)
}

/** Full install count for the detail pane, for example 4100000 -> "4,100,000". */
export function formatFull(value: number): string {
  return full.format(value)
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${formatFull(count)} ${count === 1 ? singular : plural}`
}

/** First letter or digit of a publisher name, used for the avatar tile. */
export function initialOf(name: string): string {
  const match = name.match(/[\p{L}\p{N}]/u)
  return match ? match[0].toUpperCase() : '?'
}
