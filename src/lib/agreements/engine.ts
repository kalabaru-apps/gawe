/**
 * Agreement engine: numbered clauses with selectable wording, party blocks, schedule tables,
 * automatic renumbering and cross-references. Pure, so scripts/agreements.check.ts can test it.
 * Drafts only: wording must be reviewed by a licensed advocate before use.
 */
import type { DataSource } from '../data.ts'
import { formatDate, formatMoney, groupDigits } from '../letters/engine.ts'

export type Lang = 'id' | 'en'
export interface Bilingual { en: string; id: string }

export interface TableColumn { key: string; label: Bilingual; type: 'text' | 'money' | 'number' }
export interface AgField {
  key: string
  label: Bilingual
  type: 'text' | 'longtext' | 'date' | 'money' | 'number' | 'choice' | 'table'
  required?: boolean
  hint?: Bilingual
  options?: { value: string; label: Bilingual }[]
  /** table only */
  columns?: TableColumn[]
  /** table only: add a total row for money columns */
  total?: boolean
}

export interface ClauseVariant { id: string; label: Bilingual; text: Bilingual }
export interface Clause {
  /** Used by {{ref:id}} cross-references. Unique within the template. */
  id: string
  title: Bilingual
  /** At least one variant. The first is selected by default. Text is an array of paragraphs. */
  variants: ClauseVariant[]
  /** Can be switched off in the UI. Required clauses cannot. */
  optional?: boolean
  note?: Bilingual
}

export interface AgreementTemplate {
  id: string
  title: Bilingual
  summary: Bilingual
  category: 'employment' | 'property' | 'lending' | 'sale' | 'services' | 'confidentiality' | 'lease-contract'
  /** Name of each party, e.g. Pihak Pertama / First Party */
  partyLabels: [Bilingual, Bilingual]
  /** Template-specific fields (party fields and common fields are added by the engine) */
  fields: AgField[]
  /** Opening paragraphs before the clauses. May use placeholders. */
  preamble: Bilingual[]
  clauses: Clause[]
  sources: DataSource[]
  status: 'draft' | 'reviewed'
}

export const COMMON_AGREEMENT_FIELDS: AgField[] = [
  { key: 'kota', label: { en: 'Place of signing', id: 'Tempat penandatanganan' }, type: 'text', required: true },
  { key: 'tanggal', label: { en: 'Date of signing', id: 'Tanggal penandatanganan' }, type: 'date', required: true },
  { key: 'nomor', label: { en: 'Agreement number (optional)', id: 'Nomor perjanjian (opsional)' }, type: 'text' },
]

/** Fields for one party: name, identity number, address, and a representative when it's a company. */
export function partyFields(n: 1 | 2, labels: [Bilingual, Bilingual]): AgField[] {
  const p = labels[n - 1]
  return [
    { key: `nama${n}`, label: { en: `${p.en}: full name`, id: `${p.id}: nama lengkap` }, type: 'text', required: true },
    { key: `id${n}`, label: { en: `${p.en}: ID number (NIK or company registration)`, id: `${p.id}: NIK atau nomor induk usaha` }, type: 'text' },
    { key: `alamat${n}`, label: { en: `${p.en}: address`, id: `${p.id}: alamat` }, type: 'longtext', required: true },
    { key: `wakil${n}`, label: { en: `${p.en}: representative (if a company)`, id: `${p.id}: wakil (jika badan usaha)` }, type: 'text' },
  ]
}

export function fieldList(tpl: AgreementTemplate): AgField[] {
  return [...COMMON_AGREEMENT_FIELDS, ...partyFields(1, tpl.partyLabels), ...partyFields(2, tpl.partyLabels), ...tpl.fields]
}

/** Which variant is chosen per clause, and which optional clauses are on. */
export interface Selection { clauses: Record<string, { on: boolean; variant: string }> }

export function defaultSelection(tpl: AgreementTemplate): Selection {
  const clauses: Selection['clauses'] = {}
  for (const c of tpl.clauses) clauses[c.id] = { on: true, variant: c.variants[0].id }
  return { clauses }
}

