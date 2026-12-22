// Fuel and EV economy from logs, plus service due math. All distances stored in km.

export const KM_PER_MI = 1.609344
export const L_PER_GAL = 3.785411784 // US gallon

export interface Fill {
  id: string
  date: string
  odoKm: number
  fuelL: number // NaN when missing
}

export interface Charge {
  id: string
  date: string
  odoKm: number
  kWh: number // NaN when missing
}

export interface FuelRow { from: string; to: string; km: number; l100: number; mpgUs: number; kmpl: number }
export interface EvRow { from: string; to: string; km: number; whKm: number }

export type Unit = 'km' | 'mi'

export const toKm = (v: number, unit: Unit) => (unit === 'mi' ? v * KM_PER_MI : v)
export const fromKm = (km: number, unit: Unit) => (unit === 'mi' ? km / KM_PER_MI : km)

function fuelRow(from: string, to: string, km: number, litres: number): FuelRow {
  return {
    from,
    to,
    km,
    l100: (litres / km) * 100,
    mpgUs: (km / KM_PER_MI) / (litres / L_PER_GAL),
    kmpl: km / litres,
  }
}

// Pairs are consecutive entries in the order the user added them. A bad entry breaks both pairs next to it.
export function fuelEconomy(fills: Fill[]): { rows: FuelRow[]; warnings: string[]; avg: FuelRow | null } {
  const rows: FuelRow[] = []
  const warnings: string[] = []
  for (let i = 1; i < fills.length; i++) {
    const a = fills[i - 1]
    const b = fills[i]
    const bad = [a, b].find((x) => !Number.isFinite(x.odoKm) || !Number.isFinite(x.fuelL) || x.fuelL <= 0)
    if (bad) {
      warnings.push(`Fill-up on ${bad.date || 'unknown date'} is missing odometer or fuel; skipped.`)
      continue
    }
    const km = b.odoKm - a.odoKm
    if (km <= 0) {
      warnings.push(`Fill-up on ${b.date || 'unknown date'}: odometer did not go up; skipped.`)
      continue
    }
    rows.push(fuelRow(a.date, b.date, km, b.fuelL))
  }
  const km = rows.reduce((s, r) => s + r.km, 0)
  const litres = rows.reduce((s, r) => s + (r.km * r.l100) / 100, 0)
  // ponytail: assumes each fill-up is a full tank; partial fills skew the result, add a full-tank flag when needed.
  return { rows, warnings, avg: km > 0 ? fuelRow('', '', km, litres) : null }
}

export function evEconomy(charges: Charge[]): { rows: EvRow[]; warnings: string[]; avgWhKm: number | null } {
  const rows: EvRow[] = []
  const warnings: string[] = []
  for (let i = 1; i < charges.length; i++) {
    const a = charges[i - 1]
    const b = charges[i]
    const bad = [a, b].find((x) => !Number.isFinite(x.odoKm) || !Number.isFinite(x.kWh) || x.kWh <= 0)
    if (bad) {
      warnings.push(`Charge on ${bad.date || 'unknown date'} is missing odometer or kWh; skipped.`)
      continue
    }
    const km = b.odoKm - a.odoKm
    if (km <= 0) {
      warnings.push(`Charge on ${b.date || 'unknown date'}: odometer did not go up; skipped.`)
      continue
    }
    rows.push({ from: a.date, to: b.date, km, whKm: (b.kWh * 1000) / km })
  }
  const km = rows.reduce((s, r) => s + r.km, 0)
  const wh = rows.reduce((s, r) => s + (r.km * r.whKm), 0)
  return { rows, warnings, avgWhKm: km > 0 ? wh / km : null }
}

export interface ServiceItem {
  id: string
  name: string
  intervalKm: number
  lastOdoKm: number
}

export function serviceDue(item: ServiceItem, currentKm: number): { dueKm: number; remainingKm: number; overdue: boolean } {
  const dueKm = item.lastOdoKm + item.intervalKm
  const remainingKm = dueKm - currentKm
  return { dueKm, remainingKm, overdue: remainingKm < 0 }
}
