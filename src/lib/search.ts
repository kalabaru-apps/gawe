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
  /** Category id, used to favour tools next to the one the user is on */
  category?: string
}

export interface SearchHit {
  id: string
  score: number
  /** The alias or keyword that matched when the name did not ("kwitansi" for Invoice), shown under the result */
  why?: string
}

export interface SearchOptions { /** Favour this category (the page the user is on) */ category?: string }

/** Words that carry no meaning in a request: "how to compress a pdf" searches "compress pdf". */
const FILLER = new Set([
  'how', 'to', 'a', 'an', 'the', 'for', 'my', 'i', 'want', 'need', 'can', 'you', 'please', 'with', 'of', 'me', 'do', 'make',
  'cara', 'untuk', 'membuat', 'buat', 'dengan', 'ke', 'dari', 'yang', 'saya', 'mau', 'ingin', 'bisa', 'tolong', 'dong',
])

/** Everyday words people type for what a tool is called. Matches score a little below the real word. */
const SYNONYMS: Record<string, string[]> = {
  shrink: ['compress'], reduce: ['compress'], smaller: ['compress'], minify: ['compress'], kecilkan: ['compress'],
  merge: ['combine', 'join'], combine: ['merge'], join: ['merge'], gabung: ['merge'], gabungkan: ['merge'],
  split: ['divide', 'separate'], cut: ['trim', 'split'], potong: ['trim', 'split'],
  pic: ['image'], picture: ['image'], photo: ['image'], foto: ['image'], gambar: ['image'],
  vid: ['video'], movie: ['video'], film: ['video'],
  doc: ['document'], word: ['docx'], excel: ['xlsx', 'spreadsheet'], sheet: ['spreadsheet'],
  prettify: ['format', 'beautify'], pretty: ['format'], rapikan: ['format', 'clean'],
  encrypt: ['aes'], decrypt: ['aes'], guid: ['uuid'], uuid: ['guid'], colour: ['color'], color: ['colour'],
  calc: ['calculator'], hitung: ['calculator'], timer: ['countdown', 'stopwatch'], stopwatch: ['timer'],
  generate: ['generator'], create: ['generator', 'builder', 'maker'], edit: ['editor'], view: ['viewer'], open: ['viewer'],
  scan: ['ocr'], compare: ['diff'], diff: ['compare'], clean: ['cleaner'], remove: ['cleaner'], extract: ['extractor'],
  tax: ['pajak'], pajak: ['tax'], draw: ['whiteboard', 'sketch'], plan: ['planner'], schedule: ['planner', 'calendar'],
  sign: ['signature'], ttd: ['signature'], convert: ['converter'], ubah: ['converter'],
}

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
export function search(query: string, docs: SearchDoc[], limit = 40, opts: SearchOptions = {}): SearchHit[] {
  const all = tokens(query)
  // Drop filler words, unless that would leave nothing to search for.
  const content = all.filter((t) => !FILLER.has(t))
  const qTokens = content.length ? content : all
  const phrase = normalize(query)
  if (qTokens.length === 0) return []
  const hits: SearchHit[] = []
  for (const d of docs) {
    let score = 0
    let ok = true
    for (const q of qTokens) {
      let s = tokenScore(q, d)
      for (const syn of SYNONYMS[q] ?? []) s = Math.max(s, Math.round(tokenScore(syn, d) * 0.8))
      if (s === 0) { ok = false; break }
      score += s
    }
    if (!ok) continue
    if (phrase && d.names.some((n) => normalize(n) === phrase)) score += 100
    if (opts.category && d.category === opts.category) score += 6
    hits.push({ id: d.id, score: score + (d.boost ?? 0), why: reason(qTokens, d) })
  }
  const nameOf = new Map(docs.map((d) => [d.id, normalize(d.names[0] ?? d.id)]))
  // Equal scores: the shorter name is usually the plainer, more central tool ("PDF Compress" before "PDF Digital Signature Inspector").
  hits.sort((a, b) => b.score - a.score || nameOf.get(a.id)!.length - nameOf.get(b.id)!.length || (nameOf.get(a.id)! < nameOf.get(b.id)! ? -1 : 1))
  return hits.slice(0, limit)
}

/** The alias or keyword that explains a hit whose name does not contain the query. */
function reason(qs: string[], d: SearchDoc): string | undefined {
  const nameTokens = d.names.flatMap((n) => tokens(n))
  const inName = (q: string) => [q, ...(SYNONYMS[q] ?? [])].some((w) => nameTokens.some((t) => t.startsWith(w)))
  if (qs.every(inName)) return undefined
  for (const text of [...d.aliases, ...d.keywords]) {
    const tt = tokens(text)
    if (qs.some((q) => !inName(q) && tt.some((t) => t.startsWith(q)))) return text
  }
  return undefined
}

/** How many of the hits fall in each category, for the filter chips. */
export function countByCategory(hits: SearchHit[], docs: SearchDoc[]): Map<string, number> {
  const cat = new Map(docs.map((d) => [d.id, d.category ?? '']))
  const out = new Map<string, number>()
  for (const h of hits) out.set(cat.get(h.id) ?? '', (out.get(cat.get(h.id) ?? '') ?? 0) + 1)
  return out
}
