// Two-table join (SQL semantics: blank keys never match) and a one-value-per-row lookup.
import { padRow, type Table } from './table.ts'

export type JoinType = 'inner' | 'left' | 'right' | 'full'

export interface KeyOptions {
  keyA: number[]
  keyB: number[]
  ignoreCase: boolean
}

export interface JoinStats {
  rowsA: number
  rowsB: number
  matchedA: number
  unmatchedA: number
  unmatchedB: number
  rowsOut: number
}

/** Key string for a row, or null when any key cell is blank (blank never matches). */
export function keyOf(r: string[], idx: number[], ignoreCase: boolean): string | null {
  const parts = idx.map((i) => {
    const v = (r[i] ?? '').trim()
    return ignoreCase ? v.toLowerCase() : v
  })
  if (parts.some((p) => p === '')) return null
  return JSON.stringify(parts)
}

/** Make names unique: a second "id" becomes "id_2". */
export function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>()
  return names.map((n) => {
    let out = n
    let k = 2
    while (seen.has(out)) out = `${n}_${k++}`
    seen.add(out)
    return out
  })
}

export function join(a: Table, b: Table, type: JoinType, o: KeyOptions): { table: Table; stats: JoinStats; error?: 'keys' } {
  const wa = a.header.length
  const wb = b.header.length
  const header = uniqueNames([...a.header, ...b.header])
  const blankA = Array(wa).fill('')
  const blankB = Array(wb).fill('')
  if (o.keyA.length === 0 || o.keyA.length !== o.keyB.length) {
    return { table: { header, rows: [] }, stats: emptyStats(a, b), error: 'keys' }
  }

  const bRows = b.rows.map((r) => padRow(r, wb))
  const index = new Map<string, number[]>()
  bRows.forEach((r, j) => {
    const k = keyOf(r, o.keyB, o.ignoreCase)
    if (k === null) return
    const list = index.get(k)
    if (list) list.push(j)
    else index.set(k, [j])
  })

  const matchedB = new Uint8Array(bRows.length)
  const out: string[][] = []
  let matchedA = 0
  for (const raw of a.rows) {
    const ra = padRow(raw, wa)
    const k = keyOf(ra, o.keyA, o.ignoreCase)
    const hits = k === null ? undefined : index.get(k)
    if (hits) {
      matchedA++
      for (const j of hits) {
        matchedB[j] = 1
        out.push([...ra, ...bRows[j]])
      }
    } else if (type === 'left' || type === 'full') {
      out.push([...ra, ...blankB])
    }
  }
  if (type === 'right' || type === 'full') {
    bRows.forEach((rb, j) => {
      if (!matchedB[j]) out.push([...blankA, ...rb])
    })
  }

  const unmatchedB = bRows.length - matchedB.reduce((s, v) => s + v, 0)
  return {
    table: { header, rows: out },
    stats: { rowsA: a.rows.length, rowsB: b.rows.length, matchedA, unmatchedA: a.rows.length - matchedA, unmatchedB, rowsOut: out.length },
  }
}

function emptyStats(a: Table, b: Table): JoinStats {
  return { rowsA: a.rows.length, rowsB: b.rows.length, matchedA: 0, unmatchedA: a.rows.length, unmatchedB: b.rows.length, rowsOut: 0 }
}

export interface LookupStats {
  found: number
  missing: number
  /** Keys in table B that appear more than once. The first match is used. */
  duplicateKeys: number
}

/** Add one column to A: the first matching value from B's valueCol, or the fallback. Row count never changes. */
export function lookup(
  a: Table,
  b: Table,
  o: KeyOptions & { valueCol: number; fallback: string; newName: string },
): { table: Table; stats: LookupStats; error?: 'keys' } {
  const wa = a.header.length
  const wb = b.header.length
  if (o.keyA.length === 0 || o.keyA.length !== o.keyB.length || o.valueCol < 0 || o.valueCol >= wb) {
    return { table: { header: [...a.header, o.newName], rows: [] }, stats: { found: 0, missing: 0, duplicateKeys: 0 }, error: 'keys' }
  }
  const first = new Map<string, string>()
  const count = new Map<string, number>()
  for (const raw of b.rows) {
    const r = padRow(raw, wb)
    const k = keyOf(r, o.keyB, o.ignoreCase)
    if (k === null) continue
    count.set(k, (count.get(k) ?? 0) + 1)
    if (!first.has(k)) first.set(k, r[o.valueCol])
  }
  let found = 0
  let missing = 0
  const rows = a.rows.map((raw) => {
    const r = padRow(raw, wa)
    const k = keyOf(r, o.keyA, o.ignoreCase)
    const v = k === null ? undefined : first.get(k)
    if (v === undefined) {
      missing++
      return [...r, o.fallback]
    }
    found++
    return [...r, v]
  })
  const duplicateKeys = [...count.values()].filter((n) => n > 1).length
  return { table: { header: [...a.header, o.newName], rows }, stats: { found, missing, duplicateKeys } }
}
