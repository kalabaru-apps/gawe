// OKR maths and export. Pure, no DOM.
import { csvCell } from './local.ts'

export type KrType = 'number' | 'percent' | 'yesno'
export interface CheckIn { date: string; value: number; note: string }
export interface KeyResult { id: string; title: string; type: KrType; start: number; target: number; current: number; weight: number; confidence: number; checkins: CheckIn[] }
export interface Objective { id: string; title: string; weight: number; krs: KeyResult[] }

/** Progress 0..1. Works for decreasing metrics (target below start). yes/no: done at current >= 1. */
export function krProgress(kr: Pick<KeyResult, 'type' | 'start' | 'target' | 'current'>): number {
  if (kr.type === 'yesno') return kr.current >= 1 ? 1 : 0
  const start = kr.type === 'percent' && !Number.isFinite(kr.start) ? 0 : kr.start
  const span = kr.target - start
  if (!Number.isFinite(span) || !Number.isFinite(kr.current)) return 0
  if (span === 0) return kr.current === kr.target ? 1 : 0
  return Math.min(1, Math.max(0, (kr.current - start) / span))
}

/** Key-result weight limited to 0.1..10 in tenths; invalid falls back to 1. */
export const clampWeight = (w: number): number => (Number.isFinite(w) ? Math.min(10, Math.max(0.1, Math.round(w * 10) / 10)) : 1)

/** Weighted mean; all weights zero or negative falls back to equal weights. */
export function weightedMean(values: number[], weights: number[]): number {
  if (!values.length) return 0
  const w = weights.map((x) => (x > 0 ? x : 0))
  const sum = w.reduce((a, b) => a + b, 0)
  if (sum === 0) return values.reduce((a, b) => a + b, 0) / values.length
  return values.reduce((a, v, i) => a + v * w[i], 0) / sum
}

export const objectiveProgress = (o: Objective): number => weightedMean(o.krs.map(krProgress), o.krs.map((k) => k.weight))
export const overallProgress = (os: Objective[]): number => weightedMean(os.map(objectiveProgress), os.map((o) => o.weight))

/** Score 0.0 to 1.0 in tenths. */
export const score = (progress: number): number => Math.round(progress * 10) / 10
/** Common guidance bands (0.0-0.3 red, 0.4-0.6 yellow, 0.7-1.0 green); not a rule. */
export function band(s: number): 'red' | 'yellow' | 'green' { return s <= 0.3 ? 'red' : s <= 0.6 ? 'yellow' : 'green' }

const pad = (n: number) => String(n).padStart(2, '0')
export function quarterRange(year: number, q: 1 | 2 | 3 | 4): { start: string; end: string } {
  const m0 = (q - 1) * 3 + 1
  const lastDay = new Date(Date.UTC(year, m0 + 2, 0)).getUTCDate()
  return { start: `${year}-${pad(m0)}-01`, end: `${year}-${pad(m0 + 2)}-${pad(lastDay)}` }
}

export function toMarkdown(os: Objective[], quarter: string): string {
  const lines = [`# OKR ${quarter}`, '']
  for (const o of os) {
    const p = objectiveProgress(o)
    lines.push(`## ${o.title} (${Math.round(p * 100)}%, score ${score(p).toFixed(1)})`)
    for (const k of o.krs) lines.push(`- ${k.title}: ${k.current}${k.type === 'percent' ? '%' : ''} (${k.start} -> ${k.target}), ${Math.round(krProgress(k) * 100)}%, weight ${k.weight}, confidence ${k.confidence}/10`)
    lines.push('')
  }
  return lines.join('\n')
}

export function toCsv(os: Objective[]): string {
  const rows = ['objective,key_result,type,start,target,current,progress_pct,weight,confidence,last_checkin']
  for (const o of os) for (const k of o.krs) {
    const last = k.checkins.length ? k.checkins[k.checkins.length - 1].date : ''
    rows.push([o.title, k.title, k.type, k.start, k.target, k.current, Math.round(krProgress(k) * 100), k.weight, k.confidence, last].map(csvCell).join(','))
  }
  return rows.join('\r\n') + '\r\n'
}

export function sanitizeObjectives(raw: unknown): Objective[] {
  if (!Array.isArray(raw)) return []
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  const out: Objective[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    if (typeof o.id !== 'string' || typeof o.title !== 'string') continue
    const krs: KeyResult[] = []
    for (const kr of Array.isArray(o.krs) ? o.krs : []) {
      const k = kr as Record<string, unknown>
      if (!k || typeof k.id !== 'string' || typeof k.title !== 'string') continue
      const type: KrType = k.type === 'percent' || k.type === 'yesno' ? k.type : 'number'
      const checkins = (Array.isArray(k.checkins) ? k.checkins : []).filter((c): c is CheckIn => !!c && typeof (c as CheckIn).date === 'string').map((c) => ({ date: c.date, value: num(c.value, 0), note: typeof c.note === 'string' ? c.note : '' }))
      krs.push({ id: k.id, title: k.title, type, start: num(k.start, 0), target: num(k.target, type === 'percent' ? 100 : 1), current: num(k.current, 0), weight: num(k.weight, 1), confidence: Math.min(10, Math.max(1, num(k.confidence, 5))), checkins })
    }
    out.push({ id: o.id, title: o.title, weight: num(o.weight, 1), krs })
  }
  return out
}
