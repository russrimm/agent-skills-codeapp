/** Locale-independent string comparison so ordering is identical on every machine. */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/** Cuts `text` to at most `max` characters on a word boundary and appends an ellipsis when it was shortened. */
export function truncateAtWord(text: string, max: number, ellipsis = '…'): string {
  if (text.length <= max) return text
  const limit = max - ellipsis.length
  const slice = text.slice(0, limit + 1)
  const lastSpace = slice.lastIndexOf(' ')
  const cut = lastSpace > limit * 0.5 ? slice.slice(0, lastSpace) : slice.slice(0, limit)
  return cut.replace(/[\s,;:.\-–—(]+$/, '') + ellipsis
}

export function sentenceCase(text: string): string {
  return text.length === 0 ? text : text.charAt(0).toUpperCase() + text.slice(1)
}

export function parentDir(file: string): string {
  const index = file.lastIndexOf('/')
  return index < 0 ? '' : file.slice(0, index)
}
