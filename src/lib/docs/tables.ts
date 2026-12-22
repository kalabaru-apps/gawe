/** Table model, import (Markdown / CSV / TSV) and exporters (Markdown, ASCII, HTML, LaTeX, CSV). Pure logic. */

export type Align = 'l' | 'c' | 'r'

export interface Table {
  cells: string[][]
  align: Align[]
  header: boolean
}

export const MAX_ROWS = 100
export const MAX_COLS = 20

export const cols = (t: Table) => t.align.length
export const rows = (t: Table) => t.cells.length

export function makeTable(r: number, c: number): Table {
  return { cells: Array.from({ length: r }, () => Array<string>(c).fill('')), align: Array<Align>(c).fill('l'), header: true }
}

/** Pad ragged rows, clamp to the limits. truncated tells the UI to show a message. */
export function fit(cells: string[][], align: Align[] = [], header = true): { table: Table; truncated: boolean } {
  const truncated = cells.length > MAX_ROWS || cells.some((r) => r.length > MAX_COLS)
  const rs = cells.slice(0, MAX_ROWS)
  const n = Math.max(1, Math.min(MAX_COLS, Math.max(0, ...rs.map((r) => r.length))))
  const out = rs.map((r) => Array.from({ length: n }, (_, i) => r[i] ?? ''))
  if (!out.length) out.push(Array<string>(n).fill(''))
  return { table: { cells: out, align: Array.from({ length: n }, (_, i) => align[i] ?? 'l'), header }, truncated }
}

/* ---------- import ---------- */

/** Quote-aware delimited text reader (RFC 4180 style, newlines allowed inside quotes). */
export function parseDelimited(text: string, delim: string): string[][] {
  const out: string[][] = []
  let row: string[] = []
  let cur = ''
  let q = false
  const src = text.replace(/\r\n?/g, '\n')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (q) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cur += '"'
          i++
        } else q = false
      } else cur += c
    } else if (c === '"' && cur === '') q = true
    else if (c === delim) {
      row.push(cur)
      cur = ''
    } else if (c === '\n') {
      row.push(cur)
      out.push(row)
      row = []
      cur = ''
    } else cur += c
  }
  if (cur !== '' || row.length) {
    row.push(cur)
    out.push(row)
  }
  return out
}

function splitPipes(line: string): string[] {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
  const cells: string[] = []
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') {
      cur += '|'
      i++
    } else if (s[i] === '|') {
      cells.push(cur.trim())
      cur = ''
    } else cur += s[i]
  }
  cells.push(cur.trim())
  return cells
}

const isSepCell = (c: string) => /^:?-+:?$/.test(c.trim())

export function looksLikeMarkdownTable(text: string): boolean {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  return lines.length >= 2 && lines[0].includes('|') && splitPipes(lines[1]).every(isSepCell)
}

/** Reads a Markdown, TSV or CSV table. Alignment and header come from Markdown when present. */
export function parseTable(text: string): { table: Table; truncated: boolean } {
  const src = text.replace(/^\uFEFF/, '')
  if (looksLikeMarkdownTable(src)) {
    const lines = src.split(/\r?\n/).filter((l) => l.trim())
    const sep = splitPipes(lines[1])
    const align: Align[] = sep.map((c) => {
      const s = c.trim()
      return s.startsWith(':') && s.endsWith(':') ? 'c' : s.endsWith(':') ? 'r' : 'l'
    })
    const body = [lines[0], ...lines.slice(2)].map((l) => splitPipes(l).map((c) => c.replace(/<br\s*\/?>/gi, '\n')))
    return fit(body, align, true)
  }
  const delim = src.includes('\t') ? '\t' : src.includes(',') ? ',' : src.includes(';') ? ';' : '\t'
  const rs = parseDelimited(src, delim)
  while (rs.length > 1 && rs[rs.length - 1].every((c) => c === '')) rs.pop()
  return fit(rs, [], true)
}

/* ---------- editing ---------- */

const clone = (t: Table): Table => ({ cells: t.cells.map((r) => [...r]), align: [...t.align], header: t.header })

export function setCell(t: Table, r: number, c: number, v: string): Table {
  const n = clone(t)
  if (n.cells[r]) n.cells[r][c] = v
  return n
}

export function addRow(t: Table, at: number): Table | null {
  if (rows(t) >= MAX_ROWS) return null
  const n = clone(t)
  n.cells.splice(at, 0, Array<string>(cols(t)).fill(''))
  return n
}

export function removeRow(t: Table, at: number): Table {
  if (rows(t) <= 1) return t
  const n = clone(t)
  n.cells.splice(at, 1)
  return n
}

export function moveRow(t: Table, at: number, dir: -1 | 1): Table {
  const to = at + dir
  if (to < 0 || to >= rows(t)) return t
  const n = clone(t)
  ;[n.cells[at], n.cells[to]] = [n.cells[to], n.cells[at]]
  return n
}

export function addCol(t: Table, at: number): Table | null {
  if (cols(t) >= MAX_COLS) return null
  const n = clone(t)
  n.cells.forEach((r) => r.splice(at, 0, ''))
  n.align.splice(at, 0, 'l')
  return n
}

export function removeCol(t: Table, at: number): Table {
  if (cols(t) <= 1) return t
  const n = clone(t)
  n.cells.forEach((r) => r.splice(at, 1))
  n.align.splice(at, 1)
  return n
}

