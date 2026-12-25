// Offline icon name search and snippet builders. Pure, no DOM.

/**
 * Case-insensitive search over icon names. Every whitespace or dash separated term must appear in the name.
 * Ranking: exact name, then names starting with the first term, then the rest (original order kept).
 */
export function searchIcons(names: readonly string[], query: string, limit = 200): string[] {
  const terms = query.toLowerCase().split(/[\s_-]+/).filter(Boolean)
  if (terms.length === 0) return names.slice(0, limit)
  const scored: { name: string; score: number; index: number }[] = []
  names.forEach((name, index) => {
    const key = name.toLowerCase()
    if (!terms.every((t) => key.includes(t))) return
    const score = key === terms.join('') ? 0 : key.startsWith(terms[0]) ? 1 : 2
    scored.push({ name, score, index })
  })
  scored.sort((a, b) => a.score - b.score || a.index - b.index)
  return scored.slice(0, limit).map((s) => s.name)
}

export function importLine(name: string): string {
  return `import { ${name} } from 'lucide-react'`
}

export function jsxSnippet(name: string, size: number): string {
  return `<${name} size={${size}} />`
}
