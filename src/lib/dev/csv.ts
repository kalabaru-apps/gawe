/** CSV cell escaping for exports. Cells that start with = + - @ or a tab are prefixed with ' so spreadsheets do not run them as formulas. */
export type Cell = string | number | boolean

export function csvCell(v: Cell): string {
  const raw = String(v)
  const s = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function csvText(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')
}
