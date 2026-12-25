// Survey model: question types, response coercion, CSV column mapping, summaries (counts, means, SUS, NPS), CSV export. Pure: no React, no DOM.
// ponytail: SUS and NPS are found by question flags and type, not by wording. Add a question-bank matcher when people paste standard item text.
import Papa from 'papaparse'

export type QType = 'single' | 'multi' | 'likert' | 'rating' | 'nps' | 'text'
export interface Question { id: string; title: string; type: QType; options?: string[]; sus?: boolean }
export type Response = Record<string, string>
export type Value = number | string | string[] | null
export type Coerced = { ok: true; value: Value } | { ok: false; reason: string }

export const SCALE: Partial<Record<QType, [number, number]>> = { likert: [1, 5], rating: [1, 5], nps: [0, 10] }

/** Blank is a skip. Anything that does not fit the question is invalid and counted, never silently dropped. */
export function coerce(q: Question, raw: string | undefined): Coerced {
  const s = (raw ?? '').trim()
  if (s === '') return { ok: true, value: null }
  if (q.type === 'text') return { ok: true, value: s }
  if (q.type === 'single') {
    const o = matchOption(q, s)
    return o ? { ok: true, value: o } : { ok: false, reason: 'not one of the options' }
  }
  if (q.type === 'multi') {
    const parts = s.split(/\s*[;|]\s*/).filter(Boolean)
    const picked = parts.map((p) => matchOption(q, p))
    if (picked.length === 0 || picked.some((p) => p === null)) return { ok: false, reason: 'not all options match' }
    return { ok: true, value: picked as string[] }
  }
  const [lo, hi] = SCALE[q.type] ?? [0, 0]
  const n = Number(s)
  if (!/^-?\d+$/.test(s) || n < lo || n > hi) return { ok: false, reason: `expected a whole number ${lo} to ${hi}` }
  return { ok: true, value: n }
}

function matchOption(q: Question, s: string): string | null {
  const want = s.trim().toLowerCase()
  return (q.options ?? []).find((o) => o.trim().toLowerCase() === want) ?? null
}

/** Question id to CSV column index. Matches the header to the question title; -1 means not mapped. */
export type Mapping = Record<string, number>

export function autoMap(headers: string[], questions: Question[]): Mapping {
  const map: Mapping = {}
  for (const q of questions) {
    map[q.id] = headers.findIndex((h) => h.trim().toLowerCase() === q.title.trim().toLowerCase())
  }
  return map
}

/** Data rows (header already removed) to responses, using the mapping. */
export function responsesFromGrid(rows: string[][], mapping: Mapping): Response[] {
  return rows.map((cells) => {
    const r: Response = {}
    for (const [qid, col] of Object.entries(mapping)) r[qid] = col >= 0 ? (cells[col] ?? '') : ''
    return r
  })
}

export function parseGrid(text: string): string[][] {
  return (Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { delimiter: ',', skipEmptyLines: true }).data).map((r) => r.map(String))
}

export interface QSummary {
  question: Question
  answered: number
  skipped: number
  invalid: number
  /** Distribution: options for single/multi, scale points for numeric types. Empty for text. */
  counts: { label: string; count: number }[]
  mean: number | null
  texts: string[]
}

export function summarize(questions: Question[], responses: Response[]): QSummary[] {
  return questions.map((q) => {
    const labels = q.type === 'single' || q.type === 'multi' ? (q.options ?? []) : scalePoints(q)
    const counts = labels.map((label) => ({ label, count: 0 }))
    let answered = 0
    let skipped = 0
    let invalid = 0
    let sum = 0
    const texts: string[] = []
    for (const r of responses) {
      const c = coerce(q, r[q.id])
      if (!c.ok) { invalid++; continue }
      if (c.value === null) { skipped++; continue }
      answered++
      if (q.type === 'text') { texts.push(c.value as string); continue }
      if (Array.isArray(c.value)) {
        for (const v of c.value) counts[labels.indexOf(v)].count++
      } else if (typeof c.value === 'number') {
        sum += c.value
        counts[labels.indexOf(String(c.value))].count++
      } else {
        counts[labels.indexOf(c.value)].count++
      }
    }
    const numeric = q.type === 'likert' || q.type === 'rating' || q.type === 'nps'
    return { question: q, answered, skipped, invalid, counts, mean: numeric && answered ? sum / answered : null, texts }
  })
}

function scalePoints(q: Question): string[] {
  const [lo, hi] = SCALE[q.type] ?? [0, 0]
  return Array.from({ length: hi - lo + 1 }, (_, i) => String(lo + i))
}

