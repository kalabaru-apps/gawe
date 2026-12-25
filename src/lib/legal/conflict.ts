// Conflict-of-interest name matching. Pure functions, no network. Scores are a screening aid, not a conflict finding.
const LEGAL_FORMS = new Set(['pt', 'cv', 'tbk', 'ud', 'persero', 'fa', 'firma'])

/** Lowercase, drop punctuation, drop legal-form tokens (PT, CV, Tbk, ...), collapse spaces. */
export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((t) => t && !LEGAL_FORMS.has(t))
    .join(' ')
}

export function trigrams(s: string): Set<string> {
  const padded = `  ${s} `
  const out = new Set<string>()
  for (let i = 0; i + 3 <= padded.length; i++) out.add(padded.slice(i, i + 3))
  return out
}

/** Sørensen-Dice over character trigrams, 0..1. */
export function trigramDice(a: string, b: string): number {
  if (!a || !b) return 0
  const A = trigrams(a), B = trigrams(b)
  let inter = 0
  for (const g of A) if (B.has(g)) inter++
  return (2 * inter) / (A.size + B.size)
}

/** Jaro similarity, 0..1. */
export function jaro(a: string, b: string): number {
  if (a === b) return a.length ? 1 : 0
  if (!a || !b) return 0
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1)
  const aM = new Array(a.length).fill(false)
  const bM = new Array(b.length).fill(false)
  let matches = 0
  for (let i = 0; i < a.length; i++) {
    const lo = Math.max(0, i - range), hi = Math.min(i + range + 1, b.length)
    for (let j = lo; j < hi; j++) {
      if (bM[j] || a[i] !== b[j]) continue
      aM[i] = true; bM[j] = true; matches++
      break
    }
  }
  if (matches === 0) return 0
  let t = 0, k = 0
  for (let i = 0; i < a.length; i++) {
    if (!aM[i]) continue
    while (!bM[k]) k++
    if (a[i] !== b[k]) t++
    k++
  }
  t /= 2
  return (matches / a.length + matches / b.length + (matches - t) / matches) / 3
}

/** Jaro-Winkler with prefix scale 0.1, prefix up to 4 characters, boost only above 0.7. */
export function jaroWinkler(a: string, b: string): number {
  const j = jaro(a, b)
  if (j <= 0.7) return j
  let prefix = 0
  while (prefix < 4 && a[prefix] && a[prefix] === b[prefix]) prefix++
  return j + prefix * 0.1 * (1 - j)
}

export function nameScore(a: string, b: string): number {
  const x = normalizeName(a), y = normalizeName(b)
  return Math.max(trigramDice(x, y), jaroWinkler(x, y))
}

export interface ConflictMatch { name: string; score: number; flagged: boolean }

export function checkConflict(query: string, parties: string[], threshold = 0.85): ConflictMatch[] {
  return parties
    .map((name) => ({ name, score: nameScore(query, name) }))
    .filter((m) => m.name.trim() !== '')
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((m) => ({ ...m, score: Math.round(m.score * 1000) / 1000, flagged: m.score >= threshold }))
}
