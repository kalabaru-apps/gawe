// JSON Lines / NDJSON helpers for the Log Explorer. Pure: no React, no DOM.
// The UI parses in slices (parseJsonlSlice) so a 50k-line file does not freeze the page.

export interface JsonlRow {
  /** 1-based line number in the file. */
  line: number
  value: unknown
  /** Original line text, used for text filtering. */
  text: string
}

export interface JsonlError {
  line: number
  message: string
  text: string
}

export interface JsonlSliceResult {
  rows: JsonlRow[]
  errors: JsonlError[]
}

/** Split file text into lines. Handles \n and \r\n. Keeps blank lines so numbers match the file. */
export function splitLines(text: string): string[] {
  const lines = text.split('\n')
  return lines.map((l) => (l.endsWith('\r') ? l.slice(0, -1) : l))
}

/** Parse lines[from .. from+count). Blank lines are skipped without error. */
export function parseJsonlSlice(lines: string[], from: number, count: number): JsonlSliceResult {
  const rows: JsonlRow[] = []
  const errors: JsonlError[] = []
  const end = Math.min(lines.length, from + count)
  for (let i = from; i < end; i++) {
    const text = lines[i]
    if (text.trim() === '') continue
    try {
      rows.push({ line: i + 1, value: JSON.parse(text), text })
    } catch (e) {
      errors.push({ line: i + 1, message: e instanceof Error ? e.message : 'Invalid JSON', text: text.length > 200 ? text.slice(0, 200) + '...' : text })
    }
  }
  return { rows, errors }
}

/** Whole-file parse in one call (small files and checks). */
export function parseJsonl(text: string): JsonlSliceResult {
  return parseJsonlSlice(splitLines(text), 0, Number.MAX_SAFE_INTEGER)
}

/**
 * Field names to offer in the picker: top-level keys, plus one level of nested keys as "a.b".
 * Looks at the first `sample` rows only.
 */
export function collectFields(rows: JsonlRow[], sample = 500): string[] {
  const set = new Set<string>()
  for (const r of rows.slice(0, sample)) {
    if (!isObj(r.value)) continue
    for (const [k, v] of Object.entries(r.value)) {
      set.add(k)
      if (isObj(v)) for (const k2 of Object.keys(v)) set.add(`${k}.${k2}`)
    }
  }
  return [...set].sort()
}

export function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Read "a.b" from an object. Missing paths give undefined. */
export function getField(value: unknown, path: string): unknown {
  let cur: unknown = value
  for (const part of path.split('.')) {
    if (!isObj(cur)) return undefined
    cur = cur[part]
  }
  return cur
}

/** Cell text for one field: strings as-is, objects and arrays as compact JSON. */
export function fieldText(value: unknown, path: string): string {
  const v = getField(value, path)
  if (v === undefined) return ''
  if (v === null) return 'null'
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

/** Case-insensitive contains. Empty query matches everything. */
export function matchesText(row: JsonlRow, query: string): boolean {
  if (!query) return true
  return row.text.toLowerCase().includes(query.toLowerCase())
}

/** CSV of selected fields with RFC 4180 quoting. */
export function rowsToCsv(rows: JsonlRow[], fields: string[]): string {
  const esc = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  const head = fields.map(esc).join(',')
  const body = rows.map((r) => fields.map((f) => esc(fieldText(r.value, f))).join(','))
  return [head, ...body].join('\r\n')
}
