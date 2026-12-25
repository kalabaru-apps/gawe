// Table recovery from PDF text positions: cluster runs into rows (y), then columns (x bands), then CSV. Pure: no DOM, no pdfjs, runs in Node for checks.
// Coordinates are PDF user space: y grows upward, so a larger y is higher on the page. Rows come out top to bottom.
// ponytail: column bands come from the whole page, so a column that is empty on every row merges into its neighbour. Wrapped cell text stays on separate rows. Add per-table detection when real statements need it.
import type { TextRun } from './text.ts'

export interface TableOptions { rowTol: number; colGap: number }
export const DEFAULT_TABLE_OPTIONS: TableOptions = { rowTol: 3, colGap: 8 }

export interface Band { start: number; end: number }

/** Build runs from pdfjs getTextContent items. Items without str (marked content) are dropped. */
export function runsFromItems(items: unknown[]): TextRun[] {
  return (items as { str?: unknown; transform?: number[]; width?: number; height?: number }[])
    .filter((it) => typeof it.str === 'string' && Array.isArray(it.transform))
    .map((it) => {
      const t = it.transform as number[]
      return { str: it.str as string, x: t[4], y: t[5], width: it.width ?? 0, height: it.height || Math.abs(t[3]) || 1 }
    })
}

/** Group runs into rows. A run joins the row when its baseline is within rowTol points of the row's first run. */
export function clusterRows(runs: TextRun[], rowTol: number): TextRun[][] {
  const items = runs.filter((r) => r.str.trim().length > 0 && Number.isFinite(r.x) && Number.isFinite(r.y))
  items.sort((a, b) => b.y - a.y || a.x - b.x)
  const rows: TextRun[][] = []
  let anchor = NaN
  for (const r of items) {
    const last = rows[rows.length - 1]
    if (last && Math.abs(anchor - r.y) <= rowTol) last.push(r)
    else { rows.push([r]); anchor = r.y }
  }
  return rows.map((row) => row.sort((a, b) => a.x - b.x))
}

/** Column bands: x ranges covered by text on any row. Ranges closer than colGap merge into one column. */
export function columnBands(rows: TextRun[][], colGap: number): Band[] {
  const spans = rows.flat().map((r) => ({ start: r.x, end: r.x + Math.max(r.width, 0) })).sort((a, b) => a.start - b.start)
  const bands: Band[] = []
  for (const s of spans) {
    const last = bands[bands.length - 1]
    if (last && s.start - last.end <= colGap) last.end = Math.max(last.end, s.end)
    else bands.push({ start: s.start, end: s.end })
  }
  return bands
}

/** Index of the band a run starts in. A run left of every band goes to the first column. */
export function columnIndex(bands: Band[], x: number): number {
  let idx = 0
  for (let i = 0; i < bands.length; i++) if (bands[i].start <= x + 0.5) idx = i
  return idx
}

/** Join the runs of one cell left to right. A visible gap becomes one space. */
function joinCell(runs: TextRun[]): string {
  let out = ''
  let prevEnd = NaN
  for (const r of runs) {
    const str = r.str.trim()
    if (!str) continue
    if (out && !(r.x - prevEnd <= Math.max(r.height, 1) * 0.25)) out += ' '
    out += str
    prevEnd = r.x + r.width
  }
  return out
}

/** Turn one page of runs into a grid of strings. Empty rows are dropped. */
export function buildGrid(runs: TextRun[], opts: TableOptions = DEFAULT_TABLE_OPTIONS): { grid: string[][]; columns: number } {
  const rows = clusterRows(runs, opts.rowTol)
  const bands = columnBands(rows, opts.colGap)
  const grid = rows
    .map((row) => {
      const cells: TextRun[][] = bands.map(() => [])
      for (const r of row) cells[columnIndex(bands, r.x)].push(r)
      return cells.map(joinCell)
    })
    .filter((cells) => cells.some((c) => c.length > 0))
  return { grid, columns: bands.length }
}

/** RFC 4180 CSV. Fields with comma, quote or line break are quoted. */
export function csvCell(v: string): string {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

export function toCsv(grid: string[][]): string {
  return grid.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
