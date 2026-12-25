// Offline currency math. Rates are user-entered: units of currency per 1 unit of the table's base.
export interface Cur { code: string; en: string; id: string; dp: number }

export const DEFAULT_CURRENCIES: Cur[] = [
  { code: 'USD', en: 'US Dollar', id: 'Dolar AS', dp: 2 }, { code: 'EUR', en: 'Euro', id: 'Euro', dp: 2 },
  { code: 'GBP', en: 'Pound Sterling', id: 'Pound Sterling', dp: 2 }, { code: 'JPY', en: 'Japanese Yen', id: 'Yen Jepang', dp: 0 },
  { code: 'IDR', en: 'Indonesian Rupiah', id: 'Rupiah', dp: 0 }, { code: 'SGD', en: 'Singapore Dollar', id: 'Dolar Singapura', dp: 2 },
  { code: 'MYR', en: 'Malaysian Ringgit', id: 'Ringgit Malaysia', dp: 2 }, { code: 'AUD', en: 'Australian Dollar', id: 'Dolar Australia', dp: 2 },
  { code: 'CNY', en: 'Chinese Yuan', id: 'Yuan Tiongkok', dp: 2 }, { code: 'KRW', en: 'South Korean Won', id: 'Won Korea Selatan', dp: 0 },
  { code: 'INR', en: 'Indian Rupee', id: 'Rupee India', dp: 2 }, { code: 'THB', en: 'Thai Baht', id: 'Baht Thailand', dp: 2 },
  { code: 'CHF', en: 'Swiss Franc', id: 'Franc Swiss', dp: 2 }, { code: 'CAD', en: 'Canadian Dollar', id: 'Dolar Kanada', dp: 2 },
  { code: 'HKD', en: 'Hong Kong Dollar', id: 'Dolar Hong Kong', dp: 2 }, { code: 'NZD', en: 'New Zealand Dollar', id: 'Dolar Selandia Baru', dp: 2 },
  { code: 'SAR', en: 'Saudi Riyal', id: 'Riyal Saudi', dp: 2 }, { code: 'AED', en: 'UAE Dirham', id: 'Dirham UEA', dp: 2 },
]

/** rates: code -> units per 1 base (any consistent base). Cross rate from -> to. */
export function convert(amount: number, from: string, to: string, rates: Record<string, number>): number | null {
  const a = rates[from], b = rates[to]
  if (!Number.isFinite(amount) || !(a > 0) || !(b > 0)) return null
  return (amount / a) * b
}

/** Re-express the table so `base` has rate 1. */
export function rebase(rates: Record<string, number>, base: string): Record<string, number> {
  const k = rates[base]
  if (!(k > 0)) return rates
  return Object.fromEntries(Object.entries(rates).map(([c, r]) => [c, r / k]))
}

export function decimalsFor(code: string, list: Cur[] = DEFAULT_CURRENCIES): number {
  return list.find((c) => c.code === code)?.dp ?? 2
}

export function formatMoney(n: number, code: string, list: Cur[] = DEFAULT_CURRENCIES): string {
  const dp = decimalsFor(code, list)
  const r = Math.round(n * 10 ** dp) / 10 ** dp
  return r.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })
}

/** Accepts "USD,1" / "IDR 16000" / "EUR=0.9" lines, or JSON {"USD":1} / [{"code":"USD","rate":1}]. */
export function parseRates(text: string): { rates: Record<string, number>; errors: string[] } {
  const rates: Record<string, number> = {}
  const errors: string[] = []
  const put = (c: unknown, v: unknown, where: string) => {
    const code = String(c).trim().toUpperCase()
    const n = typeof v === 'number' ? v : Number(String(v).trim().replace(/,/g, ''))
    if (/^[A-Z]{3}$/.test(code) && Number.isFinite(n) && n > 0) rates[code] = n
    else errors.push(where)
  }
  const t = text.trim()
  if (t.startsWith('{') || t.startsWith('[')) {
    try {
      const j = JSON.parse(t)
      if (Array.isArray(j)) j.forEach((o, i) => put(o?.code, o?.rate, `#${i + 1}`))
      else if (j && typeof j === 'object') Object.entries(j).forEach(([c, v]) => put(c, v, c))
      else errors.push('JSON')
    } catch { errors.push('JSON') }
    return { rates, errors }
  }
  t.split(/\r?\n/).forEach((line, i) => {
    const s = line.trim()
    if (!s) return
    const m = s.split(/[,;=\t ]+/)
    if (m.length === 2) put(m[0], m[1], `line ${i + 1}`)
    else errors.push(`line ${i + 1}`)
  })
  return { rates, errors }
}

export function ratesToCsv(rates: Record<string, number>): string {
  return Object.entries(rates).map(([c, r]) => `${c},${r}`).join('\n')
}
