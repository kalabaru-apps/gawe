// Table to CREATE TABLE and INSERT statements. Pure string building, no database connection.
import type { Table } from './table-io.ts'

export type SqlType = 'INTEGER' | 'NUMERIC' | 'DATE' | 'TEXT'
export type Dialect = 'postgres' | 'mysql' | 'sqlite'

const INT_RE = /^(0|-?[1-9]\d*)$/
const NUM_RE = /^-?(0|[1-9]\d*)(\.\d+)?$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** yyyy-mm-dd that is a real calendar date. */
export function isIsoDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

/**
 * Blank cells are ignored for typing. Leading zeros ("007") stay TEXT so codes are not altered.
 * Any value outside the rule drops the whole column to TEXT.
 */
export function inferType(values: string[]): SqlType {
  const vals = values.filter((v) => v !== '')
  if (!vals.length) return 'TEXT'
  if (vals.every((v) => INT_RE.test(v) && Number.isSafeInteger(Number(v)))) return 'INTEGER'
  if (vals.every((v) => NUM_RE.test(v))) return 'NUMERIC'
  if (vals.every(isIsoDate)) return 'DATE'
  return 'TEXT'
}

/** Identifier quoting: "x" for PostgreSQL and SQLite, `x` for MySQL. */
export function quoteIdent(name: string, d: Dialect): string {
  if (d === 'mysql') return '`' + name.replace(/`/g, '``') + '`'
  return '"' + name.replace(/"/g, '""') + '"'
}

/**
 * Single quotes doubled everywhere. MySQL also treats backslash as an escape by default, so it is doubled too.
 * ponytail: NUL bytes are not stripped; PostgreSQL and MySQL reject them in text, add stripping when such input appears.
 */
export function sqlString(s: string, d: Dialect): string {
  let body = s.replace(/'/g, "''")
  if (d === 'mysql') body = body.replace(/\\/g, '\\\\')
  return `'${body}'`
}

export function sqlValue(v: string, type: SqlType, d: Dialect): string {
  if (v === '') return 'NULL'
  if ((type === 'INTEGER' || type === 'NUMERIC') && NUM_RE.test(v)) return v
  return sqlString(v, d)
}

export interface SqlOpts { table: string; dialect: Dialect; batchSize: number; ddl: boolean }
export type SqlResult =
  | { ok: true; sql: string; columns: { name: string; type: SqlType }[]; rowCount: number }
  | { ok: false; error: string }

export function buildSql(t: Table, o: SqlOpts): SqlResult {
  const name = o.table.trim()
  if (!name) return { ok: false, error: 'Table name is required.' }
  if (!Number.isInteger(o.batchSize) || o.batchSize < 1 || o.batchSize > 10000) {
    return { ok: false, error: 'Batch size must be a whole number from 1 to 10000.' }
  }
  if (!t.headers.length) return { ok: false, error: 'No columns found.' }
  const names = t.headers.map((h, i) => h.trim() || `column_${i + 1}`)
  if (new Set(names).size !== names.length) return { ok: false, error: 'Duplicate column names.' }
  if (!o.ddl && !t.rows.length) return { ok: false, error: 'Nothing to output: no rows and DDL is off.' }

  const types = t.headers.map((h) => inferType(t.rows.map((r) => r[h] ?? '')))
  const tbl = quoteIdent(name, o.dialect)
  const colList = names.map((c) => quoteIdent(c, o.dialect)).join(', ')
  const parts: string[] = []
  if (o.ddl) {
    const defs = names.map((c, i) => `  ${quoteIdent(c, o.dialect)} ${types[i]}`).join(',\n')
    parts.push(`CREATE TABLE ${tbl} (\n${defs}\n);`)
  }
  for (let s = 0; s < t.rows.length; s += o.batchSize) {
    const values = t.rows.slice(s, s + o.batchSize).map((r) =>
      '  (' + t.headers.map((h, i) => sqlValue(r[h] ?? '', types[i], o.dialect)).join(', ') + ')',
    )
    parts.push(`INSERT INTO ${tbl} (${colList}) VALUES\n${values.join(',\n')};`)
  }
  return {
    ok: true,
    sql: parts.join('\n\n') + '\n',
    columns: names.map((name, i) => ({ name, type: types[i] })),
    rowCount: t.rows.length,
  }
}
