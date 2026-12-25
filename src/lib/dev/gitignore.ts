/** Merge and dedupe .gitignore pattern lists. Pure. */

/** Drop repeated patterns (after trimming), keeping the first occurrence. Comments and negations (!) are kept as written. */
export function dedupePatterns(lines: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (!line.startsWith('#')) {
      if (seen.has(line)) continue
      seen.add(line)
    }
    out.push(line)
  }
  return out
}

export function mergePatterns(lists: string[][]): string[] {
  return dedupePatterns(lists.flat())
}

/** Build one .gitignore with a "# <label>" heading per stack. Duplicates across stacks are written once. */
export function buildGitignore(sections: { label: string; patterns: string[] }[], extra: string[] = []): string {
  const seen = new Set<string>()
  const blocks: string[] = []
  for (const s of sections) {
    const fresh = dedupePatterns(s.patterns).filter((p) => !p.startsWith('#') && !seen.has(p))
    fresh.forEach((p) => seen.add(p))
    if (fresh.length) blocks.push([`# ${s.label}`, ...fresh].join('\n'))
  }
  const own = dedupePatterns(extra).filter((p) => !seen.has(p))
  if (own.length) blocks.push(['# Project', ...own].join('\n'))
  return blocks.join('\n\n') + '\n'
}
