// Bank statement and invoice text to rows. Pure: no DOM, no pdfjs, runs in Node for checks.
// Input: text lines (one per visual line). A row starts with a date. Other lines continue the previous row's description.
// Money is kept in integer cents (1 rupiah = 100) so balance sums are exact.
// ponytail: amounts use Indonesian format only (1.250.000,00 or 1.250.000). Rows are assumed oldest first. Two-amount rows get their direction from the balance chain, not from column position. Add column-position mode when a real layout needs it.

export interface BankRow {
  line: number // 1-based line in the input text
  date: string | null // yyyy-mm-dd
  dateRaw: string
  description: string
  debit: number | null // cents, positive
  credit: number | null // cents, positive
  balance: number | null // cents, may be negative (overdraft)
  flags: string[]
}

export interface StatementResult {
  rows: BankRow[]
  skipped: number // lines before the first row
  mismatches: number // rows whose balance does not follow from the previous balance
}

export interface Amount { cents: number; neg: boolean; marker: 'DB' | 'CR' | null }

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8,
  sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12,
}

const DATE_START = /^(\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{1,2}\s+[A-Za-z]{3,}\.?\s+\d{4})(?=\s|$)/

/** dd/mm/yyyy, dd-mm-yyyy or "dd Mon yyyy" (English or Indonesian month). Returns yyyy-mm-dd or null when not a real date. */
export function parseDate(raw: string): string | null {
  const s = raw.trim()
  let y: number, m: number, d: number
  let r = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s)
  if (r) { d = +r[1]; m = +r[2]; y = +r[3] }
  else {
    r = /^(\d{1,2})\s+([A-Za-z]{3,})\.?\s+(\d{4})$/.exec(s)
    if (!r) return null
    m = MONTHS[r[2].slice(0, 3).toLowerCase()] ?? 0
    d = +r[1]
    y = +r[3]
  }
  if (!m) return null
  const check = new Date(Date.UTC(y, m - 1, d))
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** "1.250.000,00", "1.250.000", "-500,5" or "(500)" to cents. Returns null for anything else. */
export function parseAmount(token: string): Amount | null {
  let s = token.trim()
  const neg = s.startsWith('-') || (s.startsWith('(') && s.endsWith(')'))
  s = s.replace(/^[-+(]+/, '').replace(/\)+$/, '')
  const r = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(s)
  if (!r) return null
  const whole = Number(r[1].replace(/\./g, ''))
  const frac = r[2] ? Number(r[2].padEnd(2, '0')) : 0
  return { cents: whole * 100 + frac, neg, marker: null }
}

