// Day time-block maths. Times are minutes after midnight. Pure, no DOM.
import { buildIcs, icsLocal } from './ics.ts'

export interface Block { id: string; title: string; start: number; end: number; color: string; category: string }

export const snap = (min: number, step: number): number => Math.round(min / step) * step
export const overlaps = (a: Block, b: Block): boolean => a.start < b.end && b.start < a.end

/** Pairs of overlapping block ids (each pair once). */
export function findOverlaps(blocks: Block[]): [string, string][] {
  const out: [string, string][] = []
  for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) if (overlaps(blocks[i], blocks[j])) out.push([blocks[i].id, blocks[j].id])
  return out
}

/** Keeps a block inside [dayStart, dayEnd], snapped, at least one step long. */
export function clampBlock(b: Block, dayStart: number, dayEnd: number, step: number): Block {
  let s = snap(b.start, step)
  let e = snap(b.end, step)
  if (e - s < step) e = s + step
  const len = e - s
  if (s < dayStart) { s = dayStart; e = s + len }
  if (e > dayEnd) { e = dayEnd; s = Math.max(dayStart, e - len) }
  if (e - s < step) e = Math.min(dayEnd, s + step)
  return { ...b, start: s, end: e }
}

export const moveBlock = (b: Block, deltaMin: number, dayStart: number, dayEnd: number, step: number): Block =>
  clampBlock({ ...b, start: b.start + deltaMin, end: b.end + deltaMin }, dayStart, dayEnd, step)
export const resizeBlock = (b: Block, deltaMin: number, dayStart: number, dayEnd: number, step: number): Block =>
  clampBlock({ ...b, end: b.end + deltaMin }, dayStart, dayEnd, step)

/** Hours per category, rounded to 2 decimals. Overlapping time is counted once per block (a warning shows separately). */
export function totalsByCategory(blocks: Block[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const b of blocks) out[b.category] = Math.round(((out[b.category] ?? 0) + (b.end - b.start) / 60) * 100) / 100
  return out
}

/** Back-to-back runs longer than maxRunMin: returns the id of the block after which a break is suggested (once per run). */
export function suggestBreaks(blocks: Block[], maxRunMin = 120): string[] {
  const sorted = [...blocks].sort((a, b) => a.start - b.start)
  const out: string[] = []
  let runStart = -1
  let prevEnd = -1
  let prevId = ''
  let flagged = false
  for (const b of sorted) {
    if (b.start > prevEnd) { runStart = b.start; flagged = false }
    if (!flagged && b.end - runStart > maxRunMin) { out.push(b.start > runStart ? prevId : b.id); flagged = true }
    prevEnd = Math.max(prevEnd, b.end)
    prevId = b.id
  }
  return out
}

export const fmtTime = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
export function parseTime(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim())
  if (!m) return null
  const h = Number(m[1]); const mi = Number(m[2])
  return h > 24 || mi > 59 || (h === 24 && mi > 0) ? null : h * 60 + mi
}

export function toIcs(blocks: Block[], dateIso: string, stamp: string): string {
  return buildIcs('Time Blocks', blocks.map((b) => ({ uid: `${dateIso}-${b.id}`, start: icsLocal(dateIso, b.start), end: icsLocal(dateIso, b.end), summary: b.title, description: b.category })), stamp)
}

export interface Template { id: string; name: string; nameId: string; blocks: Omit<Block, 'id'>[] }
const B = (title: string, s: string, e: string, category: string, color: string): Omit<Block, 'id'> => ({ title, start: parseTime(s) as number, end: parseTime(e) as number, category, color })
export const TEMPLATES: Template[] = [
  { id: 'deep', name: 'Deep work day', nameId: 'Hari kerja fokus', blocks: [B('Deep work', '08:00', '10:00', 'focus', '#2563eb'), B('Break', '10:00', '10:30', 'rest', '#64748b'), B('Deep work', '10:30', '12:30', 'focus', '#2563eb'), B('Lunch', '12:30', '13:30', 'rest', '#64748b'), B('Email and admin', '13:30', '14:30', 'admin', '#d97706'), B('Review', '14:30', '16:00', 'focus', '#2563eb')] },
  { id: 'meeting', name: 'Meeting day', nameId: 'Hari rapat', blocks: [B('Prep', '08:30', '09:00', 'admin', '#d97706'), B('Team meeting', '09:00', '10:00', 'meeting', '#7c3aed'), B('Client call', '10:30', '11:30', 'meeting', '#7c3aed'), B('Lunch', '12:00', '13:00', 'rest', '#64748b'), B('Follow-ups', '13:00', '15:00', 'admin', '#d97706')] },
  { id: 'study', name: 'Study day', nameId: 'Hari belajar', blocks: [B('Study block 1', '08:00', '09:30', 'study', '#059669'), B('Break', '09:30', '09:45', 'rest', '#64748b'), B('Study block 2', '09:45', '11:15', 'study', '#059669'), B('Lunch', '12:00', '13:00', 'rest', '#64748b'), B('Practice problems', '13:00', '14:30', 'study', '#059669'), B('Review notes', '15:00', '16:00', 'study', '#059669')] },
]
