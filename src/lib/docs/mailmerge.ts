/** CSV mail merge helpers. No React, no DOM. */
import Papa from 'papaparse'

export type Row = Record<string, string>
export interface Table { fields: string[]; rows: Row[]; delimiter: string; error: string }
export interface Placeholder { name: string; fallback: string | null }

const DELIMS = [',', '\t', ';', '|']

/** Pick the delimiter that gives the most columns on the first line, outside quotes. */
export function detectDelimiter(text: string): string {
  const first = text.split(/\r?\n/).find((l) => l.trim() !== '') ?? ''
  let best = ','
  let max = 0
  for (const d of DELIMS) {
    let n = 0
    let q = false
    for (const ch of first) {
      if (ch === '"') q = !q
      else if (ch === d && !q) n++
    }
    if (n > max) { max = n; best = d }
  }
  return best
}

export function parseTable(text: string): Table {
  const clean = text.replace(/^\uFEFF/, '')
  if (clean.trim() === '') return { fields: [], rows: [], delimiter: ',', error: '' }
  const delimiter = detectDelimiter(clean)
  const res = Papa.parse<Row>(clean, { header: true, skipEmptyLines: 'greedy', delimiter, transformHeader: (h) => h.trim() })
  const fields = (res.meta.fields ?? []).filter((f) => f !== '')
  if (fields.length === 0) return { fields: [], rows: [], delimiter, error: 'The first row must be a header with column names.' }
  const rows = res.data.map((r) => {
    const o: Row = {}
    for (const f of fields) o[f] = String(r[f] ?? '').trim()
    return o
  })
  const dup = fields.find((f, i) => fields.indexOf(f) !== i)
  return { fields, rows, delimiter, error: dup ? `Column "${dup}" appears twice; the last one wins. Rename one.` : '' }
}

const PH = /\{\{\s*([^{}|]+?)\s*(?:\|([^{}]*))?\}\}/g

export function extractPlaceholders(template: string): Placeholder[] {
  const seen = new Map<string, Placeholder>()
  for (const m of template.matchAll(PH)) {
    const name = m[1]
    if (!seen.has(name)) seen.set(name, { name, fallback: m[2] === undefined ? null : m[2] })
  }
  return [...seen.values()]
}

export function unknownPlaceholders(template: string, fields: string[]): string[] {
  return extractPlaceholders(template).map((p) => p.name).filter((n) => !fields.includes(n))
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** Merge one row. Empty value uses the fallback; with none, the placeholder is reported as missing and left blank. Unknown columns stay visible as {{Name}}. */
export function mergeRow(template: string, row: Row, html = false): { text: string; missing: string[] } {
  const esc = html ? escapeHtml : (s: string) => s
  const missing: string[] = []
  let out = ''
  let last = 0
  for (const m of template.matchAll(PH)) {
    out += esc(template.slice(last, m.index))
    last = m.index + m[0].length
    const name = m[1]
    const fb = m[2]
    if (!(name in row)) {
      out += fb !== undefined ? esc(fb) : esc(m[0])
      if (fb === undefined && !missing.includes(name)) missing.push(name)
      continue
    }
    const v = row[name]
    if (v !== '') out += esc(v)
    else if (fb !== undefined) out += esc(fb)
    else if (!missing.includes(name)) missing.push(name)
  }
  out += esc(template.slice(last))
  return { text: out, missing }
}

/** Rows (1-based numbers) that have at least one empty or unknown field with no fallback. */
export function missingReport(template: string, rows: Row[]): { row: number; fields: string[] }[] {
  const out: { row: number; fields: string[] }[] = []
  rows.forEach((r, i) => {
    const { missing } = mergeRow(template, r)
    if (missing.length) out.push({ row: i + 1, fields: missing })
  })
  return out
}

/** Address block: chosen columns, non-empty, one per line. */
export function addressBlock(row: Row, cols: string[]): string[] {
  return cols.map((c) => (row[c] ?? '').trim()).filter(Boolean)
}

export const SAMPLE_CSV = 'Name,Company,Street,City,Amount\nAnna Putri,Kopi Senja,Jl. Melati 12,Bandung,1250000\nBudi Santoso,Toko Maju,Jl. Raya 88,Surabaya,\nChen Li,Studio Lima,5 Park Road,Singapore,430000\n'
export const SAMPLE_TEMPLATE = 'Dear {{Name}},\n\nThank you for working with {{Company|your team}}. Your outstanding balance is {{Amount|to be confirmed}}.\n\nKind regards,\nThe Accounts Team'