export function parseTable(raw: string): Record<string, string>[] {
  try {
    const v = JSON.parse(raw || '[]')
    return Array.isArray(v) ? v : []
  } catch { return [] }
}

function money(raw: string): number {
  return Number(String(raw).replace(/[^\d.-]/g, '')) || 0
}

export type Block =
  | { kind: 'title'; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'table'; title: string; headers: string[]; rows: string[][]; totals?: string[] }

/** Cross-reference numbers: "Pasal N" for each enabled clause, in template order. */
export function clauseNumbers(tpl: AgreementTemplate, sel: Selection): Record<string, number> {
  const out: Record<string, number> = {}
  let n = 0
  for (const c of tpl.clauses) {
    if (sel.clauses[c.id]?.on === false) continue
    n += 1
    out[c.id] = n
  }
  return out
}

/** Values as display text (dates, money with words), plus table data for {{table:key}} lines. */
export function displayAll(tpl: AgreementTemplate, values: Record<string, string>, lang: Lang): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of fieldList(tpl)) {
    const raw = (values[f.key] ?? '').trim()
    if (f.type === 'date') out[f.key] = formatDate(raw, lang)
    else if (f.type === 'money') out[f.key] = raw ? formatMoney(raw) : ''
    else if (f.type === 'choice') out[f.key] = f.options?.find((o) => o.value === raw)?.label[lang] ?? raw
    else out[f.key] = raw
  }
  return out
}

/** Problems that stop an export. Empty array = ready. */
export function validate(tpl: AgreementTemplate, values: Record<string, string>, sel: Selection): string[] {
  const errs: string[] = []
  for (const f of fieldList(tpl)) {
    const raw = (values[f.key] ?? '').trim()
    if (f.required && !raw) errs.push(`${f.label.id}: wajib diisi`)
    if (f.type === 'date' && raw && !formatDate(raw)) errs.push(`${f.label.id}: format tanggal yyyy-mm-dd`)
    if (f.type === 'money' && raw && !/^\d+(\.\d+)?$/.test(raw.replace(/[.,]/g, (m) => (m === '.' ? '.' : '')))) errs.push(`${f.label.id}: masukkan angka saja`)
    if (f.type === 'table') {
      const rows = parseTable(raw)
      if (f.required && rows.length === 0) errs.push(`${f.label.id}: tambahkan minimal satu baris`)
    }
  }
  const nums = clauseNumbers(tpl, sel)
  for (const c of tpl.clauses) {
    const s = sel.clauses[c.id]
    if (!s) { errs.push(`${c.title.id}: pilihan tidak ada`); continue }
    if (!c.variants.some((v) => v.id === s.variant)) errs.push(`${c.title.id}: pilihan redaksi tidak dikenal`)
    if (s.on === false && !c.optional) errs.push(`${c.title.id}: klausul ini wajib`)
    const text = c.variants.find((v) => v.id === s.variant)?.text.id ?? ''
    for (const m of text.matchAll(/\{\{ref:(\w+)\}\}/g)) {
      if (!(m[1] in nums)) errs.push(`${c.title.id}: merujuk ke klausul yang dimatikan atau tidak ada (${m[1]})`)
    }
  }
  return errs
}

/** Fill one line: placeholders, optional "?key " lines, refs. Returns null when dropped. */
function fill(line: string, disp: Record<string, string>, nums: Record<string, number>, lang: Lang): string | null {
  let text = line
  const opt = /^\?(\w+)\s+/.exec(text)
  if (opt) {
    if (!disp[opt[1]]) return null
    text = text.slice(opt[0].length)
  }
  return text
    .replace(/\{\{ref:(\w+)\}\}/g, (_, id) => (id in nums ? (lang === 'en' ? `Clause ${nums[id]}` : `Pasal ${nums[id]}`) : '[klausul dimatikan]'))
    .replace(/\{\{(\w+)\}\}/g, (_, k) => disp[k] ?? '')
}

