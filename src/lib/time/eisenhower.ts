// Eisenhower matrix logic. Pure, no DOM.
import { parseIso } from './jdn.ts'
import { csvCell } from './local.ts'

export type Quadrant = 'do' | 'schedule' | 'delegate' | 'eliminate'
export const QUADRANTS: Quadrant[] = ['do', 'schedule', 'delegate', 'eliminate']
export interface Task { id: string; title: string; due: string; q: Quadrant; done: boolean }

export const isImportant = (q: Quadrant) => q === 'do' || q === 'schedule'
export const quadrantOf = (important: boolean, urgent: boolean): Quadrant =>
  important ? (urgent ? 'do' : 'schedule') : urgent ? 'delegate' : 'eliminate'

/** Whole days from today to due (negative = overdue); null when due is empty or invalid. */
export function daysUntil(due: string, today: string): number | null {
  const a = parseIso(due)
  const b = parseIso(today)
  return a === null || b === null ? null : a - b
}

/** Urgent when due within `withinDays` days (overdue counts as urgent). No due date = not urgent. */
export function isUrgentByDue(due: string, today: string, withinDays: number): boolean {
  const d = daysUntil(due, today)
  return d !== null && d <= withinDays
}

/** Quadrant the due date suggests, keeping the task's current importance. */
export function suggestQuadrant(t: Task, today: string, withinDays: number): Quadrant {
  return quadrantOf(isImportant(t.q), isUrgentByDue(t.due, today, withinDays))
}

export const moveTask = (tasks: Task[], id: string, q: Quadrant): Task[] => tasks.map((t) => (t.id === id ? { ...t, q } : t))

export function counts(tasks: Task[]): Record<Quadrant, { open: number; done: number }> {
  const out = { do: { open: 0, done: 0 }, schedule: { open: 0, done: 0 }, delegate: { open: 0, done: 0 }, eliminate: { open: 0, done: 0 } }
  for (const t of tasks) out[t.q][t.done ? 'done' : 'open']++
  return out
}

const NAMES: Record<Quadrant, string> = { do: 'Do (important, urgent)', schedule: 'Schedule (important, not urgent)', delegate: 'Delegate (not important, urgent)', eliminate: 'Eliminate (not important, not urgent)' }

export function toMarkdown(tasks: Task[]): string {
  return QUADRANTS.map((q) => {
    const rows = tasks.filter((t) => t.q === q).map((t) => `- [${t.done ? 'x' : ' '}] ${t.title}${t.due ? ` (due ${t.due})` : ''}`)
    return `## ${NAMES[q]}\n${rows.length ? rows.join('\n') : '_empty_'}`
  }).join('\n\n') + '\n'
}

export function toCsv(tasks: Task[]): string {
  return ['quadrant,title,due,done', ...tasks.map((t) => [t.q, t.title, t.due, t.done ? 'yes' : 'no'].map(csvCell).join(','))].join('\r\n') + '\r\n'
}

/** Defensive parse of saved tasks. */
export function sanitizeTasks(raw: unknown): Task[] {
  if (!Array.isArray(raw)) return []
  const out: Task[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    if (typeof o.id !== 'string' || typeof o.title !== 'string') continue
    out.push({ id: o.id, title: o.title, due: typeof o.due === 'string' ? o.due : '', q: QUADRANTS.includes(o.q as Quadrant) ? (o.q as Quadrant) : 'schedule', done: o.done === true })
  }
  return out
}
