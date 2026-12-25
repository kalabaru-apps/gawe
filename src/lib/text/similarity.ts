export interface Tok { w: string; start: number; end: number }
export const MAX_CHARS = 20000

export function tokenize(text: string): Tok[] {
  const out: Tok[] = []
  for (const m of text.matchAll(/[\p{L}\p{N}]+(?:['\u2019][\p{L}\p{N}]+)*/gu)) {
    out.push({ w: m[0].toLowerCase().replace(/\u2019/g, "'"), start: m.index!, end: m.index! + m[0].length })
  }
  return out
}

export function ngrams(words: string[], n: number): string[] {
  const out: string[] = []
  for (let i = 0; i + n <= words.length; i++) out.push(words.slice(i, i + n).join(' '))
  return out
}

export function jaccard(a: string[], b: string[]): number {
  const A = new Set(a)
  const B = new Set(b)
  if (!A.size && !B.size) return 0
  let inter = 0
  for (const x of A) if (B.has(x)) inter++
  return inter / (A.size + B.size - inter)
}

/** Shared shingles divided by the smaller set: how much of the shorter text is found in the other. */
export function overlap(a: string[], b: string[]): number {
  const A = new Set(a)
  const B = new Set(b)
  const min = Math.min(A.size, B.size)
  if (!min) return 0
  let inter = 0
  for (const x of A) if (B.has(x)) inter++
  return inter / min
}

export function cosineTF(a: string[], b: string[]): number {
  const fa = new Map<string, number>()
  const fb = new Map<string, number>()
  for (const w of a) fa.set(w, (fa.get(w) ?? 0) + 1)
  for (const w of b) fb.set(w, (fb.get(w) ?? 0) + 1)
  let dot = 0
  let na = 0
  let nb = 0
  for (const [w, c] of fa) { na += c * c; dot += c * (fb.get(w) ?? 0) }
  for (const c of fb.values()) nb += c * c
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

export function levenshtein(a: string, b: string): number {
  let s = 0
  while (s < a.length && s < b.length && a[s] === b[s]) s++
  let ea = a.length
  let eb = b.length
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb-- }
  const x = a.slice(s, ea)
  const y = b.slice(s, eb)
  if (!x.length) return y.length
  if (!y.length) return x.length
  let prev = new Uint32Array(y.length + 1)
  let cur = new Uint32Array(y.length + 1)
  for (let j = 0; j <= y.length; j++) prev[j] = j
  for (let i = 1; i <= x.length; i++) {
    cur[0] = i
    const xi = x.charCodeAt(i - 1)
    for (let j = 1; j <= y.length; j++) {
      const c = prev[j - 1] + (xi === y.charCodeAt(j - 1) ? 0 : 1)
      const d = prev[j] + 1
      const ins = cur[j - 1] + 1
      cur[j] = c < d ? (c < ins ? c : ins) : d < ins ? d : ins
    }
    ;[prev, cur] = [cur, prev]
  }
  return prev[y.length]
}

/** 1 - edit distance / longer length, on the first MAX_CHARS characters of each text. */
export function charSimilarity(a: string, b: string): number {
  const x = a.slice(0, MAX_CHARS)
  const y = b.slice(0, MAX_CHARS)
  const m = Math.max(x.length, y.length)
  return m ? 1 - levenshtein(x, y) / m : 1
}

export interface Range { start: number; end: number }
export interface Shared { ranges: [Range[], Range[]]; passages: { text: string; words: number }[]; longest: number; coveredA: number; coveredB: number }

/** Maximal runs of at least minRun identical consecutive words (case-folded) shared by both texts. */
export function sharedPassages(textA: string, textB: string, minRun: number): Shared {
  const A = tokenize(textA)
  const B = tokenize(textB)
  const n = Math.max(1, minRun)
  const index = new Map<string, number[]>()
  for (let j = 0; j + n <= B.length; j++) {
    const k = B.slice(j, j + n).map((t) => t.w).join(' ')
    const l = index.get(k)
    if (l) { if (l.length < 50) l.push(j) } else index.set(k, [j])
  }
  const ca = new Uint8Array(A.length)
  const cb = new Uint8Array(B.length)
  const found: { i: number; len: number }[] = []
  let longest = 0
  for (let i = 0; i + n <= A.length; i++) {
    const js = index.get(A.slice(i, i + n).map((t) => t.w).join(' '))
    if (!js) continue
    let best = 0
    let bj = 0
    for (const j of js) {
      let len = n
      while (i + len < A.length && j + len < B.length && A[i + len].w === B[j + len].w) len++
      if (len > best) { best = len; bj = j }
    }
    for (let k = 0; k < best; k++) { ca[i + k] = 1; cb[bj + k] = 1 }
    for (const j of js) {
      let len = n
      while (i + len < A.length && j + len < B.length && A[i + len].w === B[j + len].w) len++
      for (let k = 0; k < len; k++) cb[j + k] = 1
    }
    found.push({ i, len: best })
    longest = Math.max(longest, best)
    i += best - n // skip the rest of this run
  }
  const toRanges = (t: Tok[], c: Uint8Array): Range[] => {
    const out: Range[] = []
    for (let i = 0; i < t.length; i++) {
      if (!c[i]) continue
      let k = i
      while (k + 1 < t.length && c[k + 1]) k++
      out.push({ start: t[i].start, end: t[k].end })
      i = k
    }
    return out
  }
  const passages = found.sort((x, y) => y.len - x.len).slice(0, 8).map((f) => ({
    text: textA.slice(A[f.i].start, A[f.i + f.len - 1].end), words: f.len,
  }))
  const sum = (c: Uint8Array) => c.reduce((s, v) => s + v, 0)
  return { ranges: [toRanges(A, ca), toRanges(B, cb)], passages, longest, coveredA: A.length ? sum(ca) / A.length : 0, coveredB: B.length ? sum(cb) / B.length : 0 }
}

export type Verdict = 'low' | 'medium' | 'high'
// ponytail: fixed rule-of-thumb bands (20 / 50 percent), add user-editable thresholds when asked
export const verdict = (overlapScore: number): Verdict => (overlapScore < 0.2 ? 'low' : overlapScore < 0.5 ? 'medium' : 'high')

export interface Report { jaccard: number; overlap: number; cosine: number; longestRun: number; verdict: Verdict; words: [number, number] }
export function compare(a: string, b: string, n: number): Report & { shared: Shared } {
  const wa = tokenize(a).map((t) => t.w)
  const wb = tokenize(b).map((t) => t.w)
  const ga = ngrams(wa, n)
  const gb = ngrams(wb, n)
  const ov = overlap(ga, gb)
  const shared = sharedPassages(a, b, n)
  return { jaccard: jaccard(ga, gb), overlap: ov, cosine: cosineTF(wa, wb), longestRun: shared.longest, verdict: verdict(ov), words: [wa.length, wb.length], shared }
}
