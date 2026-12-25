/** Tolerant CREATE TABLE parser and emitters (Mermaid erDiagram, TypeScript interfaces, FK list). Pure. */

export interface DdlColumn { name: string; type: string; nullable: boolean; pk: boolean }
export interface DdlFk { table: string; columns: string[]; refTable: string; refColumns: string[] }
export interface DdlTable { name: string; columns: DdlColumn[]; pk: string[]; fks: DdlFk[] }
export interface DdlResult { tables: DdlTable[]; warnings: string[] }

const unquote = (s: string) => s.trim().replace(/^[`"[]|[`"\]]$/g, '')
const lastPart = (s: string) => unquote(s.split('.').pop() ?? s)
const cols = (s: string) => s.split(',').map((x) => unquote(x)).filter(Boolean)
const CONSTRAINT_WORD = /\s+(NOT\s+NULL|NULL|PRIMARY\s+KEY|REFERENCES|DEFAULT|UNIQUE|CHECK|COLLATE|AUTO_INCREMENT|AUTOINCREMENT|GENERATED|CONSTRAINT|COMMENT|IDENTITY)\b/i

/** Strip -- and block comments, keeping quoted text intact enough for this tolerant parser. */
function stripComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')
}

/** Index of the ')' that closes the '(' at `open`, or -1. */
function closeParen(s: string, open: number): number {
  let depth = 0
  let quote = ''
  for (let i = open; i < s.length; i++) {
    const c = s[i]
    if (quote) { if (c === quote) quote = ''; continue }
    if (c === "'" || c === '"') quote = c
    else if (c === '(') depth++
    else if (c === ')' && --depth === 0) return i
  }
  return -1
}

/** Split on commas that are not inside parentheses or quotes. */
function splitTop(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let quote = ''
  let cur = ''
  for (const c of s) {
    if (quote) { if (c === quote) quote = ''; cur += c; continue }
    if (c === "'" || c === '"') quote = c
    else if (c === '(') depth++
    else if (c === ')') depth--
    else if (c === ',' && depth === 0) { out.push(cur); cur = ''; continue }
    cur += c
  }
  if (cur.trim()) out.push(cur)
  return out.map((x) => x.trim()).filter(Boolean)
}

function parseTable(name: string, body: string, warnings: string[]): DdlTable {
  const table: DdlTable = { name, columns: [], pk: [], fks: [] }
  for (let raw of splitTop(body)) {
    const constraint = /^CONSTRAINT\s+\S+\s+/i.exec(raw)
    if (constraint) raw = raw.slice(constraint[0].length)

    const pk = /^PRIMARY\s+KEY\s*\(([^)]*)\)/i.exec(raw)
    if (pk) { table.pk.push(...cols(pk[1])); continue }

    const fk = /^FOREIGN\s+KEY\s*(?:\S+\s*)?\(([^)]*)\)\s*REFERENCES\s+([^\s(]+)\s*(?:\(([^)]*)\))?/i.exec(raw)
    if (fk) { table.fks.push({ table: name, columns: cols(fk[1]), refTable: lastPart(fk[2]), refColumns: cols(fk[3] ?? '') }); continue }

    if (/^(UNIQUE|KEY|INDEX|CHECK|FULLTEXT|SPATIAL|REFERENCES)\b/i.test(raw)) continue

    const m = /^(\S+)\s*([\s\S]*)$/.exec(raw)
    if (!m) { warnings.push(`Skipped unreadable item: ${raw.slice(0, 40)}`); continue }
    const colName = unquote(m[1])
    const rest = m[2]
    const typeMatch = new RegExp(`^(.*?)(?=${CONSTRAINT_WORD.source}|$)`, 'i').exec(rest)
    const type = (typeMatch?.[1] ?? rest).trim() || 'unknown'
    const isPk = /PRIMARY\s+KEY/i.test(rest)
    table.columns.push({ name: colName, type, nullable: !isPk && !/NOT\s+NULL/i.test(rest), pk: isPk })
    if (isPk) table.pk.push(colName)
    const ref = /REFERENCES\s+([^\s(]+)\s*(?:\(([^)]*)\))?/i.exec(rest)
    if (ref) table.fks.push({ table: name, columns: [colName], refTable: lastPart(ref[1]), refColumns: cols(ref[2] ?? '') })
  }
  table.columns.forEach((c) => { if (table.pk.includes(c.name)) { c.pk = true; c.nullable = false } })
  if (!table.columns.length) warnings.push(`Table ${name} has no readable columns.`)
  return table
}

export function parseDdl(sql: string): DdlResult {
  const text = stripComments(sql)
  const warnings: string[] = []
  const tables: DdlTable[] = []
  const head = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([^\s(]+)\s*\(/gi
  let m: RegExpExecArray | null
  while ((m = head.exec(text))) {
    const open = m.index + m[0].length - 1
    const close = closeParen(text, open)
    if (close < 0) { warnings.push(`Table ${m[1]} is missing its closing parenthesis.`); break }
    tables.push(parseTable(lastPart(m[1]), text.slice(open + 1, close), warnings))
    head.lastIndex = close
  }
  if (!tables.length) warnings.push('No CREATE TABLE statement found.')
  return { tables, warnings }
}

const ident = (s: string) => s.replace(/[^A-Za-z0-9_]/g, '_')

/** Mermaid erDiagram. Relationship reads child }o--|| parent: many child rows per parent. */
export function toMermaid(tables: DdlTable[]): string {
  const out = ['erDiagram']
  for (const t of tables) {
    out.push(`  ${ident(t.name)} {`)
    for (const c of t.columns) {
      const key = c.pk ? ' PK' : t.fks.some((f) => f.columns.includes(c.name)) ? ' FK' : ''
      out.push(`    ${ident(c.type.replace(/\(.*?\)/g, '').split(/\s+/)[0] || 'unknown')} ${ident(c.name)}${key}`)
    }
    out.push('  }')
  }
  for (const t of tables) for (const f of t.fks) out.push(`  ${ident(t.name)} }o--|| ${ident(f.refTable)} : "${f.columns.join(', ')}"`)
  return out.join('\n')
}

const pascal = (s: string) => s.split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('')

/** SQL type to TypeScript type. bigint maps to number; ponytail: add string for bigint ids above 2^53. */
export function tsType(sqlType: string): string {
  const t = sqlType.toLowerCase()
  if (/^(int|integer|tinyint|smallint|mediumint|bigint|serial|bigserial|smallserial|numeric|decimal|real|float|double|number)/.test(t)) return 'number'
  if (/^(bool|boolean|bit)/.test(t)) return 'boolean'
  if (/^json/.test(t)) return 'unknown'
  return 'string'
}

export function toTypeScript(tables: DdlTable[]): string {
  return tables.map((t) => {
    const fields = t.columns.map((c) => {
      const key = /^[A-Za-z_$][\w$]*$/.test(c.name) ? c.name : JSON.stringify(c.name)
      return `  ${key}: ${tsType(c.type)}${c.nullable ? ' | null' : ''}`
    })
    return `export interface ${pascal(t.name)} {\n${fields.join('\n')}\n}`
  }).join('\n\n')
}

export function listFks(tables: DdlTable[]): string[] {
  return tables.flatMap((t) => t.fks.map((f) => `${t.name}.${f.columns.join(',')} -> ${f.refTable}.${f.refColumns.join(',')}`))
}