/** Standard SUS: odd items score answer-1, even items score 5-answer, total x 2.5. Needs ten whole answers 1 to 5. */
export function susScore(answers: number[]): number | null {
  if (answers.length !== 10 || answers.some((a) => !Number.isInteger(a) || a < 1 || a > 5)) return null
  const total = answers.reduce((acc, a, i) => acc + (i % 2 === 0 ? a - 1 : 5 - a), 0)
  return total * 2.5
}

/** SUS over the questions flagged sus. Only responses that answered all ten count. */
export function susSummary(questions: Question[], responses: Response[]): { items: number; n: number; mean: number | null } {
  const items = questions.filter((q) => q.sus)
  if (items.length !== 10) return { items: items.length, n: 0, mean: null }
  const scores: number[] = []
  for (const r of responses) {
    const vals = items.map((q) => coerce(q, r[q.id]))
    if (vals.some((v) => !v.ok || v.value === null)) continue
    const s = susScore(vals.map((v) => (v as { value: number }).value))
    if (s !== null) scores.push(s)
  }
  return { items: 10, n: scores.length, mean: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null }
}

/** NPS from 0 to 10 answers: promoters 9-10, passives 7-8, detractors 0-6. Score is % promoters minus % detractors. */
export function npsBreakdown(values: number[]): { n: number; promoters: number; passives: number; detractors: number; nps: number | null } {
  const n = values.length
  const promoters = values.filter((v) => v >= 9).length
  const detractors = values.filter((v) => v <= 6).length
  const passives = n - promoters - detractors
  return { n, promoters, passives, detractors, nps: n ? ((promoters - detractors) / n) * 100 : null }
}

/** Numeric answers for one NPS question, valid responses only. */
export function npsValues(q: Question, responses: Response[]): number[] {
  return responses
    .map((r) => coerce(q, r[q.id]))
    .flatMap((c) => (c.ok && typeof c.value === 'number' ? [c.value] : []))
}

/** Ten standard SUS items (Brooke, 1986), flagged sus so the analyzer scores them. */
export const SUS_ITEMS = [
  'I think that I would like to use this system frequently',
  'I found the system unnecessarily complex',
  'I thought the system was easy to use',
  'I think that I would need the support of a technical person to be able to use this system',
  'I found the various functions in this system were well integrated',
  'I thought there was too much inconsistency in this system',
  'I would imagine that most people would learn to use this system very quickly',
  'I found the system very cumbersome to use',
  'I felt very confident using the system',
  'I needed to learn a lot of things before I could get going with this system',
]

export function susQuestions(startAt = 1): Question[] {
  return SUS_ITEMS.map((title, i) => ({ id: `sus${startAt + i}`, title, type: 'likert' as const, sus: true }))
}

export const SAMPLE_QUESTIONS: Question[] = [
  { id: 'q1', title: 'Which role describes you?', type: 'single', options: ['Designer', 'Developer', 'Researcher', 'Other'] },
  { id: 'q2', title: 'Which tools do you use every week?', type: 'multi', options: ['Figma', 'Sketch', 'Miro', 'Notion'] },
  { id: 'q3', title: 'The layout of this page is easy to follow', type: 'likert' },
  { id: 'q4', title: 'How would you rate the speed?', type: 'rating' },
  { id: 'q5', title: 'How likely are you to recommend this product?', type: 'nps' },
  { id: 'q6', title: 'What would you change first?', type: 'text' },
]

/** CSV of summary numbers: one row per option or scale point, plus SUS and NPS rows. */
export function summaryCsv(summaries: QSummary[], sus: ReturnType<typeof susSummary>, nps: { title: string; b: ReturnType<typeof npsBreakdown> }[]): string {
  const rows: (string | number)[][] = [['question', 'option', 'count', 'percent_of_answered']]
  for (const s of summaries) {
    if (s.question.type === 'text') { rows.push([s.question.title, '(text answers)', s.answered, '']); continue }
    for (const c of s.counts) {
      rows.push([s.question.title, c.label, c.count, s.answered ? ((c.count / s.answered) * 100).toFixed(1) : ''])
    }
    if (s.mean !== null) rows.push([s.question.title, 'mean', s.mean.toFixed(2), ''])
  }
  if (sus.mean !== null) rows.push(['SUS', `mean of ${sus.n} responses`, sus.mean.toFixed(1), ''])
  for (const n of nps) {
    rows.push([n.title, 'NPS', n.b.nps === null ? '' : n.b.nps.toFixed(1), `n=${n.b.n}`])
  }
  return Papa.unparse(rows, { newline: '\r\n' })
}
