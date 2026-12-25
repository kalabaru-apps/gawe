// Name and company matching for the duplicate finder. Pure: no React, no DOM.
// Score = max(Jaro-Winkler, token set ratio / 100) on normalized names, 0..1.

// Legal forms and Indonesian honorifics that should not decide a match.
// ponytail: fixed list, add entries as real lists show new ones.
const STOP = new Set([
  'pt', 'cv', 'tbk', 'persero', 'ud', 'yayasan', 'koperasi',
  'bpk', 'bapak', 'pak', 'ibu', 'bu', 'sdr', 'sdri', 'sdra', 'saudara', 'saudari', 'tn', 'ny', 'nn',
  'sh', 'se', 'mm', 'ir', 'dr', 'drs',
])

/** Lowercase, strip accents and punctuation, drop legal forms and honorifics, collapse spaces. */
export function normalizeName(raw: string): string {
  const base = raw
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/\b(s\.\s?[hemt]|m\.\s?[hm])\b\.?/g, ' ') // S.H., S.E., M.M. degrees
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  const tokens = base.split(/\s+/).filter((t) => t && !STOP.has(t))
  return tokens.join(' ')
}

export function jaro(a: string, b: string): number {
  if (a === b) return 1
  const la = a.length, lb = b.length
  if (la === 0 || lb === 0) return 0
  const window = Math.max(0, Math.floor(Math.max(la, lb) / 2) - 1)
  const aMatch = new Array<boolean>(la).fill(false)
  const bMatch = new Array<boolean>(lb).fill(false)
  let matches = 0
  for (let i = 0; i < la; i++) {
    const lo = Math.max(0, i - window), hi = Math.min(i + window + 1, lb)
    for (let j = lo; j < hi; j++) {
      if (bMatch[j] || a[i] !== b[j]) continue
      aMatch[i] = true; bMatch[j] = true; matches++
      break
    }
  }
  if (matches === 0) return 0
  let t = 0, k = 0
  for (let i = 0; i < la; i++) {
    if (!aMatch[i]) continue
    while (!bMatch[k]) k++
    if (a[i] !== b[k]) t++
    k++
  }
  const m = matches
  return (m / la + m / lb + (m - t / 2) / m) / 3
}

/** Jaro-Winkler with prefix scale 0.1 and up to 4 common prefix characters. */
export function jaroWinkler(a: string, b: string): number {
  const j = jaro(a, b)
  if (j <= 0.7) return j
  let p = 0
  while (p < 4 && p < a.length && p < b.length && a[p] === b[p]) p++
  return j + p * 0.1 * (1 - j)
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

/** 0..100 similarity from edit distance. */
function ratio(a: string, b: string): number {
  const len = a.length + b.length
  if (len === 0) return 100
  return ((len - levenshtein(a, b)) / len) * 100
}

/** Token set ratio (0..100): same words in a different order or with extra words still score high. */
export function tokenSetRatio(a: string, b: string): number {
  const ta = new Set(a.split(' ').filter(Boolean))
  const tb = new Set(b.split(' ').filter(Boolean))
  const inter = [...ta].filter((t) => tb.has(t)).sort()
  const da = [...ta].filter((t) => !tb.has(t)).sort()
  const db = [...tb].filter((t) => !ta.has(t)).sort()
  const s0 = inter.join(' ')
  const s1 = [s0, ...da].filter(Boolean).join(' ')
  const s2 = [s0, ...db].filter(Boolean).join(' ')
  return Math.max(ratio(s0, s1), ratio(s0, s2), ratio(s1, s2))
}

/** Match score 0..1 between two raw names. Normalizes both first. */
export function scoreNames(x: string, y: string): number {
  const a = normalizeName(x), b = normalizeName(y)
  if (a === '' || b === '') return 0
  return Math.max(jaroWinkler(a, b), tokenSetRatio(a, b) / 100)
}

export interface MatchPair {
  a: string
  b: string
  /** 0..1 */
  score: number
  /** Index in list A (or first item in single-list mode). */
  ia: number
  /** Index in list B (or second item in single-list mode). */
  ib: number
}

/** Best match in B for every item of A, kept when score >= threshold. Sorted by score, best first. */
export function matchLists(listA: string[], listB: string[], threshold: number): MatchPair[] {
  const out: MatchPair[] = []
  listA.forEach((a, ia) => {
    let best = -1, bestScore = 0
    listB.forEach((b, ib) => {
      const s = scoreNames(a, b)
      if (s > bestScore) { bestScore = s; best = ib }
    })
    if (best >= 0 && bestScore >= threshold) out.push({ a, b: listB[best], score: bestScore, ia, ib: best })
  })
  return out.sort((x, y) => y.score - x.score)
}

/** Every pair inside one list (i < j) at or above threshold. O(n^2): cap the input size in the UI. */
export function findDuplicates(list: string[], threshold: number): MatchPair[] {
  const out: MatchPair[] = []
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const s = scoreNames(list[i], list[j])
      if (s >= threshold) out.push({ a: list[i], b: list[j], score: s, ia: i, ib: j })
    }
  }
  return out.sort((x, y) => y.score - x.score)
}
