// Row cleaning: trim, blank-row drop, row filter, de-duplicate by key, change case of one column.
import { padRow, type Table } from './table.ts'

export type CaseMode = 'upper' | 'lower' | 'title' | 'sentence'

export function changeCase(s: string, mode: CaseMode): string {
  if (mode === 'upper') return s.toUpperCase()
  if (mode === 'lower') return s.toLowerCase()
  if (mode === 'sentence') return s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s
  // ponytail: title case splits on space, hyphen, apostrophe only; add a locale-aware splitter when names need it.
  return s.toLowerCase().replace(/(^|[\s'-])(\S)/g, (_, p: string, c: string) => p + c.toUpperCase())
}

export type FilterOp = 'contains' | 'equals' | 'notEquals' | 'empty' | 'notEmpty' | 'gt' | 'lt'

/** Case-insensitive text match. gt/lt compare as numbers, rows with a non-number never match. */
export function matchesFilter(cell: string, op: FilterOp, value: string): boolean {
  const a = cell.trim().toLowerCase()
  const b = value.trim().toLowerCase()
  switch (op) {
    case 'contains': return a.includes(b)
    case 'equals': return a === b
    case 'notEquals': return a !== b
    case 'empty': return a === ''
    case 'notEmpty': return a !== ''
    case 'gt': return Number.isFinite(Number(a)) && a !== '' && Number(a) > Number(b)
    case 'lt': return Number.isFinite(Number(a)) && a !== '' && Number(a) < Number(b)
  }
}

export interface CleanOptions {
  trim: boolean
  dropBlank: boolean
  /** Column indexes that form the duplicate key. Empty = no de-duplication. */
  keyCols: number[]
  /** Keep the last occurrence instead of the first. */
  keepLast: boolean
  ignoreCase: boolean
  /** Column to change case, or null. */
  caseCol: number | null
  caseMode: CaseMode
  filter: { col: number; op: FilterOp; value: string } | null
}

export interface CleanStats {
  rowsIn: number
  blankDropped: number
  filteredOut: number
  duplicatesDropped: number
  rowsOut: number
}

export function clean(t: Table, o: CleanOptions): { table: Table; stats: CleanStats } {
  const w = t.header.length
  const header = o.trim ? t.header.map((h) => h.trim()) : [...t.header]
  let rows = t.rows.map((r) => padRow(r, w))
  if (o.trim) rows = rows.map((r) => r.map((c) => c.trim()))
  const k = o.caseCol
  if (k !== null && k >= 0 && k < w) {
    rows = rows.map((r) => r.map((c, i) => (i === k ? changeCase(c, o.caseMode) : c)))
  }

  const rowsIn = rows.length
  if (o.dropBlank) rows = rows.filter((r) => r.some((c) => c.trim() !== ''))
  const blankDropped = rowsIn - rows.length

  const before2 = rows.length
  if (o.filter && o.filter.col >= 0 && o.filter.col < w) {
    const f = o.filter
    rows = rows.filter((r) => matchesFilter(r[f.col], f.op, f.value))
  }
  const filteredOut = before2 - rows.length

  const before3 = rows.length
  const keys = o.keyCols.filter((i) => i >= 0 && i < w)
  if (keys.length > 0) {
    const keyOf = (r: string[]) => JSON.stringify(keys.map((i) => (o.ignoreCase ? r[i].toLowerCase() : r[i])))
    const seen = new Set<string>()
    const ordered = o.keepLast ? [...rows].reverse() : rows
    const kept = ordered.filter((r) => {
      const key = keyOf(r)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    rows = o.keepLast ? kept.reverse() : kept
  }
  const duplicatesDropped = before3 - rows.length

  return {
    table: { header, rows },
    stats: { rowsIn, blankDropped, filteredOut, duplicatesDropped, rowsOut: rows.length },
  }
}
