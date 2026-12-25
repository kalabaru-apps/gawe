import { STOP_EN, STOP_ID } from './stopwords-en-id.ts'

export type Lang = 'en' | 'id'

export const WORD_RE = /[\p{L}\p{N}]+(?:['\u2019-][\p{L}\p{N}]+)*/gu
const norm = (s: string) => s.replace(/\u2019/g, "'")

export function words(text: string): string[] {
  return norm(text).match(WORD_RE) ?? []
}

const ABBR = new Set(['dr', 'mr', 'mrs', 'ms', 'prof', 'vs', 'etc', 'dll', 'dsb', 'dst', 'yg', 'dg', 'sdr', 'bpk', 'ir', 'hj', 'drs', 'st', 'jr', 'sr', 'no', 'tn', 'ny'])

/** ponytail: small abbreviation list, add a real sentence segmenter (Intl.Segmenter) when texts are abbreviation-heavy. */
export function sentences(text: string): string[] {
  const t = norm(text)
  const out: string[] = []
  let start = 0
  const re = /[.!?]+["')\]]*(?=\s|$)|\n\s*\n/g
  let m: RegExpExecArray | null
  while ((m = re.exec(t))) {
    const end = m.index + m[0].length
    if (m[0][0] === '.' && m[0].replace(/["')\]]/g, '') === '.') {
      const prev = t.slice(start, m.index).match(/([\p{L}]+)$/u)?.[1]?.toLowerCase()
      if (prev && (ABBR.has(prev) || prev.length === 1)) continue
    }
    const s = t.slice(start, end).trim()
    if (s) out.push(s)
    start = end
  }
  const rest = t.slice(start).trim()
  if (rest) out.push(rest)
  return out.filter((s) => words(s).length > 0)
}

/** English syllables: vowel groups, silent trailing e/es/ed, min 1. ponytail: heuristic (misses "idea", "area"), add a dictionary when exact counts matter. */
export function syllablesEn(word: string): number {
  let w = word.toLowerCase().replace(/[^a-z]/g, '')
  if (!w) return 0
  if (w.length <= 3) return 1
  w = w.replace(/(?:[^laeiouy]es|[^tdaeiouy]ed|[^laeiouy]e)$/, '').replace(/^y/, '')
  const g = w.match(/[aeiouy]+/g)
  return Math.max(1, g ? g.length : 1)
}

/** Indonesian syllables: each vowel is one, except au/ai/oi at word end. */
export function syllablesId(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '')
  if (!w) return 0
  const v = w.match(/[aeiou]/g)?.length ?? 0
  const diph = /(?:au|ai|oi)$/.test(w) ? 1 : 0
  return Math.max(1, v - diph)
}

const syl = (w: string, lang: Lang) => (lang === 'en' ? syllablesEn(w) : syllablesId(w))

export function detectLang(text: string): { lang: Lang; en: number; id: number } {
  const ws = words(text).map((w) => w.toLowerCase())
  if (!ws.length) return { lang: 'en', en: 0, id: 0 }
  let e = 0, i = 0
  for (const w of ws) { if (STOP_EN.has(w)) e++; if (STOP_ID.has(w)) i++ }
  return { lang: i > e ? 'id' : 'en', en: e / ws.length, id: i / ws.length }
}

export const LONG_SENTENCE = { en: 25, id: 22 }

const FILLER: Record<Lang, string[]> = {
  en: ['very', 'really', 'just', 'actually', 'basically', 'quite', 'rather', 'somewhat', 'literally', 'simply', 'totally', 'in order to', 'kind of', 'sort of', 'a bit', 'pretty much', 'at the end of the day'],
  id: ['sangat', 'sekali', 'agak', 'yang mana', 'dalam rangka', 'pada dasarnya', 'sebenarnya', 'sesungguhnya', 'tentunya', 'tentu saja', 'pada umumnya', 'bisa dikatakan', 'banyak sekali'],
}
const INFORMAL_ID = ['nggak', 'ngga', 'gak', 'ga', 'banget', 'sih', 'dong', 'deh', 'kok', 'lho', 'loh', 'nih', 'tuh', 'aja', 'udah', 'gue', 'gua', 'lu', 'lo', 'bgt', 'emang', 'kayak', 'gimana', 'kenapa sih']
const INFORMAL_EN = ['gonna', 'wanna', 'gotta', 'kinda', 'sorta', 'yeah', 'yep', 'nope', 'hey', 'lol', 'omg', 'cool', 'awesome', 'stuff', 'guys', 'ok', 'okay', 'btw']
const SECOND = { en: /^(you|your|yours|yourself|yourselves)(?:'\w+)?$/, id: /^(kamu|kau|engkau|kalian|anda|lu|lo)$/ }
const NOT_ADVERB = new Set(['family', 'only', 'early', 'july', 'supply', 'reply', 'apply', 'assembly', 'belly', 'bully', 'holy', 'ugly', 'lily', 'rely', 'italy', 'jelly', 'rally', 'silly', 'daily', 'friendly', 'lonely', 'lovely', 'likely', 'unlikely', 'ally', 'anomaly', 'fly', 'butterfly', 'monopoly', 'multiply', 'imply', 'comply'])
const PARTICIPLE = /\b(?:am|is|are|was|were|be|been|being)\s+(?:\w+ly\s+)?(?:\w{2,}ed|known|made|done|given|taken|seen|written|built|found|held|kept|left|sent|shown|told|thought|brought|bought|caught|taught|sold|paid|said|chosen|broken|driven|spoken|stolen|worn|born|begun|drawn|grown)\b/gi
const NOT_PASSIVE_ID = new Set(['dia', 'dari', 'dua', 'diam', 'dinding', 'dini', 'dingin', 'direktur', 'diri', 'disiplin', 'dinas', 'divisi', 'diskusi', 'digital', 'diagram', 'diskon', 'distribusi', 'dikit', 'dimana', 'disini', 'disitu', 'diameter', 'dialog', 'diet', 'dimensi', 'dinamis', 'diploma', 'direksi', 'dirasa', 'disk', 'distrik', 'diagnosis', 'dinasti', 'dilema', 'dirigen', 'dikotomi'])

function phraseRe(p: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])${p.replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu')
}

export interface ReadabilityReport {
  lang: Lang
  words: number
  sentences: number
  syllables: number
  chars: number
  asl: number
  asw: number
  /** Flesch Reading Ease (en) or heuristic Flesch-style score (id). Not clamped. */
  score: number
  grade: number | null
  fog: number | null
  complexWords: number
  band: string
  longSentences: { text: string; words: number }[]
  passive: string[]
  adverbs: { word: string; count: number }[]
  fillers: { phrase: string; count: number }[]
  repeatedStarts: { word: string; run: number }[]
  tone: { label: 'formal' | 'neutral' | 'casual'; score: number; contractions: number; informal: number; exclamations: number; secondPerson: number }
  readMinutes: number
  speakMinutes: number
}

export const READ_WPM = 200
export const SPEAK_WPM = 130

export function bandFor(score: number): string {
  if (score >= 90) return 'very easy'
  if (score >= 80) return 'easy'
  if (score >= 70) return 'fairly easy'
  if (score >= 60) return 'standard'
  if (score >= 50) return 'fairly difficult'
  if (score >= 30) return 'difficult'
  return 'very difficult'
}

/** English: Flesch (1948). */
export const fleschEn = (asl: number, asw: number) => 206.835 - 1.015 * asl - 84.6 * asw
/** FK grade level. */
export const gradeEn = (asl: number, asw: number) => 0.39 * asl + 11.8 * asw - 15.59
/**
 * ponytail: Indonesian has no single standard formula. This is the original Flesch formula with syllables per word divided by 1.7
 * (rough ratio of Indonesian to English syllables per word). Use to compare drafts only; add a validated formula when one is chosen.
 */
export const fleschId = (asl: number, asw: number) => 206.835 - 1.015 * asl - 84.6 * (asw / 1.7)

export function analyze(text: string, lang: Lang): ReadabilityReport {
  const sents = sentences(text)
  const ws = words(text)
  const n = ws.length
  const sylls = ws.map((w) => syl(w, lang))
  const syllables = sylls.reduce((a, b) => a + b, 0)
  const asl = sents.length ? n / sents.length : 0
  const asw = n ? syllables / n : 0
  const complexWords = sylls.filter((s) => s >= 3).length
  const score = n ? (lang === 'en' ? fleschEn(asl, asw) : fleschId(asl, asw)) : 0
  const lower = ws.map((w) => w.toLowerCase())

  const limit = LONG_SENTENCE[lang]
  const longSentences = sents.map((s) => ({ text: s, words: words(s).length })).filter((s) => s.words > limit)

  let passive: string[] = []
  if (lang === 'en') passive = [...norm(text).matchAll(PARTICIPLE)].map((m) => m[0])
  else passive = ws.filter((w) => /^di[a-z]{4,}$/i.test(w) && !NOT_PASSIVE_ID.has(w.toLowerCase()))

  const advMap = new Map<string, number>()
  if (lang === 'en') for (const w of lower) if (/^[a-z]{4,}ly$/.test(w) && !NOT_ADVERB.has(w)) advMap.set(w, (advMap.get(w) ?? 0) + 1)
  const adverbs = [...advMap].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count)

  const fillers = FILLER[lang]
    .map((p) => ({ phrase: p, count: (text.match(phraseRe(p)) ?? []).length }))
    .filter((f) => f.count > 0)
    .sort((a, b) => b.count - a.count)

  const starts = sents.map((s) => (words(s)[0] ?? '').toLowerCase())
  const repeatedStarts: { word: string; run: number }[] = []
  for (let i = 0; i < starts.length; ) {
    let j = i
    while (j + 1 < starts.length && starts[j + 1] === starts[i]) j++
    if (j > i) repeatedStarts.push({ word: starts[i], run: j - i + 1 })
    i = j + 1
  }

  // ponytail: tone is a rough per-100-words marker count with fixed bands, not a classifier.
  const contractions = lang === 'en' ? (norm(text).match(/\b\w+(?:n't|'re|'ve|'ll|'m|'d)\b/gi) ?? []).length : 0
  const informalList = lang === 'en' ? INFORMAL_EN : INFORMAL_ID
  const informal = lower.filter((w) => informalList.includes(w)).length
  const exclamations = (text.match(/!/g) ?? []).length
  const secondPerson = lower.filter((w) => SECOND[lang].test(w)).length
  const toneScore = n ? (100 * (contractions + informal + exclamations + 0.5 * secondPerson)) / n : 0
  const label = toneScore < 3 ? 'formal' : toneScore < 8 ? 'neutral' : 'casual'

  return {
    lang, words: n, sentences: sents.length, syllables, chars: text.length, asl, asw, score,
    grade: lang === 'en' && n ? gradeEn(asl, asw) : null,
    fog: lang === 'en' && n ? 0.4 * (asl + (100 * complexWords) / n) : null,
    complexWords, band: bandFor(score),
    longSentences, passive, adverbs, fillers, repeatedStarts,
    tone: { label, score: toneScore, contractions, informal, exclamations, secondPerson },
    readMinutes: n / READ_WPM, speakMinutes: n / SPEAK_WPM,
  }
}
