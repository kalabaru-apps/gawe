// Excel, CSV and JSON sheet conversion for the Data tools. Pure logic over SheetJS: no React, no DOM.
// The tool loads this file with a dynamic import because xlsx is large.
import * as XLSX from 'xlsx'
import { parseCsv, parseJson, type Table } from '../data/table.ts'

export const PREVIEW_ROWS = 50

export interface SheetInfo {
  name: string
  rowCount: number
  colCount: number
  /** Cells holding a formula. Their saved result is exported, the formula text is not. */
  formulaCount: number
  /** First PREVIEW_ROWS rows, values as shown in Excel. */
  preview: string[][]
}

export type TextKind = 'csv' | 'json'

/** Reads .xlsx, .xls, .ods, or CSV/TSV/TXT (delimiter detected). Throws Error with a plain message. */
export function openFile(name: string, data: ArrayBuffer): XLSX.WorkBook {
  if (/\.(csv|tsv|txt)$/i.test(name)) {
    // ponytail: UTF-8 only, add a codepage picker when Windows-1252 Excel exports show garbled text.
    const { table, error } = parseCsv(new TextDecoder().decode(data))
    if (error) throw new Error('A quoted field is not closed. Check the quotes in the file.')
    return tableToWorkbook(table, 'Sheet1', false)
  }
  const wb = XLSX.read(new Uint8Array(data), { type: 'array', cellFormula: true })
  if (wb.SheetNames.length === 0) throw new Error('No sheet found in this file.')
  return wb
}

function sheetOf(wb: XLSX.WorkBook, name: string): XLSX.WorkSheet {
  const ws = wb.Sheets[name]
  if (!ws) throw new Error(`Sheet "${name}" not found`)
  return ws
}

function gridOf(ws: XLSX.WorkSheet): string[][] {
  return XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: '', raw: false, blankrows: true })
}

function countFormulas(ws: XLSX.WorkSheet): number {
  const cells = ws as Record<string, XLSX.CellObject>
  return Object.keys(cells).filter((k) => k[0] !== '!' && !!cells[k]?.f).length
}

export function describeSheet(wb: XLSX.WorkBook, name: string): SheetInfo {
  const ws = sheetOf(wb, name)
  const grid = gridOf(ws)
  return {
    name,
    rowCount: grid.length,
    colCount: grid.reduce((m, r) => Math.max(m, r.length), 0),
    formulaCount: countFormulas(ws),
    preview: grid.slice(0, PREVIEW_ROWS),
  }
}

/** CSV with quotes around fields that hold a comma, quote or line break. */
export function sheetCsv(wb: XLSX.WorkBook, name: string): string {
  return XLSX.utils.sheet_to_csv(sheetOf(wb, name), { FS: ',', RS: '\n' })
}

/** JSON array of row objects, keyed by the first row. Values are text as shown in Excel. */
export function sheetJson(wb: XLSX.WorkBook, name: string): string {
  return JSON.stringify(XLSX.utils.sheet_to_json(sheetOf(wb, name), { defval: '', raw: false }), null, 2)
}

export function sheetMarkdown(wb: XLSX.WorkBook, name: string): string {
  return gridToMarkdown(gridOf(sheetOf(wb, name)))
}

/** First row is the header. Pipes are escaped, line breaks become spaces. */
export function gridToMarkdown(grid: string[][]): string {
  if (grid.length === 0) return ''
  const width = grid.reduce((m, r) => Math.max(m, r.length), 1)
  const cell = (v: string) => String(v ?? '').replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim()
  const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => cell(r[i] ?? '')).join(' | ')} |`
  const [head, ...body] = grid
  return [line(head), `| ${Array(width).fill('---').join(' | ')} |`, ...body.map(line)].join('\n') + '\n'
}

/** CSV or JSON array of objects to a table. Returns a plain error string instead of throwing. */
export function parseText(text: string, kind: TextKind): { table?: Table; error?: string } {
  if (kind === 'csv') {
    const r = parseCsv(text)
    if (r.error) return { error: 'A quoted field is not closed. Check the quotes.' }
    if (r.table.header.length === 0) return { error: 'Nothing to convert. Paste CSV or JSON first.' }
    return { table: r.table }
  }
  const r = parseJson(text)
  if (r.error === 'json') return { error: 'Not valid JSON. Check for a missing comma or bracket.' }
  if (r.error === 'json-shape') return { error: 'JSON must be an array of objects, for example [{"nama":"Ana"}].' }
  if (r.table.header.length === 0) return { error: 'The JSON array is empty.' }
  return { table: r.table }
}

/** 31 chars max, no []:*?/\ in Excel sheet names. */
export function safeSheetName(name: string): string {
  return name.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Sheet1'
}

/** coerce: numbers that round-trip exactly ("12", "-3.5") become numbers; "007" and "1.50" stay text. */
export function tableToWorkbook(table: Table, sheetName: string, coerce = true): XLSX.WorkBook {
  const val = (v: string) => {
    if (!coerce) return v
    const n = Number(v)
    return v.trim() !== '' && String(n) === v ? n : v
  }
  const ws = XLSX.utils.aoa_to_sheet([table.header, ...table.rows.map((r) => r.map(val))])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName(sheetName))
  return wb
}

export function workbookBytes(wb: XLSX.WorkBook): ArrayBuffer {
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
}
