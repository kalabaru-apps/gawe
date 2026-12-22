// Appliance kWh cost, CO2, and EV charge time. Rough guide: real bills use metered kWh and tiered tariffs.

export const DEFAULT_TARIFF = 0.15 // per kWh, any currency
export const DEFAULT_GRID_KG = 0.7 // kg CO2 per kWh, varies a lot by grid

export interface Appliance {
  name: string
  watts: number
  hours: number // per day
  days: number // per month
}

export interface ApplianceLine {
  name: string
  kwh: number
  cost: number
  co2: number
}

export function applianceLines(items: Appliance[], tariff: number, gridKg: number): { lines: ApplianceLine[]; total: ApplianceLine } {
  const lines = items.map((a) => {
    const kwh = (Math.max(0, a.watts) * Math.max(0, a.hours) * Math.max(0, a.days)) / 1000
    return { name: a.name, kwh, cost: kwh * tariff, co2: kwh * gridKg }
  })
  const total = lines.reduce<ApplianceLine>(
    (t, l) => ({ name: 'Total', kwh: t.kwh + l.kwh, cost: t.cost + l.cost, co2: t.co2 + l.co2 }),
    { name: 'Total', kwh: 0, cost: 0, co2: 0 },
  )
  return { lines, total }
}

// Typical charger power. Real output depends on the car's onboard charger.
export const CHARGERS = [
  { id: 'L1', label: 'Level 1', kw: 1.4 },
  { id: 'L2', label: 'Level 2', kw: 7.4 },
  { id: 'DC', label: 'DC fast', kw: 50 },
] as const

export interface EvParams {
  batteryKwh: number
  startPct: number
  targetPct: number
  chargerKw: number
  efficiency: number // 0..1
  tariff: number
}

export type EvResult = { error: string } | { kwhNeeded: number; hours: number; cost: number }

// Time = kWh needed / (kW x efficiency). Cost uses battery kWh, not wall kWh.
// ponytail: flat power, no taper near full (charging slows above ~80%), add a charge curve when accuracy matters.
export function evCharge(p: EvParams): EvResult {
  if (!(p.batteryKwh > 0)) return { error: 'Battery size must be above 0 kWh.' }
  if (!(p.startPct >= 0 && p.targetPct <= 100 && p.startPct < p.targetPct)) {
    return { error: 'Target must be above start, both between 0 and 100 %.' }
  }
  if (!(p.chargerKw > 0)) return { error: 'Charger power must be above 0 kW.' }
  if (!(p.efficiency > 0 && p.efficiency <= 1)) return { error: 'Efficiency must be between 0 and 1.' }
  const kwhNeeded = (p.batteryKwh * (p.targetPct - p.startPct)) / 100
  return {
    kwhNeeded,
    hours: kwhNeeded / (p.chargerKw * p.efficiency),
    cost: kwhNeeded * p.tariff,
  }
}

/** Hours as "2 h 15 min". */
export function formatHM(hours: number): string {
  const mins = Math.round(hours * 60)
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return h ? `${h} h ${m} min` : `${m} min`
}
