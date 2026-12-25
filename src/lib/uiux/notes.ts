// Usability session notes: pausable timer, timestamps, tag filter, participant code check, Markdown and CSV export. Pure: no React, no DOM.
// ponytail: timer is in memory only, a page reload loses the session. Add IndexedDB autosave when sessions run longer than a sitting.
import Papa from 'papaparse'

export const TAGS = ['struggle', 'quote', 'success', 'error', 'idea'] as const
export type Tag = (typeof TAGS)[number]
/** at = milliseconds from session start when the note was taken. */
export interface Note { id: string; at: number; tag: Tag; text: string }
/** banked = ms already counted before the last pause. startedAt = performance.now() when running, else null. */
export interface Timer { startedAt: number | null; banked: number }

export const IDLE: Timer = { startedAt: null, banked: 0 }

export function elapsed(t: Timer, now: number): number {
  return t.banked + (t.startedAt === null ? 0 : Math.max(0, now - t.startedAt))
}

export function startTimer(t: Timer, now: number): Timer {
  return t.startedAt === null ? { startedAt: now, banked: t.banked } : t
}

export function pauseTimer(t: Timer, now: number): Timer {
  return t.startedAt === null ? t : { startedAt: null, banked: elapsed(t, now) }
}

/** mm:ss, or h:mm:ss from one hour. Floors to whole seconds. */
export function stamp(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

/** Notes in time order, optionally one tag and a text search (case-insensitive). */
export function filterNotes(notes: Note[], tag: Tag | 'all' = 'all', query = ''): Note[] {
  const q = query.trim().toLowerCase()
  return [...notes]
    .sort((a, b) => a.at - b.at)
    .filter((n) => (tag === 'all' || n.tag === tag) && (!q || n.text.toLowerCase().includes(q)))
}

export function quoteBank(notes: Note[]): Note[] {
  return filterNotes(notes, 'quote')
}

/** Participant code only: letters, digits, dash, underscore, up to 20 characters. Blocks names with spaces. */
export function isParticipantCode(s: string): boolean {
  return /^[A-Za-z0-9_-]{1,20}$/.test(s.trim())
}

export function notesCsv(participant: string, notes: Note[]): string {
  const rows = filterNotes(notes).map((n) => [participant, stamp(n.at), n.tag, n.text])
  return Papa.unparse({ fields: ['participant', 'time', 'tag', 'note'], data: rows }, { newline: '\r\n' })
}

export function notesMarkdown(participant: string, notes: Note[]): string {
  const lines = filterNotes(notes).map((n) =>
    n.tag === 'quote' ? `- [${stamp(n.at)}] **${n.tag}:** "${n.text}"` : `- [${stamp(n.at)}] **${n.tag}:** ${n.text}`,
  )
  return [`# Usability session ${participant}`, '', ...lines, ''].join('\n')
}
