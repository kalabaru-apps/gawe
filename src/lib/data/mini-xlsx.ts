// .xlsx and CSV bridge for the Mini Spreadsheet tool (SheetJS). Loaded only when a file is imported or exported.
import * as XLSX from 'xlsx'
import { addrOf, displayValue, type SheetResult } from './formula.ts'

/** Build an .xlsx with formulas kept as formulas and computed values cached. Returns file bytes. */
export function sheetToXlsx(raw: Record<string, string>, res: SheetResult, rows: number, cols: number): ArrayBuffer {
  const ws: XLSX.WorkSheet = {}
  let maxR = 1, maxC = 1
  for (const [addr, text] of Object.entries(raw)) {
    if (text === '') continue
    const m = /^([A-Z]+)(\d+)$/.exec(addr)
    if (!m) continue
    const r = Number(m[2]), c = colIndex(m[1])
    if (r > rows || c > cols) continue
    maxR = Math.max(maxR, r); maxC = Math.max(maxC, c)
    const v = res.values[addr]
    const shown = displayValue(v)
    const cell: XLSX.CellObject =
      typeof v === 'number' ? { t: 'n', v }
        : typeof v === 'boolean' ? { t: 'b', v }
          : { t: 's', v: shown }
    if (text.startsWith('=')) cell.f = text.slice(1)
    ws[addr] = cell
  }
  ws['!ref'] = `A1:${addrOf(maxR, maxC)}`
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1')
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

function colIndex(letters: string): number {
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

export interface ImportedSheet {
  raw: Record<string, string>
  rows: number
  cols: number
  /** Formula count seen in the file. */
  formulas: number
}

/** Read the first sheet of an .xlsx/.xls/.ods file, or a CSV/TSV text. Formulas come back as "=..." text. */
export function readSheetFile(name: string, data: ArrayBuffer): ImportedSheet {
  const isText = /\.(csv|tsv|txt)$/i.test(name)
  const wb = isText
    ? XLSX.read(new TextDecoder().decode(data), { type: 'string', cellFormula: true })
    : XLSX.read(new Uint8Array(data), { type: 'array', cellFormula: true })
  const first = wb.SheetNames[0]
  if (!first) throw new Error('No sheet found in this file.')
  const ws = wb.Sheets[first]
  const raw: Record<string, string> = {}
  let rows = 1, cols = 1, formulas = 0
  for (const key of Object.keys(ws)) {
    if (key[0] === '!') continue
    const cell = ws[key] as XLSX.CellObject
    const a = XLSX.utils.decode_cell(key)
    const addr = addrOf(a.r + 1, a.c + 1)
    rows = Math.max(rows, a.r + 1)
    cols = Math.max(cols, a.c + 1)
    if (cell.f) { raw[addr] = `=${cell.f}`; formulas++ }
    else if (cell.t === 'b') raw[addr] = cell.v ? 'TRUE' : 'FALSE'
    else if (cell.v !== undefined && cell.v !== null) raw[addr] = String(cell.v)
  }
  return { raw, rows, cols, formulas }
}