/** Build the document as blocks. Used by every exporter. */
export function render(tpl: AgreementTemplate, values: Record<string, string>, sel: Selection, lang: Lang = 'id'): Block[] {
  const disp = displayAll(tpl, values, lang)
  const nums = clauseNumbers(tpl, sel)
  const blocks: Block[] = []
  const title = tpl.title[lang]
  blocks.push({ kind: 'title', text: title.toUpperCase() })
  const head = [disp.kota, disp.tanggal].filter(Boolean).join(', ')
  if (head) blocks.push({ kind: 'p', text: head })
  if (values.nomor?.trim()) blocks.push({ kind: 'p', text: `${lang === 'en' ? 'No.' : 'Nomor:'} ${values.nomor.trim()}` })
  for (const line of tpl.preamble) {
    const t = fill(line[lang], disp, nums, lang)
    if (t) blocks.push({ kind: 'p', text: t })
  }
  ;([1, 2] as const).forEach((n) => {
    const label = tpl.partyLabels[n - 1][lang]
    const parts = [disp[`nama${n}`], values[`id${n}`]?.trim() ? `${lang === 'en' ? 'ID' : 'NIK/NIB'} ${values[`id${n}`].trim()}` : '', disp[`alamat${n}`], disp[`wakil${n}`] ? `${lang === 'en' ? 'represented by' : 'diwakili oleh'} ${disp[`wakil${n}`]}` : ''].filter(Boolean)
    blocks.push({ kind: 'p', text: `${label}: ${parts.join(', ')}.` })
  })
  for (const c of tpl.clauses) {
    const s = sel.clauses[c.id]
    if (!s || !s.on) continue
    const variant = c.variants.find((v) => v.id === s.variant) ?? c.variants[0]
    const n = nums[c.id]
    blocks.push({ kind: 'heading', text: lang === 'en' ? `Clause ${n}: ${c.title[lang]}` : `Pasal ${n}\n${c.title[lang]}` })
    for (const line of variant.text[lang] ? [variant.text[lang]] : []) {
      for (const para of line.split('\n')) {
        const tm = /\{\{table:(\w+)\}\}/.exec(para)
        if (tm) {
          const before = fill(para.replace(tm[0], '').trim(), disp, nums, lang)
          if (before) blocks.push({ kind: 'p', text: before })
          const f = tpl.fields.find((x) => x.key === tm[1])
          if (f?.columns) blocks.push(tableBlock(f, values[f.key] ?? '', lang))
          continue
        }
        const t = fill(para, disp, nums, lang)
        if (t) blocks.push({ kind: 'p', text: t })
      }
    }
  }
  return blocks
}

export function tableBlock(f: AgField, raw: string, lang: Lang): Block {
  const cols = f.columns ?? []
  const rows = parseTable(raw).map((r) => cols.map((c) => {
    const v = (r[c.key] ?? '').toString()
    return c.type === 'money' && v ? `Rp ${groupDigits(money(v))}` : v
  }))
  const headers = cols.map((c) => c.label[lang])
  let totals: string[] | undefined
  if (f.total) {
    const sums = cols.map((c) => (c.type === 'money' ? parseTable(raw).reduce((acc, r) => acc + money(r[c.key] ?? ''), 0) : null))
    if (sums.some((s) => s !== null)) totals = cols.map((c, i) => (sums[i] === null ? (i === 0 ? (lang === 'en' ? 'Total' : 'Jumlah') : '') : `Rp ${groupDigits(sums[i] as number)}`))
  }
  return { kind: 'table', title: f.label[lang], headers, rows, totals }
}

/** Plain text (monospace tables), for copy and .txt. */
export function toText(blocks: Block[]): string {
  const out: string[] = []
  for (const b of blocks) {
    if (b.kind === 'title') out.push(b.text, '')
    else if (b.kind === 'heading') out.push(b.text)
    else if (b.kind === 'p') out.push(b.text, '')
    else {
      out.push(b.title)
      const all = [b.headers, ...b.rows, ...(b.totals ? [b.totals] : [])]
      const widths = b.headers.map((_, i) => Math.max(...all.map((r) => (r[i] ?? '').length), 3))
      const line = (r: string[]) => r.map((c, i) => (c ?? '').padEnd(widths[i])).join('  ').trimEnd()
      out.push(line(b.headers), widths.map((w) => '-'.repeat(w)).join('  '), ...b.rows.map(line))
      if (b.totals) out.push(line(b.totals))
      out.push('')
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}
