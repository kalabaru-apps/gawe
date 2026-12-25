// Number helpers for finance tools. Pure, no DOM.

/** Parse typed money or numbers. Accepts 1.500.000 / 1,5 / 1,000,000 / 2.5. Returns null when empty or invalid. */
export function parseNum(input: string): number | null {
  let t = input.trim().replace(/\s/g, '')
  if (!t) return null
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '')
  else if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  else t = t.replace(',', '.')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Indonesian grouping (1.234.567,5). Display only; keep full precision in copy/export. */
export function fmtN(n: number, digits = 2): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: digits }).format(n)
}

export function fmtRp(n: number): string {
  return `Rp ${fmtN(n, 0)}`
}

export function fmtPct(rate: number, digits = 2): string {
  return `${fmtN(rate * 100, digits)}%`
}
