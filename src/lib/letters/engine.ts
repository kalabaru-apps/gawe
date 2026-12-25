/**
 * Letter engine: templates are data, rendering and validation are pure functions.
 * Used by Letter Studio (public, office, school, legal, English letters).
 * Drafts only: the legal wording must be reviewed before a template is marked reviewed.
 */
import type { DataSource } from '@/lib/data'
import { rupiahWords } from './terbilang.ts'

export type FieldType = 'text' | 'longtext' | 'date' | 'money' | 'number' | 'choice'

export interface LetterField {
  key: string
  label: string
  labelId: string
  type: FieldType
  required?: boolean
  hint?: string
  hintId?: string
  placeholder?: string
  options?: { value: string; label: string; labelId: string }[]
}

export interface LetterTemplate {
  /** URL slug and catalog id, e.g. "surat-kuasa-khusus" */
  id: string
  title: string
  titleId: string
  /** public | office | school | legal | english */
  audience: 'public' | 'office' | 'school' | 'legal' | 'english'
  lang: 'id' | 'en'
  summary: string
  summaryId: string
  /** Template-specific fields. Common header fields are added by the engine. */
  fields: LetterField[]
  /**
   * Body paragraphs. "{{key}}" is replaced by the value. A paragraph starting with "?key " is
   * left out when that field is empty, so optional clauses stay clean.
   */
  body: string[]
  /** Clauses shown as a numbered list (each line of the list is one item, same placeholder rules) */
  list?: string[]
  sources: DataSource[]
  status: 'draft' | 'reviewed'
}

/** Header fields every letter has, in this order, before template fields. */
export const COMMON_FIELDS: LetterField[] = [
  { key: 'kota', label: 'Place', labelId: 'Tempat', type: 'text', required: true, placeholder: 'Jakarta' },
  { key: 'tanggal', label: 'Date', labelId: 'Tanggal', type: 'date', required: true },
  { key: 'nomor', label: 'Letter number (optional)', labelId: 'Nomor surat (opsional)', type: 'text' },
  { key: 'perihal', label: 'Subject', labelId: 'Perihal', type: 'text', required: true },
  { key: 'kepada', label: 'Recipient (name, address)', labelId: 'Kepada (nama, alamat)', type: 'longtext', required: true },
  { key: 'nama_pengirim', label: 'Your full name', labelId: 'Nama lengkap Anda', type: 'text', required: true },
  { key: 'jabatan_pengirim', label: 'Your position (optional)', labelId: 'Jabatan (opsional)', type: 'text' },
]

const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "2026-12-25" -> "25 Desember 2026" (or English). Returns '' for invalid input. */
export function formatDate(iso: string, lang: 'id' | 'en' = 'id'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return ''
  const month = Number(m[2]) - 1
  if (month < 0 || month > 11) return ''
  const names = lang === 'en' ? MONTHS_EN : MONTHS_ID
  return lang === 'en' ? `${names[month]} ${Number(m[3])}, ${m[1]}` : `${Number(m[3])} ${names[month]} ${m[1]}`
}

/** 1500000 -> "1.500.000" (Indonesian grouping). */
export function groupDigits(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** Money value rendered as "Rp 1.500.000 (satu juta lima ratus ribu rupiah)". */
export function formatMoney(raw: string): string {
  if (!/\d/.test(raw)) return ''
  const n = Number(String(raw).replace(/[^\d.-]/g, ''))
  if (!Number.isFinite(n) || n < 0) return ''
  return `Rp ${groupDigits(n)} (${rupiahWords(n)})`
}

function displayValue(field: LetterField, raw: string, lang: 'id' | 'en'): string {
  const v = (raw ?? '').trim()
  if (!v) return ''
  switch (field.type) {
    case 'date': return formatDate(v, lang)
    case 'money': return formatMoney(v)
    case 'choice': {
      const opt = field.options?.find((o) => o.value === v)
      return opt ? (lang === 'en' ? opt.label : opt.labelId) : v
    }
    default: return v
  }
}

/** Values keyed by field key, with display text ready for the body. */
export function displayValues(tpl: LetterTemplate, values: Record<string, string>): Record<string, string> {
  const all = [...COMMON_FIELDS, ...tpl.fields]
  const out: Record<string, string> = {}
  for (const f of all) out[f.key] = displayValue(f, values[f.key] ?? '', tpl.lang === 'en' ? 'en' : 'id')
  return out
}

/** Problems that stop an export. Empty array means ready. */
export function validate(tpl: LetterTemplate, values: Record<string, string>): string[] {
  const errors: string[] = []
  for (const f of [...COMMON_FIELDS, ...tpl.fields]) {
    const v = (values[f.key] ?? '').trim()
    if (f.required && !v) errors.push(`${f.labelId}: wajib diisi`)
    if (!v) continue
    if (f.type === 'date' && !formatDate(v)) errors.push(`${f.labelId}: format tanggal harus yyyy-mm-dd`)
    if (f.type === 'money' && (!Number.isFinite(Number(v.replace(/[^\d.-]/g, ''))) || Number(v.replace(/[^\d.-]/g, '')) < 0)) {
      errors.push(`${f.labelId}: masukkan angka tanpa titik atau koma`)
    }
  }
  return errors
}

/** Replace placeholders and drop optional lines whose field is empty. */
export function fillLine(line: string, disp: Record<string, string>): string | null {
  let text = line
  const opt = /^\?(\w+)\s+/.exec(text)
  if (opt) {
    if (!disp[opt[1]]) return null
    text = text.slice(opt[0].length)
  }
  return text.replace(/\{\{(\w+)\}\}/g, (_, k) => disp[k] ?? '')
}

export interface RenderedLetter {
  place: string
  date: string
  number: string
  subject: string
  recipientLines: string[]
  paragraphs: string[]
  list: string[]
  closing: string
  signerName: string
  signerTitle: string
}

/** Lay out a letter: header, body paragraphs, optional list, signature block. */
export function render(tpl: LetterTemplate, values: Record<string, string>): RenderedLetter {
  const lang = tpl.lang === 'en' ? 'en' : 'id'
  const disp = displayValues(tpl, values)
  const paragraphs = tpl.body.map((l) => fillLine(l, disp)).filter((x): x is string => x !== null && x.trim() !== '')
  const list = (tpl.list ?? []).map((l) => fillLine(l, disp)).filter((x): x is string => x !== null && x.trim() !== '')
  return {
    place: disp.kota,
    date: disp.tanggal,
    number: disp.nomor ? (lang === 'en' ? `No. ${disp.nomor}` : `Nomor: ${disp.nomor}`) : '',
    subject: disp.perihal,
    recipientLines: (disp.kepada ?? '').split(/\r?\n/).filter(Boolean),
    paragraphs,
    list,
    closing: lang === 'en' ? 'Sincerely,' : 'Hormat saya,',
    signerName: disp.nama_pengirim,
    signerTitle: disp.jabatan_pengirim,
  }
}

/** Plain-text version, for copy and .txt download. */
export function toPlainText(l: RenderedLetter): string {
  const lines: string[] = []
  if (l.place || l.date) lines.push(`${[l.place, l.date].filter(Boolean).join(', ')}`, '')
  if (l.number) lines.push(l.number)
  if (l.subject) lines.push(`Perihal: ${l.subject}`, '')
  lines.push(...l.recipientLines, '')
  for (const p of l.paragraphs) lines.push(p, '')
  l.list.forEach((item, i) => lines.push(`${i + 1}. ${item}`))
  if (l.list.length) lines.push('')
  lines.push(l.closing, '', '', l.signerName, l.signerTitle)
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

/** Escape text for HTML output. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
}
