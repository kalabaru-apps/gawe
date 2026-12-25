// RFC 4180 style CSV read/write. Pure, no DOM. Export always uses comma + CRLF.

/** Pick the most common delimiter on the first line (Excel in ID locales uses ';'). */
export function detectDelim(firstLine: string): string {
  let best = ','
  let bestN = 0
  for (const d of [',', ';', '\t']) {
    const n = firstLine.split(d).length - 1
    if (n > bestN) { best = d; bestN = n }
  }
  return best
}

export function parseCsv(text: string, delim?: string): string[][] {
  const d = delim ?? detectDelim(text.split(/\r?\n/)[0] ?? '')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++ } else quoted = false
      } else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === d) { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

/** Quote when needed; neutralise spreadsheet formula injection (=, +, @, leading tab/CR, and '-' not followed by a digit). */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v)
  if (/^[=+@\t\r]/.test(s) || /^-(?!\d)/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