/** Cents to "1.250.000,00". Negative values keep a leading minus. */
export function formatId(cents: number): string {
  const [whole, frac] = (Math.abs(cents) / 100).toFixed(2).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${cents < 0 ? '-' : ''}${grouped},${frac}`
}

/** Cents to "1250000.00" for CSV, so spreadsheets read it as a number. */
export function formatCsvAmount(cents: number | null): string {
  return cents === null ? '' : (cents / 100).toFixed(2)
}

type Tok = { kind: 'amt'; amt: Amount } | { kind: 'mark'; v: 'DB' | 'CR' }

/** Split a line after its date into description and the trailing run of amounts and DB/CR markers. */
function splitTail(rest: string): { description: string; tail: Tok[] } {
  const toks = rest.replace(/(\d)\s*(DB|CR)\b/gi, '$1 $2').split(/\s+/).filter(Boolean)
  const tail: Tok[] = []
  let i = toks.length
  while (i > 0) {
    const t = toks[i - 1]
    if (/^(DB|CR)$/i.test(t)) tail.unshift({ kind: 'mark', v: t.toUpperCase() as 'DB' | 'CR' })
    else {
      const amt = parseAmount(t)
      if (!amt) break
      tail.unshift({ kind: 'amt', amt })
    }
    i--
  }
  return { description: toks.slice(0, i).join(' '), tail }
}

/** Each DB/CR marker attaches to the amount before it. A marker after the last amount belongs to the balance. */
function amounts(tail: Tok[]): Amount[] {
  const out: Amount[] = []
  for (const t of tail) {
    if (t.kind === 'amt') out.push({ ...t.amt })
    else if (out.length && !out[out.length - 1].marker) out[out.length - 1].marker = t.v
  }
  return out
}

function signedBalance(a: Amount): number {
  return a.neg || a.marker === 'DB' ? -a.cents : a.cents
}

/** Parse the whole statement. openingCents, when given, checks the first balance too. */
export function parseStatement(text: string, openingCents: number | null = null): StatementResult {
  const rows: BankRow[] = []
  const pending = new Map<BankRow, Amount>()
  let skipped = 0
  text.split(/\r?\n/).forEach((raw, idx) => {
    const line = raw.trim()
    if (!line) return
    const m = DATE_START.exec(line)
    const dateRaw = m?.[1] ?? ''
    const date = m ? parseDate(dateRaw) : null
    if (!m || !date) {
      const prev = rows[rows.length - 1]
      if (prev) prev.description = `${prev.description} ${line}`.trim()
      else skipped++
      return
    }
    const { description, tail } = splitTail(line.slice(m[0].length))
    const amts = amounts(tail)
    const row: BankRow = { line: idx + 1, date, dateRaw, description, debit: null, credit: null, balance: null, flags: [] }
    rows.push(row)
    if (amts.length >= 3) {
      // Three amounts read as debit, credit, balance in column order.
      row.debit = Math.abs(amts[0].cents)
      row.credit = Math.abs(amts[1].cents)
      row.balance = signedBalance(amts[2])
    } else if (amts.length === 2) {
      row.balance = signedBalance(amts[1])
      pending.set(row, amts[0])
    } else if (amts.length === 1) {
      const a = amts[0]
      if (a.marker === 'DB') row.debit = a.cents
      else if (a.marker === 'CR') row.credit = a.cents
      else row.flags.push('direction')
      row.flags.push('no balance')
    } else {
      row.flags.push('no amount')
    }
  })
  return { rows, skipped, mismatches: settle(rows, pending, openingCents) }
}

/** Set direction of two-amount rows from the balance chain, then flag rows that do not reconcile. Returns mismatch count. */
function settle(rows: BankRow[], pending: Map<BankRow, Amount>, openingCents: number | null): number {
  let prev: number | null = openingCents
  let mismatches = 0
  for (const row of rows) {
    const p = pending.get(row)
    if (p) {
      const amt = p.cents
      if (p.marker === 'DB') row.debit = amt
      else if (p.marker === 'CR') row.credit = amt
      else if (prev !== null && row.balance !== null && prev + amt === row.balance) row.credit = amt
      else if (prev !== null && row.balance !== null && prev - amt === row.balance) row.debit = amt
      else { row.debit = amt; row.flags.push('direction') }
    }
    if (row.balance === null) { prev = null; continue }
    if (prev !== null) {
      const expected = prev + (row.credit ?? 0) - (row.debit ?? 0)
      if (expected !== row.balance) { row.flags.push('balance mismatch'); mismatches++ }
    }
    prev = row.balance
  }
  return mismatches
}

/** CSV that opens in Excel: UTF-8 with BOM, plain decimal point, ISO dates. */
export function toBankCsv(rows: BankRow[]): string {
  const esc = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const head = ['date', 'description', 'debit', 'credit', 'balance'].join(',')
  const body = rows.map((r) => [
    r.date ?? r.dateRaw,
    esc(r.description),
    formatCsvAmount(r.debit),
    formatCsvAmount(r.credit),
    formatCsvAmount(r.balance),
  ].join(','))
  return '\uFEFF' + [head, ...body].join('\r\n') + '\r\n'
}
