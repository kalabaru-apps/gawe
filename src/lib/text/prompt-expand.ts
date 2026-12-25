export type Row = Record<string, string>
const VAR = /\{\{\s*([A-Za-z_][\w.-]*)\s*(?:\|\s*([^}]*?)\s*)?\}\}/g

export interface Var { name: string; fallback?: string }

/** Distinct variables in order of first use, including `?cond` names. */
export function findVars(tpl: string): Var[] {
  const out = new Map<string, Var>()
  for (const line of tpl.split('\n')) {
    const c = /^\?([A-Za-z_][\w.-]*)\s/.exec(line)
    if (c && !out.has(c[1])) out.set(c[1], { name: c[1] })
  }
  for (const m of tpl.matchAll(VAR)) {
    const prev = out.get(m[1])
    if (!prev) out.set(m[1], { name: m[1], fallback: m[2] })
    else if (prev.fallback === undefined && m[2] !== undefined) prev.fallback = m[2]
  }
  return [...out.values()]
}

export interface Expanded { prompt: string; missing: string[] }

export function expandOne(tpl: string, row: Row): Expanded {
  const missing = new Set<string>()
  const lines: string[] = []
  for (const raw of tpl.split('\n')) {
    let line = raw
    const c = /^\?([A-Za-z_][\w.-]*)\s(.*)$/.exec(raw)
    if (c) {
      if (!(row[c[1]] ?? '').trim()) continue
      line = c[2]
    }
    lines.push(line.replace(VAR, (_all, name: string, fb?: string) => {
      const v = row[name] ?? ''
      if (v.trim()) return v
      if (fb !== undefined) return fb
      missing.add(name)
      return `{{${name}}}`
    }))
  }
  return { prompt: lines.join('\n'), missing: [...missing] }
}

export const expandAll = (tpl: string, rows: Row[]) => rows.map((r) => expandOne(tpl, r))

export type TableFormat = 'auto' | 'csv' | 'tsv' | 'json'

function parseDelimited(text: string, d: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += ch
    } else if (ch === '"' && cell === '') q = true
    else if (ch === d) { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

export interface Table { headers: string[]; rows: Row[]; error?: string }

export function parseTable(text: string, fmt: TableFormat = 'auto'): Table {
  const t = text.trim()
  if (!t) return { headers: [], rows: [] }
  const f = fmt === 'auto' ? (t.startsWith('[') ? 'json' : t.split('\n')[0].includes('\t') ? 'tsv' : 'csv') : fmt
  if (f === 'json') {
    try {
      const j: unknown = JSON.parse(t)
      if (!Array.isArray(j)) return { headers: [], rows: [], error: 'JSON must be an array' }
      if (j.length && Array.isArray(j[0])) {
        const [h, ...rest] = j as unknown[][]
        const headers = h.map(String)
        return { headers, rows: rest.map((r) => Object.fromEntries(headers.map((k, i) => [k, str(r[i])]))) }
      }
      const headers: string[] = []
      const rows = j.map((o) => {
        const r: Row = {}
        if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (!headers.includes(k)) headers.push(k); r[k] = str(v) }
        return r
      })
      return { headers, rows }
    } catch (e) { return { headers: [], rows: [], error: (e as Error).message } }
  }
  let d = f === 'tsv' ? '\t' : ','
  if (f === 'csv') { const first = t.split('\n')[0]; if (!first.includes(',') && first.includes(';')) d = ';' }
  const [h, ...rest] = parseDelimited(t, d)
  const headers = h.map((s) => s.trim())
  return { headers, rows: rest.map((r) => Object.fromEntries(headers.map((k, i) => [k, r[i] ?? '']))) }
}

const str = (v: unknown) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))

export function toJsonl(items: { prompt: string; row: Row }[]): string {
  return items.map((i) => JSON.stringify({ prompt: i.prompt, row: i.row })).join('\n')
}
