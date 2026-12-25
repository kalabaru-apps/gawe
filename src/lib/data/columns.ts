// Column toolkit: an ordered list of ops (split, merge, regex, fill, trim, case), then a final column select/rename/reorder.
import { padRow, type Table } from './table.ts'
import { changeCase, type CaseMode } from './clean.ts'

/** col -1 means every column (trim, regex, case, fill only). */
export type ColumnOp =
  | { kind: 'split'; col: number; delimiter: string }
  | { kind: 'merge'; cols: number[]; sep: string; name: string }
  | { kind: 'regex'; col: number; pattern: string; flags: string; replacement: string }
  | { kind: 'fill'; col: number }
  | { kind: 'trim'; col: number }
  | { kind: 'case'; col: number; mode: CaseMode }

export type OpError = 'delimiter' | 'pattern' | 'cols' | 'mode'

export interface OutCol {
  from: number
  name: string
  keep: boolean
}

// ponytail: split creates at most 10 new columns; longer cells lose the extra parts. Raise MAX_SPLIT when needed.
const MAX_SPLIT = 10

function targets(col: number, w: number): number[] | null {
  if (col === -1) return Array.from({ length: w }, (_, i) => i)
  return col >= 0 && col < w ? [col] : null
}

export function applyOp(t: Table, op: ColumnOp): { table: Table; error?: OpError } {
  const w = t.header.length
  const rows = t.rows.map((r) => padRow(r, w))
  switch (op.kind) {
    case 'split': {
      if (op.delimiter === '') return { table: t, error: 'delimiter' }
      if (op.col < 0 || op.col >= w) return { table: t, error: 'cols' }
      const parts = rows.map((r) => r[op.col].split(op.delimiter))
      const n = Math.min(MAX_SPLIT, parts.reduce((m, p) => Math.max(m, p.length), 1))
      const extra = Array.from({ length: n }, (_, i) => `${t.header[op.col]}_${i + 1}`)
      return {
        table: {
          header: [...t.header, ...extra],
          rows: rows.map((r, ri) => [...r, ...Array.from({ length: n }, (_, i) => parts[ri][i] ?? '')]),
        },
      }
    }
    case 'merge': {
      if (op.cols.length === 0 || op.cols.some((i) => i < 0 || i >= w)) return { table: t, error: 'cols' }
      return {
        table: {
          header: [...t.header, op.name || 'merged'],
          rows: rows.map((r) => [...r, op.cols.map((i) => r[i]).filter((c) => c !== '').join(op.sep)]),
        },
      }
    }
    case 'regex': {
      const cols = targets(op.col, w)
      if (!cols) return { table: t, error: 'cols' }
      let re: RegExp
      try { re = new RegExp(op.pattern, op.flags.includes('g') ? op.flags : op.flags + 'g') } catch { return { table: t, error: 'pattern' } }
      return {
        table: {
          header: t.header,
          rows: rows.map((r) => r.map((c, i) => (cols.includes(i) ? c.replace(re, op.replacement) : c))),
        },
      }
    }
    case 'fill': {
      const cols = targets(op.col, w)
      if (!cols) return { table: t, error: 'cols' }
      const last = new Map<number, string>()
      return {
        table: {
          header: t.header,
          rows: rows.map((r) => r.map((c, i) => {
            if (!cols.includes(i)) return c
            if (c.trim() === '') return last.get(i) ?? c
            last.set(i, c)
            return c
          })),
        },
      }
    }
    case 'trim': {
      const cols = targets(op.col, w)
      if (!cols) return { table: t, error: 'cols' }
      return { table: { header: t.header, rows: rows.map((r) => r.map((c, i) => (cols.includes(i) ? c.trim() : c))) } }
    }
    case 'case': {
      const cols = targets(op.col, w)
      if (!cols) return { table: t, error: 'cols' }
      return { table: { header: t.header, rows: rows.map((r) => r.map((c, i) => (cols.includes(i) ? changeCase(c, op.mode) : c))) } }
    }
  }
}

/** Run ops in order. Stops at the first failing op and reports it. */
export function applyOps(t: Table, ops: ColumnOp[]): { table: Table; error?: { index: number; code: OpError } } {
  let cur = t
  for (let i = 0; i < ops.length; i++) {
    const r = applyOp(cur, ops[i])
    if (r.error) return { table: cur, error: { index: i, code: r.error } }
    cur = r.table
  }
  return { table: cur }
}

/** Default output spec: every column, original name, kept, in order. */
export function defaultSpec(header: string[]): OutCol[] {
  return header.map((name, from) => ({ from, name, keep: true }))
}

/** Fix a stored spec against the current width: drop stale indexes, append new columns, fill empty names. */
export function normalizeSpec(spec: OutCol[] | undefined, header: string[]): OutCol[] {
  const seen = new Set<number>()
  const out: OutCol[] = []
  for (const s of spec ?? []) {
    if (s.from < 0 || s.from >= header.length || seen.has(s.from)) continue
    seen.add(s.from)
    out.push({ from: s.from, name: s.name.trim() || header[s.from], keep: s.keep })
  }
  header.forEach((name, from) => {
    if (!seen.has(from)) out.push({ from, name, keep: true })
  })
  return out
}

/** Apply the output spec: kept columns only, in spec order, with the spec names. */
export function applySpec(t: Table, spec: OutCol[]): Table {
  const kept = spec.filter((s) => s.keep)
  return {
    header: kept.map((s) => s.name),
    rows: t.rows.map((r) => kept.map((s) => r[s.from] ?? '')),
  }
}
