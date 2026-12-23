/** Compiles a path glob: `*` and `?` stay inside a segment, `**` crosses segments. */
export function globToRegExp(glob: string): RegExp {
  let source = ''
  let index = 0
  while (index < glob.length) {
    const char = glob[index]
    if (char === '*') {
      if (glob[index + 1] === '*') {
        if (glob[index + 2] === '/') {
          source += '(?:.*/)?'
          index += 3
        } else {
          source += '.*'
          index += 2
        }
      } else {
        source += '[^/]*'
        index += 1
      }
    } else if (char === '?') {
      source += '[^/]'
      index += 1
    } else {
      source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&')
      index += 1
    }
  }
  return new RegExp(`^${source}$`)
}

const globCache = new Map<string, RegExp>()

export function matchesGlob(value: string, glob: string): boolean {
  let pattern = globCache.get(glob)
  if (!pattern) globCache.set(glob, (pattern = globToRegExp(glob)))
  return pattern.test(value)
}

export function matchesAny(value: string, globs: readonly string[] | undefined): boolean {
  return !!globs && globs.some((glob) => matchesGlob(value, glob))
}
