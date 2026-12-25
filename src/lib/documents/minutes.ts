/** Meeting minutes -> document blocks (DOCX/PDF/text). Pure, no React. Drafts only: check before circulating. */
import type { Block } from '../agreements/engine.ts'
import { formatDate } from '../letters/engine.ts'

export type DocLang = 'id' | 'en'
export type ActionStatus = 'open' | 'progress' | 'done'
export interface ActionItem { id: string; task: string; owner: string; due: string; status: ActionStatus }
export interface Minutes {
  title: string
  date: string
  place: string
  chair: string
  /** One name per line */
  attendees: string
  /** One item per line */
  agenda: string
  /** One decision per line */
  decisions: string
  actions: ActionItem[]
}

export const STATUS_LABEL: Record<ActionStatus, Record<DocLang, string>> = {
  open: { id: 'Belum', en: 'Open' },
  progress: { id: 'Berjalan', en: 'In progress' },
  done: { id: 'Selesai', en: 'Done' },
}

const L = {
  id: { minutes: 'Notulen Rapat', date: 'Tanggal', place: 'Tempat', chair: 'Pimpinan rapat', attendees: 'Peserta', agenda: 'Agenda', decisions: 'Keputusan', actions: 'Tindak lanjut', no: 'No', task: 'Kegiatan', owner: 'Penanggung jawab', due: 'Tenggat', status: 'Status' },
  en: { minutes: 'Meeting Minutes', date: 'Date', place: 'Place', chair: 'Chaired by', attendees: 'Attendees', agenda: 'Agenda', decisions: 'Decisions', actions: 'Action items', no: 'No', task: 'Task', owner: 'Owner', due: 'Due', status: 'Status' },
} as const

/** Non-empty trimmed lines. */
export function lines(s: string): string[] {
  return s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)
}

const dateText = (v: string, lang: DocLang) => formatDate(v, lang) || v.trim()

export function minutesBlocks(m: Minutes, lang: DocLang): Block[] {
  const t = L[lang]
  const out: Block[] = [{ kind: 'title', text: m.title.trim() || t.minutes }]
  const head = [
    m.date && `${t.date}: ${dateText(m.date, lang)}`,
    m.place.trim() && `${t.place}: ${m.place.trim()}`,
    m.chair.trim() && `${t.chair}: ${m.chair.trim()}`,
  ].filter(Boolean) as string[]
  for (const h of head) out.push({ kind: 'p', text: h })

  const att = lines(m.attendees)
  if (att.length) out.push({ kind: 'heading', text: t.attendees }, { kind: 'p', text: att.map((a, i) => `${i + 1}. ${a}`).join('\n') })
  const ag = lines(m.agenda)
  if (ag.length) out.push({ kind: 'heading', text: t.agenda }, { kind: 'p', text: ag.map((a, i) => `${i + 1}. ${a}`).join('\n') })
  const dec = lines(m.decisions)
  if (dec.length) out.push({ kind: 'heading', text: t.decisions }, { kind: 'p', text: dec.map((a, i) => `${i + 1}. ${a}`).join('\n') })

  const acts = m.actions.filter((a) => a.task.trim())
  if (acts.length) {
    out.push({
      kind: 'table',
      title: t.actions,
      headers: [t.no, t.task, t.owner, t.due, t.status],
      rows: acts.map((a, i) => [String(i + 1), a.task.trim(), a.owner.trim() || '-', a.due ? dateText(a.due, lang) : '-', STATUS_LABEL[a.status][lang]]),
    })
  }
  return out
}

/** Problems to show above the preview. Never blocks output. */
export function minutesWarnings(m: Minutes, lang: DocLang): string[] {
  const w: string[] = []
  if (!m.date) w.push(lang === 'id' ? 'Tanggal rapat kosong.' : 'Meeting date is empty.')
  m.actions.forEach((a, i) => {
    if (a.task.trim() && !a.owner.trim()) w.push(lang === 'id' ? `Tindak lanjut ${i + 1} belum ada penanggung jawab.` : `Action ${i + 1} has no owner.`)
    if (a.task.trim() && !a.due) w.push(lang === 'id' ? `Tindak lanjut ${i + 1} belum ada tenggat.` : `Action ${i + 1} has no due date.`)
  })
  return w
}

/** File name stem: "Rapat Mingguan Tim" -> "rapat-mingguan-tim". */
export function fileSlug(s: string, fallback: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || fallback
}
