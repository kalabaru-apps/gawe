import { isStop, type StopLang } from './stopwords-en-id.ts'

export const TOKEN_RE = /[\p{L}\p{N}]+(?:['\u2019][\p{L}\p{N}]+)*/gu

export function tokenize(text: string, caseFold = true): string[] {
  const m = text.match(TOKEN_RE) ?? []
  return caseFold ? m.map((w) => w.toLowerCase()) : m
}

export interface FreqOptions {
  caseFold: boolean
  minLen: number
  stop: StopLang
  top: number
}

export interface FreqRow {
  term: string
  count: number
  /** count / total words * 100 */
  density: number
}

export interface FreqResult {
  total: number
  unique: number
  words: FreqRow[]
  bigrams: FreqRow[]
  trigrams: FreqRow[]
}

export const DEFAULTS: FreqOptions = { caseFold: true, minLen: 1, stop: 'none', top: 20 }

function rank(counts: Map<string, number>, total: number, top: number): FreqRow[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, top)
    .map(([term, count]) => ({ term, count, density: total ? (count / total) * 100 : 0 }))
}

/**
 * Density is occurrences / total words (all tokens, before filters).
 * ponytail: minLen applies to single words only; n-grams drop only stopword edges, add per-token minLen when needed.
 */
export function frequency(text: string, opt: Partial<FreqOptions> = {}): FreqResult {
  const o = { ...DEFAULTS, ...opt }
  const toks = tokenize(text, o.caseFold)
  const total = toks.length
  const lc = (w: string) => w.toLowerCase()
  const stop = (w: string) => isStop(lc(w), o.stop)
  const uni = new Map<string, number>()
  for (const w of toks) {
    if (w.length < o.minLen || stop(w)) continue
    uni.set(w, (uni.get(w) ?? 0) + 1)
  }
  const grams = (n: number) => {
    const m = new Map<string, number>()
    for (let i = 0; i + n <= total; i++) {
      if (stop(toks[i]) || stop(toks[i + n - 1])) continue
      const g = toks.slice(i, i + n).join(' ')
      m.set(g, (m.get(g) ?? 0) + 1)
    }
    return m
  }
  return {
    total,
    unique: new Set(toks).size,
    words: rank(uni, total, o.top),
    bigrams: rank(grams(2), total, o.top),
    trigrams: rank(grams(3), total, o.top),
  }
}

export const KEYWORD_WARN_PCT = 3

export interface KeywordReport {
  phrase: string
  count: number
  density: number
  warn: boolean
}

/** Exact, case-insensitive match of the phrase's words in sequence. */
export function keywordDensity(text: string, phrase: string): KeywordReport {
  const toks = tokenize(text, true)
  const p = tokenize(phrase, true)
  let count = 0
  if (p.length && toks.length) {
    for (let i = 0; i + p.length <= toks.length; i++) {
      let ok = true
      for (let j = 0; j < p.length; j++) if (toks[i + j] !== p[j]) { ok = false; break }
      if (ok) count++
    }
  }
  const density = toks.length ? (count / toks.length) * 100 : 0
  return { phrase: p.join(' '), count, density, warn: density > KEYWORD_WARN_PCT }
}

function csvCell(s: string | number): string {
  const v = String(s)
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

export function toCsv(r: FreqResult): string {
  const lines = ['type,term,count,density_percent']
  const add = (t: string, rows: FreqRow[]) => rows.forEach((x) => lines.push([t, x.term, x.count, x.density.toFixed(4)].map(csvCell).join(',')))
  add('word', r.words)
  add('bigram', r.bigrams)
  add('trigram', r.trigrams)
  return lines.join('\n')
}
