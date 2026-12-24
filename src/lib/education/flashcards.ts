export interface Card {
  id: string
  front: string
  back: string
  tag: string
  ef: number
  reps: number
  /** days */
  interval: number
  /** day number (see dayNumber) when next due */
  due: number
  lapses: number
  /** false until first reviewed */
  seen: boolean
  created: number
}

export interface Deck {
  id: string
  name: string
  cards: Card[]
  /** day number and count of new cards introduced that day */
  newDay: number
  newCount: number
  /** day numbers on which this deck was studied */
  studied: number[]
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(arr: T[], rnd: () => number): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Local calendar day as an integer. */
export function dayNumber(d: Date = new Date()): number {
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000)
}

export function newCard(front: string, back: string, tag = '', id?: string): Card {
  return {
    id: id ?? Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
    front, back, tag, ef: 2.5, reps: 0, interval: 0, due: 0, lapses: 0, seen: false, created: Date.now(),
  }
}

export type Grade = 'again' | 'hard' | 'good' | 'easy'
const Q: Record<Grade, number> = { again: 0, hard: 3, good: 4, easy: 5 }

/** SM-2. The interval uses the EF the card had before this review (as in common implementations). */
export function sm2(card: Card, grade: Grade, today: number): Card {
  const q = Q[grade]
  let { reps, interval, lapses } = card
  if (q < 3) {
    reps = 0
    interval = 1
    lapses++
  } else {
    interval = reps === 0 ? 1 : reps === 1 ? 6 : Math.round(interval * card.ef)
    reps++
  }
  const ef = Math.max(1.3, card.ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
  return { ...card, ef, reps, interval, lapses, due: today + interval, seen: true }
}

/** Preview the next interval in days for each grade. */
export function previewIntervals(card: Card): Record<Grade, number> {
  return { again: sm2(card, 'again', 0).interval, hard: sm2(card, 'hard', 0).interval, good: sm2(card, 'good', 0).interval, easy: sm2(card, 'easy', 0).interval }
}

export interface DueInfo { reviews: Card[]; news: Card[]; newLeft: number }

export function dueCards(deck: Deck, today: number, newPerDay: number): DueInfo {
  const introduced = deck.newDay === today ? deck.newCount : 0
  const newLeft = Math.max(0, newPerDay - introduced)
  const reviews = deck.cards.filter((c) => c.seen && c.due <= today).sort((a, b) => a.due - b.due)
  const news = deck.cards.filter((c) => !c.seen).slice(0, newLeft)
  return { reviews, news, newLeft }
}

// ---- delimited text ----
export function detectDelimiter(text: string): string {
  const m = /^#separator:(tab|comma|semicolon|pipe)/im.exec(text)
  if (m) return { tab: '\t', comma: ',', semicolon: ';', pipe: '|' }[m[1].toLowerCase()] as string
  const first = text.split(/\r?\n/).find((l) => l.trim() && !l.startsWith('#')) ?? ''
  if (first.includes('\t')) return '\t'
  const counts = [',', ';', '|'].map((d) => [d, first.split(d).length - 1] as const).sort((a, b) => b[1] - a[1])
  return counts[0][1] > 0 ? counts[0][0] : ','
}

/** RFC 4180 style parser: quotes, doubled quotes, newlines inside quotes. */
export function parseDelimited(text: string, delim: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c
    } else if (c === '"' && cell === '') q = true
    else if (c === delim) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      rows.push(row); row = []
    } else cell += c
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows
}

/** Cards from CSV/TSV/Anki text: columns front, back, optional tag. Skips comment lines (#...) and a front/back header row. */
export function importCards(text: string): { front: string; back: string; tag: string }[] {
  const delim = detectDelimiter(text)
  const body = text.split(/\r?\n/).filter((l) => !l.startsWith('#')).join('\n')
  let rows = parseDelimited(body, delim).filter((r) => r.some((c) => c.trim() !== ''))
  if (rows.length && /^(front|question|term)$/i.test(rows[0][0].trim()) && /^(back|answer|definition)$/i.test((rows[0][1] ?? '').trim())) rows = rows.slice(1)
  return rows.filter((r) => r.length >= 2 && r[0].trim() && r[1].trim()).map((r) => ({ front: r[0].trim(), back: r[1].trim(), tag: (r[2] ?? '').trim() }))
}

const csvCell = (s: string) => (/[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s)
export function exportCsv(cards: Pick<Card, 'front' | 'back' | 'tag'>[]): string {
  return ['front,back,tag', ...cards.map((c) => [c.front, c.back, c.tag].map(csvCell).join(','))].join('\n') + '\n'
}

// ---- JSON backup ----
export function exportJson(decks: Deck[]): string {
  return JSON.stringify({ app: 'gawe-flashcards', version: 1, decks }, null, 1)
}

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const str = (v: unknown) => (typeof v === 'string' ? v : '')

export function importJson(text: string): Deck[] | null {
  try {
    const o = JSON.parse(text)
    const arr = Array.isArray(o?.decks) ? o.decks : null
    if (!arr) return null
    return arr.map((d: Record<string, unknown>) => ({
      id: str(d.id) || Math.random().toString(36).slice(2, 10),
      name: str(d.name) || 'Imported deck',
      newDay: num(d.newDay, 0), newCount: num(d.newCount, 0),
      studied: Array.isArray(d.studied) ? (d.studied as unknown[]).filter((x): x is number => typeof x === 'number') : [],
      cards: (Array.isArray(d.cards) ? d.cards : []).filter((c: Record<string, unknown>) => str(c.front) && str(c.back)).map((c: Record<string, unknown>) => ({
        id: str(c.id) || Math.random().toString(36).slice(2, 10),
        front: str(c.front), back: str(c.back), tag: str(c.tag),
        ef: Math.max(1.3, num(c.ef, 2.5)), reps: num(c.reps, 0), interval: num(c.interval, 0), due: num(c.due, 0),
        lapses: num(c.lapses, 0), seen: c.seen === true, created: num(c.created, Date.now()),
      })),
    }))
  } catch { return null }
}

// ---- answer matching ----
export function normalizeAnswer(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))
      diag = tmp
    }
  }
  return prev[b.length]
}

