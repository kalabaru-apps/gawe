/** Invoice math in integer minor units (cents). No React, no DOM. */

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'IDR', 'JPY', 'SGD', 'AUD', 'CAD', 'INR', 'MYR']

export interface Line { desc: string; qty: string; price: string; tax: string }
export interface Discount { type: 'percent' | 'fixed'; value: string }
export interface Totals {
  lineTotals: number[]
  subtotal: number
  discount: number
  tax: number
  shipping: number
  total: number
  paid: number
  balance: number
}

export function decimals(cur: string): number {
  return cur === 'JPY' || cur === 'IDR' ? 0 : 2
}

/** Round half up (away from zero for negatives is not needed: amounts are non-negative). */
export function roundHalfUp(x: number): number {
  return Math.floor(x + 0.5 + 1e-9)
}

/** Parse "12.5" or "1,250.50" to a non-negative number, or null when invalid or empty. */
export function parseNum(s: string): number | null {
  const t = String(s ?? '').trim().replace(/,/g, '')
  if (t === '' || !/^\d*\.?\d*$/.test(t) || t === '.') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Decimal text to minor units, avoiding float drift by scaling the digits as text. */
export function toMinor(s: string, cur: string): number | null {
  const n = parseNum(s)
  if (n === null) return null
  const d = decimals(cur)
  const [int, frac = ''] = String(s).trim().replace(/,/g, '').split('.')
  const digits = (frac + '0'.repeat(d)).slice(0, d)
  const next = frac.charAt(d)
  let minor = Number((int || '0') + digits)
  if (next && Number(next) >= 5) minor += 1
  return Number.isFinite(minor) ? minor : null
}

export function formatMoney(minor: number, cur: string): string {
  const d = decimals(cur)
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, minimumFractionDigits: d, maximumFractionDigits: d }).format(minor / 10 ** d)
  } catch {
    return `${cur} ${(minor / 10 ** d).toFixed(d)}`
  }
}

export function lineAmount(l: Line, cur: string): number {
  const q = parseNum(l.qty)
  const p = toMinor(l.price, cur)
  if (q === null || p === null) return 0
  return roundHalfUp(q * p)
}

/** Split `amount` across `weights` so the parts sum exactly (largest remainder). */
export function allocate(amount: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (sum <= 0 || amount <= 0) return weights.map(() => 0)
  const raw = weights.map((w) => (amount * w) / sum)
  const out = raw.map(Math.floor)
  let left = amount - out.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f)
  for (let k = 0; left > 0 && k < order.length; k++, left--) out[order[k].i] += 1
  return out
}

/**
 * Order: line totals, discount spread proportionally over all lines, then tax on each discounted line
 * (line rate, else default rate), then shipping. Tax is rounded per line.
 */
export function computeTotals(o: { lines: Line[]; currency: string; discount: Discount; taxRate: string; shipping: string; paid: string }): Totals {
  const cur = o.currency
  const lineTotals = o.lines.map((l) => lineAmount(l, cur))
  const subtotal = lineTotals.reduce((a, b) => a + b, 0)
  const dv = parseNum(o.discount.value) ?? 0
  let discount = o.discount.type === 'percent' ? roundHalfUp((subtotal * Math.min(dv, 100)) / 100) : (toMinor(o.discount.value, cur) ?? 0)
  discount = Math.min(Math.max(discount, 0), subtotal)
  const shares = allocate(discount, lineTotals)
  const defRate = parseNum(o.taxRate) ?? 0
  let tax = 0
  o.lines.forEach((l, i) => {
    const rate = l.tax.trim() === '' ? defRate : (parseNum(l.tax) ?? defRate)
    tax += roundHalfUp(((lineTotals[i] - shares[i]) * rate) / 100)
  })
  const shipping = toMinor(o.shipping, cur) ?? 0
  const paid = toMinor(o.paid, cur) ?? 0
  const total = subtotal - discount + tax + shipping
  return { lineTotals, subtotal, discount, tax, shipping, total, paid, balance: total - paid }
}

/** "INV-2026-001" from the issue date year and a counter. */
export function suggestNumber(dateISO: string, counter: number, receipt = false): string {
  const y = /^\d{4}/.test(dateISO) ? dateISO.slice(0, 4) : String(new Date().getFullYear())
  return `${receipt ? 'REC' : 'INV'}-${y}-${String(Math.max(1, Math.floor(counter))).padStart(3, '0')}`
}

export function addDays(dateISO: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO)
  if (!m) return ''
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + days))
  return d.toISOString().slice(0, 10)
}

/** Quote a CSV cell; neutralise spreadsheet formulas in text. */
export function csvCell(v: string | number, text = true): string {
  let s = String(v)
  if (text && /^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function linesToCsv(lines: Line[], cur: string): string {
  const d = decimals(cur)
  const rows = [['Description', 'Quantity', 'Unit price', 'Tax %', 'Line total'].join(',')]
  for (const l of lines) {
    const amt = lineAmount(l, cur) / 10 ** d
    rows.push([csvCell(l.desc), csvCell(l.qty, false), csvCell(l.price, false), csvCell(l.tax, false), amt.toFixed(d)].join(','))
  }
  return rows.join('\r\n') + '\r\n'
}
