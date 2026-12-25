import { parseIso } from './dates.ts'
import { toCsv } from './csv.ts'

export interface TimeEntry {
  date: string
  description: string
  /** hours in 0.1 steps, e.g. 1.5 */
  hours: number
}

export type InvoiceErr = 'rate' | 'hours' | 'empty' | 'pct' | 'date'

export interface InvoiceLine extends TimeEntry {
  amount: number
}

export type InvoiceResult =
  | { ok: false; error: InvoiceErr }
  | { ok: true; lines: InvoiceLine[]; hours: number; subtotal: number; ppn: number; total: number }

/** Hours must be a positive multiple of 0.1 and at most 24 per entry. */
export function validHours(h: number): boolean {
  if (!Number.isFinite(h) || h <= 0 || h > 24) return false
  return Math.abs(h * 10 - Math.round(h * 10)) < 1e-9
}

/** Money in whole rupiah. Amounts are computed in tenths of an hour to avoid float drift. */
export function computeInvoice(entries: TimeEntry[], rate: number, ppnOn: boolean, ppnPct: number): InvoiceResult {
  if (!Number.isFinite(rate) || rate < 0) return { ok: false, error: 'rate' }
  if (!Number.isFinite(ppnPct) || ppnPct < 0 || ppnPct > 100) return { ok: false, error: 'pct' }
  if (entries.length === 0) return { ok: false, error: 'empty' }
  const lines: InvoiceLine[] = []
  let tenths = 0
  for (const e of entries) {
    if (!validHours(e.hours)) return { ok: false, error: 'hours' }
    if (!parseIso(e.date)) return { ok: false, error: 'date' }
    const t = Math.round(e.hours * 10)
    tenths += t
    lines.push({ ...e, amount: Math.round((t * rate) / 10) })
  }
  const subtotal = lines.reduce((s, l) => s + l.amount, 0)
  const ppn = ppnOn ? Math.round((subtotal * ppnPct) / 100) : 0
  return { ok: true, lines, hours: tenths / 10, subtotal, ppn, total: subtotal + ppn }
}

export function invoiceCsv(lines: InvoiceLine[]): string {
  return toCsv(['date', 'description', 'hours', 'amount_idr'], lines.map((l) => [l.date, l.description, l.hours, l.amount]))
}

export function invoiceText(r: Extract<InvoiceResult, { ok: true }>, ppnPct: number, ppnOn: boolean): string {
  const rp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`
  const out = r.lines.map((l) => `${l.date}  ${l.hours.toFixed(1)} jam  ${l.description}  ${rp(l.amount)}`)
  out.push(`Subtotal: ${rp(r.subtotal)}`)
  if (ppnOn) out.push(`PPN ${ppnPct}%: ${rp(r.ppn)}`)
  out.push(`Total: ${rp(r.total)}`)
  return out.join('\n')
}
