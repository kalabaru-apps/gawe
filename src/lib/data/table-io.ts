// Shared table parsing and CSV output for the data tools. Pure: no DOM, runs in Node.
import Papa from 'papaparse'

export type Row = Record<string, string>
export interface Table { headers: string[]; rows: Row[] }
export type ParseResult = { ok: true; table: Table; notes: string[] } | { ok: false; error: string }

/** Any JSON value to the cell text used everywhere: null/undefined become '', objects become JSON text. */
export function cellText(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

/** Plain decimal number ("12", "-3.5"). Null for anything else, including "1.000.000" and "1,5". */
export function numericValue(s: string): number | null {
  const t = s.trim()
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null
}

/** CSV (first row = headers) or a JSON array of flat objects. Empty cells become ''. */
export function parseTable(text: string, format: 'csv' | 'json'): ParseResult {
  const src = text.replace(/^\uFEFF/, '')
  if (!src.trim()) return { ok: false, error: 'Input is empty.' }
  const notes: string[] = []

  if (format === 'json') {
    let data: unknown
    try { data = JSON.parse(src) } catch (e) { return { ok: false, error: `JSON is not valid: ${(e as Error).message}` } }
    if (!Array.isArray(data)) return { ok: false, error: 'JSON must be an array of objects, e.g. [{"id":1}].' }
    const headers: string[] = []
    const seen = new Set<string>()
    const rows: Row[] = []
    for (const item of data) {
      if (item === null || typeof item !== 'object' || Array.isArray(item)) return { ok: false, error: 'Every JSON item must be an object.' }
      const row: Row = {}
      for (const [k, v] of Object.entries(item)) {
        if (!seen.has(k)) { seen.add(k); headers.push(k) }
        row[k] = cellText(v)
      }
      rows.push(row)
    }
    if (!headers.length) return { ok: false, error: 'JSON objects have no keys.' }
    for (const r of rows) for (const h of headers) r[h] ??= ''
    return { ok: true, table: { headers, rows }, notes }
  }

  const parsed = Papa.parse<Record<string, string>>(src, { header: true, skipEmptyLines: 'greedy' })
  const broken = parsed.errors.find((e) => e.type === 'Quotes')
  if (broken) return { ok: false, error: `CSV has an unclosed quote near row ${(broken.row ?? 0) + 2}.` }
  const ragged = parsed.errors.filter((e) => e.type === 'FieldMismatch').length
  if (ragged) notes.push(`${ragged} row(s) have a different number of cells than the header; missing cells are blank.`)
  const raw = (parsed.meta.fields ?? []).map((h) => h ?? '')
  const headers = raw.map((h, i) => h.trim() || `column_${i + 1}`)
  if (headers.some((h, i) => raw[i] === '')) notes.push('Empty header names were renamed column_N.')
  if (new Set(headers).size !== headers.length) return { ok: false, error: 'Duplicate column names in the header row.' }
  const rows = parsed.data.map((r) => {
    const out: Row = {}
    headers.forEach((h, i) => { out[h] = cellText(r[raw[i]]) })
    return out
  })
  if (!headers.length || !rows.length) return { ok: false, error: 'No data rows found under the header.' }
  return { ok: true, table: { headers, rows }, notes }
}

/** Build CSV text from a header list and row arrays. */
export function toCsvRaw(fields: string[], data: string[][]): string {
  return Papa.unparse([fields, ...data])
}

export function toCsv(t: Table): string {
  return toCsvRaw(t.headers, t.rows.map((r) => t.headers.map((h) => r[h] ?? '')))
}