export function moveCol(t: Table, at: number, dir: -1 | 1): Table {
  const to = at + dir
  if (to < 0 || to >= cols(t)) return t
  const n = clone(t)
  n.cells.forEach((r) => ([r[at], r[to]] = [r[to], r[at]]))
  ;[n.align[at], n.align[to]] = [n.align[to], n.align[at]]
  return n
}

/** Paste multi-cell text into the grid starting at (r, c). Returns null when the text is a single value (let the input handle it). */
export function pasteAt(t: Table, r: number, c: number, text: string): { table: Table; truncated: boolean } | null {
  if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return null
  const grid = parseDelimited(text.replace(/\r?\n$/, ''), '\t')
  const n = clone(t)
  let truncated = false
  grid.forEach((line, i) => {
    const rr = r + i
    if (rr >= MAX_ROWS) return void (truncated = true)
    while (n.cells.length <= rr) n.cells.push(Array<string>(cols(n)).fill(''))
    line.forEach((v, j) => {
      const cc = c + j
      if (cc >= MAX_COLS) return void (truncated = true)
      while (cols(n) <= cc) {
        n.cells.forEach((row) => row.push(''))
        n.align.push('l')
      }
      n.cells[rr][cc] = v
    })
  })
  return { table: n, truncated }
}

/* ---------- export ---------- */

const flat = (s: string) => s.replace(/\r?\n/g, ' ')
const widthOf = (t: Table, c: number, min: number, f: (s: string) => string) => Math.max(min, ...t.cells.map((r) => [...f(r[c])].length))

function pad(s: string, w: number, a: Align) {
  const gap = Math.max(0, w - [...s].length)
  if (a === 'r') return ' '.repeat(gap) + s
  if (a === 'c') return ' '.repeat(Math.floor(gap / 2)) + s + ' '.repeat(Math.ceil(gap / 2))
  return s + ' '.repeat(gap)
}

const mdCell = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')

export function toMarkdown(t: Table): string {
  const n = cols(t)
  const w = Array.from({ length: n }, (_, c) => widthOf(t, c, 3, mdCell))
  const line = (r: string[]) => `| ${r.map((v, c) => pad(mdCell(v), w[c], t.align[c])).join(' | ')} |`
  const sep = `| ${w.map((x, c) => (t.align[c] === 'c' ? `:${'-'.repeat(x - 2)}:` : t.align[c] === 'r' ? `${'-'.repeat(x - 1)}:` : '-'.repeat(x))).join(' | ')} |`
  const head = t.header ? t.cells[0] : Array<string>(n).fill('')
  const body = t.header ? t.cells.slice(1) : t.cells
  return [line(head), sep, ...body.map(line)].join('\n')
}

export function toAscii(t: Table): string {
  const n = cols(t)
  const w = Array.from({ length: n }, (_, c) => widthOf(t, c, 1, flat))
  const rule = `+${w.map((x) => '-'.repeat(x + 2)).join('+')}+`
  const line = (r: string[]) => `| ${r.map((v, c) => pad(flat(v), w[c], t.align[c])).join(' | ')} |`
  const out = [rule]
  t.cells.forEach((r, i) => {
    out.push(line(r))
    if (i === 0 && t.header && rows(t) > 1) out.push(rule.replace(/-/g, '='))
  })
  out.push(rule)
  return out.join('\n')
}

export const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function toHtml(t: Table): string {
  const al = (c: number) => (t.align[c] === 'c' ? ' style="text-align:center"' : t.align[c] === 'r' ? ' style="text-align:right"' : '')
  const tr = (r: string[], tag: string) => `    <tr>\n${r.map((v, c) => `      <${tag}${al(c)}>${escHtml(v).replace(/\r?\n/g, '<br>')}</${tag}>`).join('\n')}\n    </tr>`
  const head = t.header ? `  <thead>\n${tr(t.cells[0], 'th')}\n  </thead>\n` : ''
  const body = (t.header ? t.cells.slice(1) : t.cells).map((r) => tr(r, 'td')).join('\n')
  return `<table>\n${head}${body ? `  <tbody>\n${body}\n  </tbody>\n` : ''}</table>`
}

const TEX: Record<string, string> = {
  '\\': '\\textbackslash{}', '&': '\\&', '%': '\\%', $: '\\$', '#': '\\#', _: '\\_', '{': '\\{', '}': '\\}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
}
export const texEsc = (s: string) => s.replace(/[\\&%$#_{}~^]/g, (m) => TEX[m]).replace(/\r?\n/g, ' ')

export function toLatex(t: Table): string {
  const spec = `|${t.align.join('|')}|`
  const line = (r: string[], bold: boolean) => `${r.map((v) => (bold && v ? `\\textbf{${texEsc(v)}}` : texEsc(v))).join(' & ')} \\\\`
  const body = t.cells.map((r, i) => `${line(r, t.header && i === 0)}\n\\hline`)
  return `\\begin{tabular}{${spec}}\n\\hline\n${body.join('\n')}\n\\end{tabular}`
}

const csvCell = (s: string) => (/[",\n\r]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
export const toCsv = (t: Table) => t.cells.map((r) => r.map(csvCell).join(',')).join('\n')

export type Format = 'markdown' | 'ascii' | 'html' | 'latex' | 'csv'
export const EXPORTERS: Record<Format, (t: Table) => string> = { markdown: toMarkdown, ascii: toAscii, html: toHtml, latex: toLatex, csv: toCsv }
