/** Pivot table engine. Pure: no React, no DOM. Rows are arrays of strings (as parsed from CSV). */
import { parseNum, toCsv } from './charts.ts'

export type Agg = 'sum' | 'avg' | 'min' | 'max' | 'count' | 'distinct' | 'median'
export type Op = '=' | '!=' | '>' | '>=' | '<' | '<=' | 'contains' | 'not contains'
export interface Filter { col: number; op: Op; value: string }
export interface PivotSpec {
  rows: number[]
  col: number | null
  /** value column; null means "count records" */
  val: number | null
  agg: Agg
  filters: Filter[]
}
export interface PivotResult {
  rowKeys: string[][]
  colKeys: string[]
  cells: (number | null)[][]
  rowTotals: (number | null)[]
  colTotals: (number | null)[]
  grand: number | null
  used: number
  total: number
  /** records whose value could not be read as a number (ignored by sum/avg/min/max/median) */
  nonNumeric: number
}

export const AGG_LABEL: Record<Agg, string> = { sum: 'Sum', avg: 'Average', min: 'Minimum', max: 'Maximum', count: 'Count', distinct: 'Count distinct', median: 'Median' }

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

export function passes(row: string[], f: Filter): boolean {
  const cell = (row[f.col] ?? '').trim()
  const want = f.value.trim()
  if (f.op === 'contains') return cell.toLowerCase().includes(want.toLowerCase())
  if (f.op === 'not contains') return !cell.toLowerCase().includes(want.toLowerCase())
  const a = parseNum(cell), b = parseNum(want)
  if (a !== null && b !== null) {
    switch (f.op) {
      case '=': return a === b
      case '!=': return a !== b
      case '>': return a > b
      case '>=': return a >= b
      case '<': return a < b
      default: return a <= b
    }
  }
  const c = cell.toLowerCase(), w = want.toLowerCase()
  switch (f.op) {
    case '=': return c === w
    case '!=': return c !== w
    case '>': return c > w
    case '>=': return c >= w
    case '<': return c < w
    default: return c <= w
  }
}

interface Acc { n: number; nums: number[]; set: Set<string> | null }
const newAcc = (agg: Agg): Acc => ({ n: 0, nums: [], set: agg === 'distinct' ? new Set() : null })

function reduce(a: Acc | undefined, agg: Agg): number | null {
  if (!a) return null
  switch (agg) {
    case 'count': return a.n
    case 'distinct': return a.set ? a.set.size : 0
    default: {
      const v = a.nums
      if (!v.length) return null
      if (agg === 'sum') { let s = 0; for (let i = 0; i < v.length; i++) s += v[i]; return s }
      if (agg === 'avg') { let s = 0; for (let i = 0; i < v.length; i++) s += v[i]; return s / v.length }
      if (agg === 'min') { let m = v[0]; for (let i = 1; i < v.length; i++) if (v[i] < m) m = v[i]; return m }
      if (agg === 'max') { let m = v[0]; for (let i = 1; i < v.length; i++) if (v[i] > m) m = v[i]; return m }
      const s = [...v].sort((x, y) => x - y)
      const h = s.length >> 1
      return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2
    }
  }
}

/** Build the pivot. Totals are computed from the underlying records (an average total is the overall average, not an average of averages). */
export function pivot(data: string[][], spec: PivotSpec): PivotResult {
  const { agg } = spec
  const numeric = agg !== 'count' && agg !== 'distinct'
  const rk = new Map<string, string[]>(), ck = new Map<string, string>()
  const cell = new Map<string, Acc>(), rowAcc = new Map<string, Acc>(), colAcc = new Map<string, Acc>()
  const grand = newAcc(agg)
  let used = 0, nonNumeric = 0
  const add = (a: Acc, raw: string, num: number | null) => {
    if (spec.val === null) { a.n++; return }
    if (raw === '') return
    a.n++
    if (a.set) a.set.add(raw)
    if (numeric && num !== null) a.nums.push(num)
  }
  const get = (m: Map<string, Acc>, k: string) => { let a = m.get(k); if (!a) { a = newAcc(agg); m.set(k, a) } return a }
  outer: for (let i = 0; i < data.length; i++) {
    const r = data[i]
    for (const f of spec.filters) if (!passes(r, f)) continue outer
    used++
    const parts = spec.rows.map((c) => (r[c] ?? '').trim() || '(blank)')
    const rkey = parts.join('\u0001')
    if (!rk.has(rkey)) rk.set(rkey, parts)
    const cname = spec.col === null ? '' : (r[spec.col] ?? '').trim() || '(blank)'
    if (!ck.has(cname)) ck.set(cname, cname)
    const raw = spec.val === null ? '' : (r[spec.val] ?? '').trim()
    const num = spec.val === null || !numeric ? null : parseNum(raw)
    if (numeric && spec.val !== null && raw !== '' && num === null) nonNumeric++
    add(get(cell, `${rkey}\u0002${cname}`), raw, num)
    add(get(rowAcc, rkey), raw, num)
    add(get(colAcc, cname), raw, num)
    add(grand, raw, num)
  }
  const rowKeys = [...rk.values()].sort((a, b) => { for (let i = 0; i < a.length; i++) { const c = collator.compare(a[i], b[i]); if (c) return c } return 0 })
  const colKeys = [...ck.values()].sort(collator.compare)
  const cells = rowKeys.map((rkv) => colKeys.map((c) => reduce(cell.get(`${rkv.join('\u0001')}\u0002${c}`), agg)))
  return {
    rowKeys, colKeys, cells,
    rowTotals: rowKeys.map((k) => reduce(rowAcc.get(k.join('\u0001')), agg)),
    colTotals: colKeys.map((c) => reduce(colAcc.get(c), agg)),
    grand: used ? reduce(grand, agg) : null,
    used, total: data.length, nonNumeric,
  }
}

