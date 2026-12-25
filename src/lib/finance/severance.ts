// THR, pesangon, penghargaan masa kerja and uang penggantian hak (PP 35/2021, PP 36/2021).
// Tables live in src/data/labour-id.ts (draft, verify).
// ponytail: pesangon and penghargaan use full years only; months of service are used for THR only. Add month-level rules when a reviewer asks.
import { data } from '../../data/labour-id.ts'
import type { MonthsByYears } from '../../data/labour-id.ts'

const T = data.values

/** Last row whose fromYear is at or below the given full years. Zero if none. */
export function lookupMonths(table: MonthsByYears[], years: number): number {
  let months = 0
  for (const row of table) if (years >= row.fromYear) months = row.months
  return months
}

/** THR: one full wage at 12 months or more, otherwise wage x months / 12. */
export function thrAmount(wage: number, serviceMonths: number): number {
  return serviceMonths >= T.thrFullMonths ? wage : (wage * serviceMonths) / T.thrFullMonths
}

export interface SeveranceInput { wage: number; years: number; months: number; other: number }
export interface SeveranceOut {
  serviceMonths: number
  thr: number
  pesangonMonths: number
  pesangon: number
  penghargaanMonths: number
  penghargaan: number
  uph: number
  other: number
  /** Pesangon + penghargaan + UPH + other (THR excluded) */
  total: number
}

export function severance(inp: SeveranceInput): SeveranceOut {
  const serviceMonths = inp.years * 12 + inp.months
  const pesangonMonths = lookupMonths(T.pesangon, inp.years)
  const penghargaanMonths = lookupMonths(T.penghargaan, inp.years)
  const pesangon = inp.wage * pesangonMonths
  const penghargaan = inp.wage * penghargaanMonths
  const uph = (pesangon + penghargaan) * T.uphPct
  const total = pesangon + penghargaan + uph + inp.other
  return {
    serviceMonths,
    thr: thrAmount(inp.wage, serviceMonths),
    pesangonMonths,
    pesangon,
    penghargaanMonths,
    penghargaan,
    uph,
    other: inp.other,
    total,
  }
}
