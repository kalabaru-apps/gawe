// Depreciation schedules. Pure maths.

export type Method = 'sl' | 'db' | 'ddb' | 'syd' | 'uop'
export type Convention = 'full' | 'half' | 'month'

export interface DepInput {
  method: Method
  cost: number
  salvage: number
  life: number // whole years
  startMonth?: number // 1-12, used by 'month'
  convention?: Convention
  rate?: number // 'db': fraction per year, e.g. 0.25
  factor?: number // 'ddb': default 2
  totalUnits?: number // 'uop'
  units?: number[] // 'uop': units per period
}

export interface DepRow { period: number; open: number; expense: number; accum: number; close: number }
export interface DepResult { rows: DepRow[]; error?: string }

/** Fractions of a year covered by each period under the convention. */
export function periodFractions(life: number, conv: Convention, startMonth = 1): number[] {
  if (conv === 'full') return Array.from({ length: life }, () => 1)
  const f0 = conv === 'half' ? 0.5 : (13 - Math.min(12, Math.max(1, startMonth))) / 12
  if (f0 >= 1) return Array.from({ length: life }, () => 1)
  return [f0, ...Array.from({ length: life - 1 }, () => 1), 1 - f0]
}

export function schedule(i: DepInput): DepResult {
  const { cost, salvage, life } = i
  if (!(cost > 0) || !Number.isFinite(cost)) return { rows: [], error: 'cost' }
  if (!(salvage >= 0) || salvage >= cost) return { rows: [], error: 'salvage' }
  if (!Number.isInteger(life) || life < 1 || life > 100) return { rows: [], error: 'life' }
  const base = cost - salvage
  let amounts: number[]
  if (i.method === 'uop') {
    const tot = i.totalUnits ?? 0
    if (!(tot > 0)) return { rows: [], error: 'units' }
    const u = i.units ?? []
    amounts = []
    let used = 0
    for (const x of u) {
      const take = Math.max(0, Math.min(x, tot - used))
      amounts.push((base * take) / tot)
      used += take
    }
  } else {
    // annual depreciation per "depreciation year", then spread over periods by the convention
    const D: number[] = []
    let bv = cost
    for (let n = 1; n <= life; n++) {
      let d: number
      if (i.method === 'sl') d = base / life
      else if (i.method === 'syd') d = (base * (life - n + 1)) / ((life * (life + 1)) / 2)
      else if (i.method === 'db') d = bv * (i.rate ?? 0)
      else d = Math.max((bv * (i.factor ?? 2)) / life, (bv - salvage) / (life - n + 1))
      d = Math.max(0, Math.min(d, bv - salvage))
      D.push(d)
      bv -= d
    }
    const f = periodFractions(life, i.convention ?? 'full', i.startMonth)
    const f0 = f[0]
    amounts = f.map((_, k) => f0 * (D[k] ?? 0) + (f0 < 1 ? (1 - f0) * (D[k - 1] ?? 0) : 0))
  }
  const rows: DepRow[] = []
  let accum = 0
  amounts.forEach((e, k) => {
    const open = cost - accum
    accum += e
    rows.push({ period: k + 1, open, expense: e, accum, close: cost - accum })
  })
  return { rows }
}

const q = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(6).replace(/0+$/, '').replace(/\.$/, ''))
export function toCsv(rows: DepRow[], firstYear?: number): string {
  const out = ['period,open_book_value,expense,accumulated,closing_book_value']
  for (const r of rows) out.push([firstYear ? firstYear + r.period - 1 : r.period, q(r.open), q(r.expense), q(r.accum), q(r.close)].join(','))
  return out.join('\r\n') + '\r\n'
}
