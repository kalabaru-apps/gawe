// Table parsing and writing shared by the Data tools. Pure: no React, no DOM.
import Papa from 'papaparse'

export interface Table {
  header: string[]
  rows: string[][]
}

export interface ParseResult {
  table: Table
  /** Plain code for a failure the user should see. Empty when fine. */
  error?: 'quotes' | 'json' | 'json-shape'
}

export function padRow(r: string[], width: number): string[] {
  return r.length >= width ? r.slice(0, width) : [...r, ...Array(width - r.length).fill('')]
}

/** CSV or TSV (delimiter auto-detected). First row is the header. Ragged rows are padded to header width. */
export function parseCsv(text: string): ParseResult {
  // One trailing newline is not a blank row.
  const src = text.replace(/^\uFEFF/, '').replace(/\r?\n$/, '')
  if (src === '') return { table: { header: [], rows: [] } }
  const res = Papa.parse(src, { header: false, skipEmptyLines: false })
  const data = res.data as string[][]
  const quoteErr = res.errors.some((e: { type: string }) => e.type === 'Quotes')
  const header = data[0] ?? []
  const rows = data.slice(1).map((r) => padRow(r, header.length))
  return { table: { header, rows }, error: quoteErr ? 'quotes' : undefined }
}

/** JSON array of objects. Columns are the union of keys in first-seen order. */
export function parseJson(text: string): ParseResult {
  const empty: Table = { header: [], rows: [] }
  if (text.trim() === '') return { table: empty }
  let arr: unknown
  try { arr = JSON.parse(text) } catch { return { table: empty, error: 'json' } }
  if (!Array.isArray(arr) || !arr.every((o) => o !== null && typeof o === 'object' && !Array.isArray(o))) {
    return { table: empty, error: 'json-shape' }
  }
  const header: string[] = []
  for (const o of arr as Record<string, unknown>[]) for (const k of Object.keys(o)) if (!header.includes(k)) header.push(k)
  const rows = (arr as Record<string, unknown>[]).map((o) =>
    header.map((k) => {
      const v = o[k]
      if (v === undefined || v === null) return ''
      return typeof v === 'object' ? JSON.stringify(v) : String(v)
    }),
  )
  return { table: { header, rows } }
}

/** RFC 4180 CSV (quotes only when needed). */
export function toCsv(t: Table): string {
  if (t.header.length === 0) return ''
  return Papa.unparse({ fields: t.header, data: t.rows }, { newline: '\r\n' })
}
