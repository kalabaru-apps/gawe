// Label and envelope geometry, address CSV reading. Pure. All positions are mm from the top-left of the sheet.
import { data as presets } from '../../data/label-presets.ts'
import type { SheetPreset } from '../../data/label-presets.ts'
import { parseCsv } from './csv.ts'

export interface Cell { x: number; y: number; w: number; h: number }
export interface Address { name: string; address: string; city: string }

export const PRESETS: SheetPreset[] = presets.values
export const presetById = (id: string): SheetPreset => PRESETS.find((p) => p.id === id) ?? PRESETS[0]

/** Row-major label positions. x = marginLeft + col * (labelW + gapX), y = marginTop + row * (labelH + gapY). */
export function gridCells(p: SheetPreset): Cell[] {
  if (p.kind === 'envelope') return [{ x: p.marginLeft, y: p.marginTop, w: p.labelW, h: p.labelH }]
  const cells: Cell[] = []
  for (let r = 0; r < p.rows; r++) {
    for (let c = 0; c < p.cols; c++) {
      cells.push({ x: p.marginLeft + c * (p.labelW + p.gapX), y: p.marginTop + r * (p.labelH + p.gapY), w: p.labelW, h: p.labelH })
    }
  }
  return cells
}

const HEADER = /^(nama|name|alamat|address|kota|city|kode\s*pos|postal)/i

/** Reads name, address, city. With a header row, columns are matched by name; without one, the order is name, address, city. */
export function parseAddresses(text: string): { records: Address[]; errors: string[] } {
  const rows = parseCsv(text)
  const errors: string[] = []
  if (rows.length === 0) return { records: [], errors }
  const hasHeader = rows[0].some((c) => HEADER.test(c.trim()))
  let idx = { name: 0, address: 1, city: 2 }
  let body = rows
  if (hasHeader) {
    const h = rows[0].map((c) => c.trim().toLowerCase())
    const find = (re: RegExp) => h.findIndex((c) => re.test(c))
    idx = { name: find(/^(nama|name)/), address: find(/^(alamat|address)/), city: find(/^(kota|city)/) }
    body = rows.slice(1)
    if (idx.name < 0 || idx.address < 0) errors.push('Header needs name and address columns (nama/name, alamat/address).')
  }
  const records = body.map((r) => ({
    name: (r[idx.name] ?? '').trim(),
    address: (r[idx.address] ?? '').trim(),
    city: (r[idx.city] ?? '').trim(),
  })).filter((a) => a.name || a.address || a.city)
  return { records, errors }
}

export function addressLines(a: Address): string[] {
  return [a.name, a.address, a.city].filter((s) => s.length > 0)
}

/** Record i goes to cell (i + skip): skip = blanks already used on the first sheet. */
export function placement(i: number, skip: number, perSheet: number): { page: number; cell: number } {
  const slot = i + skip
  return { page: Math.floor(slot / perSheet), cell: slot % perSheet }
}

export function sheetCount(n: number, skip: number, perSheet: number): number {
  return n === 0 ? 0 : Math.floor((n + skip - 1) / perSheet) + 1
}
