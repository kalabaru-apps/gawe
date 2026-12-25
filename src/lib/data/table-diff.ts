// Keyed diff of two tables. Rows match on a composite key; changed rows list each differing cell.
import { type Row, type Table, numericValue, toCsvRaw } from './table-io.ts'

export interface CellChange { column: string; before: string; after: string; delta: number | null }
export interface ChangedRow { key: string[]; cells: CellChange[] }
export interface DiffResult {
  added: Row[]
  removed: Row[]
  changed: ChangedRow[]
  unchanged: number
  /** Duplicate keys ignored (first row for a key is kept). */
  dupA: number
  dupB: number
  /** Non-key columns present in only one table. */
  onlyInA: string[]
  onlyInB: string[]
}

/** Null when the key choice is usable, else a plain message. */
export function keyError(a: Table, b: Table, keys: string[]): string | null {
  if (!keys.length) return 'Choose at least one key column.'
  for (const k of keys) {
    if (!a.headers.includes(k)) return `Key column "${k}" is missing from table A.`
    if (!b.headers.includes(k)) return `Key column "${k}" is missing from table B.`
  }
  return null
}

function index(t: Table, keys: string[]): { map: Map<string, Row>; dups: number } {
  const map = new Map<string, Row>()
  let dups = 0
  for (const r of t.rows) {
    const k = JSON.stringify(keys.map((c) => r[c] ?? ''))
    if (map.has(k)) dups++
    else map.set(k, r)
  }
  return { map, dups }
}

/** Numeric change for two plain decimals, else null. */
export function numericDelta(before: string, after: string): number | null {
  const x = numericValue(before)
  const y = numericValue(after)
  return x !== null && y !== null ? Number((y - x).toPrecision(12)) : null
}

export function diffTables(a: Table, b: Table, keys: string[]): DiffResult {
  const ia = index(a, keys)
  const ib = index(b, keys)
  const colsA = a.headers.filter((h) => !keys.includes(h))
  const colsB = b.headers.filter((h) => !keys.includes(h))
  const cols = [...new Set([...colsA, ...colsB])]
  const result: DiffResult = {
    added: [], removed: [], changed: [], unchanged: 0,
    dupA: ia.dups, dupB: ib.dups,
    onlyInA: colsA.filter((c) => !b.headers.includes(c)),
    onlyInB: colsB.filter((c) => !a.headers.includes(c)),
  }
  for (const [k, ra] of ia.map) {
    const rb = ib.map.get(k)
    if (!rb) { result.removed.push(ra); continue }
    const cells: CellChange[] = []
    for (const c of cols) {
      const before = ra[c] ?? ''
      const after = rb[c] ?? ''
      if (before !== after) cells.push({ column: c, before, after, delta: numericDelta(before, after) })
    }
    if (cells.length) result.changed.push({ key: JSON.parse(k) as string[], cells })
    else result.unchanged++
  }
  for (const [k, rb] of ib.map) if (!ia.map.has(k)) result.added.push(rb)
  return result
}

/** One CSV line per added/removed row and per changed cell. */
export function diffToCsv(d: DiffResult, keys: string[]): string {
  const blank = ['', '', '', '']
  const data: string[][] = []
  for (const r of d.added) data.push(['added', ...keys.map((k) => r[k] ?? ''), ...blank])
  for (const r of d.removed) data.push(['removed', ...keys.map((k) => r[k] ?? ''), ...blank])
  for (const ch of d.changed) for (const c of ch.cells) {
    data.push(['changed', ...ch.key, c.column, c.before, c.after, c.delta === null ? '' : String(c.delta)])
  }
  return toCsvRaw(['change', ...keys, 'column', 'before', 'after', 'delta'], data)
}
