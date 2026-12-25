/**
 * Tool search: one ranking for the command palette, the home page and category filters.
 * Pure (no DOM, no React) so scripts/search.check.ts can run it under Node.
 */

export interface SearchDoc {
  id: string
  /** Names in every language the UI supports (display name first) */
  names: string[]
  aliases: string[]
  keywords: string[]
  description: string
  /** Category and shelf labels, so "marketing" or "tax" finds the group too */
  groups: string[]
  /** Added to the score: favourites, recents, "new" */
  boost?: number
}

export interface SearchHit { id: string; score: number }

/** Lowercase, strip accents and punctuation, split on whitespace. */
export function normalize(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** Very light stemming: "tables" -> "table", "invoices" -> "invoice". */
export function stem(token: string): string {
  if (token.length > 4 && token.endsWith('es') && /(s|x|z|ch|sh)es$/.test(token)) return token.slice(0, -2)
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1)
  return token
}

export function tokens(input: string): string[] {
  return normalize(input).split(' ').filter(Boolean).map(stem)
}

/** Levenshtein distance, early exit above `max`. */
export function editDistance(a: string, b: string, max = 1): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = cur[0]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      best = Math.min(best, cur[j])
    }
    if (best > max) return max + 1
    prev = cur
  }
  return prev[b.length]
}

/** Best score one query token earns against one document. 0 means no match. */
function tokenScore(q: string, d: SearchDoc): number {
  let best = 0
  const nameTokens = d.names.flatMap((n) => tokens(n))
  const aliasTokens = d.aliases.flatMap((a) => tokens(a))
  const keywordTokens = d.keywords.flatMap((k) => tokens(k))
  const groupTokens = d.groups.flatMap((g) => tokens(g))
  const descTokens = tokens(d.description)

  if (d.names.some((n) => normalize(n) === q)) best = Math.max(best, 100)
  else if (nameTokens.some((t) => t === q)) best = Math.max(best, 90)
  if (nameTokens.some((t) => t.startsWith(q))) best = Math.max(best, 80)
  if (aliasTokens.some((t) => t === q)) best = Math.max(best, 70)
  if (nameTokens.some((t) => t.startsWith(q))) best = Math.max(best, 50)
  if (aliasTokens.some((t) => t.startsWith(q)) || keywordTokens.some((t) => t.startsWith(q))) best = Math.max(best, 40)
  if (groupTokens.some((t) => t.startsWith(q))) best = Math.max(best, 25)
  if (descTokens.some((t) => t.startsWith(q))) best = Math.max(best, 15)
  // Typo tolerance: one edit, only for tokens long enough that one edit is meaningful.
  if (best === 0 && q.length >= 5) {
    const pool = [...nameTokens, ...aliasTokens]
    if (pool.some((t) => t.length >= 4 && editDistance(q, t, 1) <= 1)) best = 25
  }
  return best
}

/**
 * Rank documents for a query. Every query token must match something (AND).
 * Results are sorted by score, then by name for stable ordering.
 */
export function search(query: string, docs: SearchDoc[], limit = 40): SearchHit[] {
  const qTokens = tokens(query)
  const phrase = normalize(query)
  if (qTokens.length === 0) return []
  const hits: SearchHit[] = []
  for (const d of docs) {
    let score = 0
    let ok = true
    for (const q of qTokens) {
      const s = tokenScore(q, d)
      if (s === 0) { ok = false; break }
      score += s
    }
    if (!ok) continue
    if (phrase && d.names.some((n) => normalize(n) === phrase)) score += 100
    hits.push({ id: d.id, score: score + (d.boost ?? 0) })
  }
  const nameOf = new Map(docs.map((d) => [d.id, normalize(d.names[0] ?? d.id)]))
  hits.sort((a, b) => b.score - a.score || (nameOf.get(a.id)! < nameOf.get(b.id)! ? -1 : 1))
  return hits.slice(0, limit)
}