/** exact: same after ignoring case, accents, punctuation. close: small typo. Several accepted answers can be separated by ; or /. */
export function matchAnswer(given: string, expected: string): 'exact' | 'close' | 'wrong' {
  const g = normalizeAnswer(given)
  if (!g) return 'wrong'
  const options = [expected, ...expected.split(/\s*[;/]\s*/)].map(normalizeAnswer).filter(Boolean)
  if (options.some((o) => o === g)) return 'exact'
  for (const o of options) {
    const allowed = o.length >= 10 ? 2 : o.length >= 5 ? 1 : 0
    if (allowed && levenshtein(g, o) <= allowed) return 'close'
  }
  return 'wrong'
}

/** Up to 3 distractors from other cards plus the correct answer, shuffled. */
export function multipleChoice(cards: Card[], target: Card, rnd: () => number, reverse = false): string[] {
  const pick = (c: Card) => (reverse ? c.front : c.back)
  const correct = pick(target)
  const others = [...new Set(cards.filter((c) => c.id !== target.id).map(pick).filter((x) => x !== correct))]
  return shuffle([correct, ...shuffle(others, rnd).slice(0, 3)], rnd)
}

export function bucketCounts(cards: Card[]): { label: string; count: number }[] {
  const b = { 'New': 0, 'Learning (under 7 days)': 0, 'Young (7 to 20 days)': 0, 'Mature (21+ days)': 0 }
  for (const c of cards) {
    if (!c.seen) b.New++
    else if (c.interval < 7) b['Learning (under 7 days)']++
    else if (c.interval < 21) b['Young (7 to 20 days)']++
    else b['Mature (21+ days)']++
  }
  return Object.entries(b).map(([label, count]) => ({ label, count }))
}

/** Consecutive study days ending today (or yesterday, so the streak survives until tonight). */
export function streak(studied: number[], today: number): number {
  const set = new Set(studied)
  let d = set.has(today) ? today : today - 1
  let n = 0
  while (set.has(d)) { n++; d-- }
  return n
}

export type Seg = { text: string; bold: boolean; italic: boolean }
/** **bold** and *italic* only. Everything else stays literal text. */
export function parseInline(s: string): Seg[] {
  const out: Seg[] = []
  let bold = false, italic = false, buf = ''
  const flush = () => { if (buf) out.push({ text: buf, bold, italic }); buf = '' }
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '*' && s[i + 1] === '*') { flush(); bold = !bold; i++ }
    else if (s[i] === '*') { flush(); italic = !italic }
    else buf += s[i]
  }
  flush()
  return out
}

export const SAMPLE_DECKS: Record<string, { name: string; cards: [string, string][] }> = {
  chemistry: {
    name: 'Chemistry: elements',
    cards: [
      ['H', 'Hydrogen'], ['He', 'Helium'], ['Li', 'Lithium'], ['C', 'Carbon'], ['N', 'Nitrogen'], ['O', 'Oxygen'],
      ['Na', 'Sodium (from Latin natrium)'], ['K', 'Potassium (from Latin kalium)'], ['Fe', 'Iron (from Latin ferrum)'],
      ['Cu', 'Copper (from Latin cuprum)'], ['Ag', 'Silver (from Latin argentum)'], ['Au', 'Gold (from Latin aurum)'],
      ['Hg', 'Mercury (from Latin hydrargyrum)'], ['Pb', 'Lead (from Latin plumbum)'], ['Sn', 'Tin (from Latin stannum)'],
      ['Ne', 'Neon'], ['Cl', 'Chlorine'], ['Ca', 'Calcium'], ['Mg', 'Magnesium'], ['Zn', 'Zinc'],
    ],
  },
  spanish: {
    name: 'Spanish basics',
    cards: [
      ['hello', 'hola'], ['goodbye', 'adios'], ['please', 'por favor'], ['thank you', 'gracias'], ['yes', 'si'], ['no', 'no'],
      ['water', 'agua'], ['bread', 'pan'], ['house', 'casa'], ['cat', 'gato'], ['dog', 'perro'], ['one', 'uno'],
      ['two', 'dos'], ['three', 'tres'], ['red', 'rojo'], ['blue', 'azul'], ['green', 'verde'], ['good morning', 'buenos dias'],
      ['good night', 'buenas noches'], ['how are you?', 'como estas?'],
    ],
  },
  capitals: {
    name: 'Capital cities',
    cards: [
      ['France', 'Paris'], ['Japan', 'Tokyo'], ['Italy', 'Rome'], ['Germany', 'Berlin'], ['Spain', 'Madrid'], ['Egypt', 'Cairo'],
      ['Canada', 'Ottawa'], ['Australia', 'Canberra'], ['Brazil', 'Brasilia'], ['India', 'New Delhi'], ['Indonesia', 'Jakarta'],
      ['Kenya', 'Nairobi'], ['Argentina', 'Buenos Aires'], ['Thailand', 'Bangkok'], ['Turkey', 'Ankara'], ['Portugal', 'Lisbon'],
      ['Greece', 'Athens'], ['Norway', 'Oslo'], ['Peru', 'Lima'], ['South Korea', 'Seoul'],
    ],
  },
}
