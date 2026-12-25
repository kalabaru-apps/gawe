// Keyword clustering: light stemming, token-overlap union-find, heuristic intent. Pure.

export type Lang = 'en' | 'id'
export type Intent = 'informational' | 'commercial' | 'transactional' | 'navigational' | 'unknown'

const STOP_EN = new Set('a an the and or of to for in on at by with from is are be how what why when where which who do does can i my your you it this that'.split(' '))
const STOP_ID = new Set('yang dan di ke dari untuk dengan pada adalah itu ini atau apa bagaimana kenapa mengapa kapan dimana siapa saya aku kamu anda ada tidak bisa agar sebagai dalam oleh'.split(' '))

const HINT_ID = new Set('cara harga beli murah resep panduan membuat terbaik jual pesan'.split(' '))

export function detectLang(keywords: string[]): Lang {
  let id = 0
  let en = 0
  for (const k of keywords.slice(0, 500)) for (const w of k.toLowerCase().split(/\s+/)) { if (STOP_ID.has(w) || HINT_ID.has(w)) id++; if (STOP_EN.has(w)) en++ }
  return id > en ? 'id' : 'en'
}

export function stemEn(w: string): string {
  if (w.length < 4) return w
  let s = w
  if (/ies$/.test(s) && s.length > 4) s = s.slice(0, -3) + 'y'
  else if (/(ing|ed)$/.test(s) && s.length - (s.endsWith('ing') ? 3 : 2) >= (s.endsWith('ing') ? 3 : 4)) {
    s = s.replace(/(ing|ed)$/, '')
    if (/([^aeiouls])\1$/.test(s)) s = s.slice(0, -1)
  } else if (/s$/.test(s) && !/(ss|us|is)$/.test(s)) s = s.slice(0, -1)
  return s
}

const ID_PREFIX = ['meng', 'meny', 'mem', 'men', 'peng', 'peny', 'pem', 'pen', 'ber', 'ter', 'di', 'ke', 'se', 'me', 'pe']
const ID_SUFFIX = ['kan', 'nya', 'lah', 'kah', 'an']
export function stemId(w: string): string {
  let s = w
  for (const x of ID_SUFFIX) if (s.endsWith(x) && s.length - x.length >= 4) { s = s.slice(0, -x.length); break }
  for (const x of ID_PREFIX) if (s.startsWith(x) && s.length - x.length >= 4) { s = s.slice(x.length); break }
  return s
}

export function tokens(kw: string, lang: Lang): { stem: string; surface: string }[] {
  const stop = lang === 'id' ? STOP_ID : STOP_EN
  const stem = lang === 'id' ? stemId : stemEn
  const out: { stem: string; surface: string }[] = []
  for (const w of kw.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (!w || stop.has(w)) continue
    const st = stem(w)
    if (!out.some((o) => o.stem === st)) out.push({ stem: st, surface: w })
  }
  return out
}

const RX = {
  transactional: /\b(buy|price|prices|cheap|discount|coupon|order|shop|for sale|harga|beli|diskon|murah|promo|jual|pesan)\b/i,
  commercial: /\b(best|top|review|reviews|vs|versus|compare|comparison|alternative|terbaik|ulasan|rekomendasi|bandingkan|perbandingan)\b/i,
  navigational: /\b(login|log in|sign in|signin|official|website|masuk|resmi|portal|daftar akun)\b/i,
  informational: /\b(how|what|why|when|where|who|guide|tutorial|tips|meaning|cara|apa|mengapa|kenapa|bagaimana|kapan|panduan|pengertian|arti)\b/i,
}
export function intentOf(kw: string): Intent {
  if (RX.transactional.test(kw)) return 'transactional'
  if (RX.commercial.test(kw)) return 'commercial'
  if (RX.navigational.test(kw)) return 'navigational'
  if (RX.informational.test(kw)) return 'informational'
  return 'unknown'
}

export interface Cluster { label: string; keywords: string[]; intent: Intent }
export interface Options { threshold?: number; lang?: Lang | 'auto' }

export const MAX_KEYWORDS = 5000
const POSTING_CAP = 800

export function clusterKeywords(input: string[], opt: Options = {}): { clusters: Cluster[]; lang: Lang; skipped: number } {
  const seen = new Set<string>()
  const all: string[] = []
  for (const k of input.map((x) => x.trim()).filter(Boolean)) {
    const key = k.toLowerCase()
    if (!seen.has(key)) { seen.add(key); all.push(k) }
  }
  const kws = all.slice(0, MAX_KEYWORDS)
  const lang = !opt.lang || opt.lang === 'auto' ? detectLang(kws) : opt.lang
  const th = opt.threshold ?? 0.5
  const toks = kws.map((k) => tokens(k, lang))
  const sets = toks.map((t) => new Set(t.map((x) => x.stem)))
  const post = new Map<string, number[]>()
  sets.forEach((s, i) => s.forEach((t) => { if (!post.has(t)) post.set(t, []); post.get(t)!.push(i) }))
  const parent = kws.map((_, i) => i)
  const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x] } return x }
  for (let i = 0; i < kws.length; i++) {
    const shared = new Map<number, number>()
    for (const t of sets[i]) {
      const p = post.get(t)!
      if (p.length > POSTING_CAP) continue // ponytail: very common tokens skipped, add IDF weighting when lists exceed this
      for (const j of p) if (j > i) shared.set(j, (shared.get(j) ?? 0) + 1)
    }
    for (const [j, c] of shared) {
      if (c / (sets[i].size + sets[j].size - c) >= th) parent[find(j)] = find(i)
    }
  }
  const groups = new Map<number, number[]>()
  kws.forEach((_, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r)!.push(i) })
  const clusters: Cluster[] = []
  for (const idx of groups.values()) {
    const cnt = new Map<string, number>()
    const surf = new Map<string, Map<string, number>>()
    for (const i of idx) for (const t of toks[i]) {
      cnt.set(t.stem, (cnt.get(t.stem) ?? 0) + 1)
      if (!surf.has(t.stem)) surf.set(t.stem, new Map())
      surf.get(t.stem)!.set(t.surface, (surf.get(t.stem)!.get(t.surface) ?? 0) + 1)
    }
    const ranked = [...cnt.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    const need = Math.ceil(idx.length / 2)
    let pick = ranked.filter(([, c]) => c >= need).slice(0, 3)
    if (!pick.length) pick = ranked.slice(0, 1)
    const label = pick.map(([s]) => [...surf.get(s)!.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0]).join(' ') || kws[idx[0]]
    const ic = new Map<Intent, number>()
    for (const i of idx) { const it = intentOf(kws[i]); if (it !== 'unknown') ic.set(it, (ic.get(it) ?? 0) + 1) }
    const intent = [...ic.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'unknown'
    clusters.push({ label, keywords: idx.map((i) => kws[i]), intent })
  }
  clusters.sort((a, b) => b.keywords.length - a.keywords.length || (a.label < b.label ? -1 : 1))
  return { clusters, lang, skipped: Math.max(0, all.length - kws.length) }
}

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
export function toCsv(cs: Cluster[]): string {
  const rows = ['keyword,cluster,intent']
  for (const c of cs) for (const k of c.keywords) rows.push([k, c.label, intentOf(k)].map(cell).join(','))
  return rows.join('\r\n') + '\r\n'
}