/** Reorder rows (by label, or by row total high-to-low / low-to-high) and columns (by label, or by column total high-to-low). */
export function sortResult(res: PivotResult, rowSort: 'label' | 'desc' | 'asc', colSort: 'label' | 'desc'): PivotResult {
  const cmp = (a: number | null, b: number | null) => (a === null ? 1 : b === null ? -1 : 0) || 0
  const ri = res.rowKeys.map((_, i) => i)
  if (rowSort !== 'label') ri.sort((a, b) => {
    const x = res.rowTotals[a], y = res.rowTotals[b]
    return cmp(x, y) || (x === null || y === null ? 0 : rowSort === 'desc' ? y - x : x - y)
  })
  const ci = res.colKeys.map((_, i) => i)
  if (colSort === 'desc') ci.sort((a, b) => {
    const x = res.colTotals[a], y = res.colTotals[b]
    return cmp(x, y) || (x === null || y === null ? 0 : y - x)
  })
  return {
    ...res,
    rowKeys: ri.map((i) => res.rowKeys[i]),
    rowTotals: ri.map((i) => res.rowTotals[i]),
    colKeys: ci.map((i) => res.colKeys[i]),
    colTotals: ci.map((i) => res.colTotals[i]),
    cells: ri.map((r) => ci.map((c) => res.cells[r][c])),
  }
}

/** Convert to percent of row total, column total or grand total (meaningful for sum and count). Percent = 100 * value / total. */
export function percentOf(res: PivotResult, mode: 'row' | 'col' | 'total'): PivotResult {
  const pct = (v: number | null, t: number | null) => (v === null || t === null || t === 0 ? null : (v / t) * 100)
  const g = res.grand
  return {
    ...res,
    cells: res.cells.map((r, i) => r.map((v, j) => pct(v, mode === 'row' ? res.rowTotals[i] : mode === 'col' ? res.colTotals[j] : g))),
    rowTotals: res.rowTotals.map((v, i) => pct(v, mode === 'col' ? g : mode === 'row' ? res.rowTotals[i] : g)),
    colTotals: res.colTotals.map((v, j) => pct(v, mode === 'row' ? g : mode === 'col' ? res.colTotals[j] : g)),
    grand: pct(g, g),
  }
}

/** Flat grid (header row, body rows, optional totals) for CSV/TSV export. Full precision. */
export function toGrid(res: PivotResult, rowNames: string[], colName: string, opts: { totals: boolean; grandLabel?: string }): (string | number | null)[][] {
  const multiCol = res.colKeys.length > 1 || res.colKeys[0] !== ''
  const head: (string | number | null)[] = [...(rowNames.length ? rowNames : ['']), ...(multiCol ? res.colKeys.map((c) => (colName ? `${colName}: ${c}` : c)) : [])]
  if (opts.totals || !multiCol) head.push('Total')
  const out: (string | number | null)[][] = [head]
  res.rowKeys.forEach((k, i) => {
    const line: (string | number | null)[] = [...(rowNames.length ? k : ['All'])]
    if (multiCol) line.push(...res.cells[i])
    if (opts.totals || !multiCol) line.push(res.rowTotals[i])
    out.push(line)
  })
  if (opts.totals && rowNames.length) {
    const line: (string | number | null)[] = [opts.grandLabel ?? 'Total']
    for (let i = 1; i < rowNames.length; i++) line.push('')
    if (multiCol) line.push(...res.colTotals)
    line.push(res.grand)
    out.push(line)
  }
  return out
}

export function gridToCsv(g: (string | number | null)[][], sep = ','): string {
  return toCsv(g[0] as string[], g.slice(1), sep)
}
