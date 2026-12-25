// Timesheet and expense maths. Pure. Times are HH:MM strings, money is whole rupiah.
import { toCsv } from './csv.ts'

export interface TimeEntry { id: string; date: string; project: string; start: string; end: string; breakMin: number }
export const EXPENSE_CATS = ['transport', 'meals', 'lodging', 'supplies', 'other'] as const
export type ExpenseCat = (typeof EXPENSE_CATS)[number]
export interface Expense { id: string; date: string; description: string; amount: number | null; category: ExpenseCat }

const HM = /^(\d{1,2}):([0-5]\d)$/

export function toMinutes(hhmm: string): number | null {
  const m = HM.exec(hhmm.trim())
  if (!m) return null
  const h = Number(m[1])
  return h > 23 ? null : h * 60 + Number(m[2])
}

export function fmtHM(min: number): string {
  const sign = min < 0 ? '-' : ''
  const a = Math.abs(Math.round(min))
  return `${sign}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`
}

/** Worked minutes = (end - start, +24 h if it passes midnight) - break. null when a time is invalid or the break is longer than the span. */
export function workMinutes(start: string, end: string, breakMin: number): number | null {
  const s = toMinutes(start)
  const e = toMinutes(end)
  if (s === null || e === null || !Number.isFinite(breakMin) || breakMin < 0) return null
  const span = e >= s ? e - s : e + 1440 - s
  const worked = span - breakMin
  return worked < 0 ? null : worked
}

/** Input rule: minutes beyond the daily limit count as overtime. */
export function overtimeMinutes(worked: number, limitMin: number): number {
  return Math.max(0, worked - limitMin)
}

export function summarize(entries: TimeEntry[], limitH: number) {
  const limitMin = limitH * 60
  const rows = entries.map((e) => {
    const worked = workMinutes(e.start, e.end, e.breakMin)
    return { entry: e, worked, overtime: worked === null ? 0 : overtimeMinutes(worked, limitMin), error: worked === null ? 'Check start, end and break' : '' }
  })
  const valid = rows.filter((r) => r.worked !== null)
  return {
    rows,
    totalWorked: valid.reduce((a, r) => a + (r.worked ?? 0), 0),
    totalOvertime: valid.reduce((a, r) => a + r.overtime, 0),
    invalid: rows.filter((r) => r.worked === null).length,
  }
}

/** "1.250.000", "Rp 1.250.000", "1250000" -> 1250000. Dots are thousands separators; a comma is treated as decimal and rounded. */
export function parseRupiah(s: string): number | null {
  const t = s.replace(/rp/i, '').replace(/\s/g, '').replace(/\./g, '').replace(',', '.')
  if (t === '') return null
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null
  return Math.round(Number(t))
}

export function formatRupiah(n: number): string {
  const sign = n < 0 ? '-' : ''
  return `${sign}Rp ${Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
}

export function expenseTotals(lines: Expense[]) {
  const byCat = Object.fromEntries(EXPENSE_CATS.map((c) => [c, 0])) as Record<ExpenseCat, number>
  let total = 0
  for (const l of lines) {
    if (l.amount === null) continue
    total += l.amount
    byCat[l.category] += l.amount
  }
  return { total, byCat, missing: lines.filter((l) => l.amount === null).length }
}

export function timesheetCsv(entries: TimeEntry[], expenses: Expense[], limitH: number): string {
  const limitMin = limitH * 60
  const rows: unknown[][] = [['section', 'date', 'project_or_description', 'start', 'end', 'break_min', 'worked_h_mm', 'overtime_h_mm', 'category', 'amount_idr']]
  for (const e of entries) {
    const w = workMinutes(e.start, e.end, e.breakMin)
    rows.push(['time', e.date, e.project, e.start, e.end, e.breakMin, w === null ? '' : fmtHM(w), w === null ? '' : fmtHM(overtimeMinutes(w, limitMin)), '', ''])
  }
  for (const x of expenses) rows.push(['expense', x.date, x.description, '', '', '', '', '', x.category, x.amount ?? ''])
  return toCsv(rows)
}
