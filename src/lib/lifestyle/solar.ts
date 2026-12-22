// Off-grid PV + battery sizing. Rule-of-thumb math. Rough guide, verify with an installer.

export interface Load {
  name: string
  watts: number
  hours: number // hours per day
}

export interface SolarParams {
  sunHours: number // peak sun hours per day
  derate: number // system losses, 0..1
  autonomy: number // days of battery autonomy
  batteryV: number // 12, 24 or 48
  dod: number // usable depth of discharge, 0..1 (LiFePO4 ~0.8)
  invEff: number // inverter efficiency, 0..1
}

export interface SolarResult {
  dailyWh: number
  totalW: number
  pvW: number
  mpptA: number
  inverterVA: number
  batteryAh: number
}

export function validateSolar(p: SolarParams): string | null {
  if (!(p.sunHours > 0)) return 'Peak sun hours must be above 0.'
  if (!(p.derate > 0 && p.derate <= 1)) return 'System derate must be between 0 and 1.'
  if (!(p.autonomy > 0)) return 'Days of autonomy must be above 0.'
  if (!(p.batteryV > 0)) return 'Battery voltage must be above 0.'
  if (!(p.dod > 0 && p.dod <= 1)) return 'Depth of discharge must be between 0 and 1.'
  if (!(p.invEff > 0 && p.invEff <= 1)) return 'Inverter efficiency must be between 0 and 1.'
  return null
}

// Assumes validateSolar passed. Bad load rows count as 0.
// ponytail: no string/MPPT voltage window, surge rating or temperature derate, add a real design tool when needed.
export function sizeSolar(loads: Load[], p: SolarParams): SolarResult {
  const w = (l: Load) => Math.max(0, l.watts) || 0
  const h = (l: Load) => Math.max(0, l.hours) || 0
  const dailyWh = loads.reduce((s, l) => s + w(l) * h(l), 0)
  const totalW = loads.reduce((s, l) => s + w(l), 0)
  const pvW = dailyWh / (p.sunHours * p.derate)
  return {
    dailyWh,
    totalW,
    pvW,
    mpptA: (pvW / p.batteryV) * 1.25,
    inverterVA: (totalW * 1.25) / p.invEff,
    batteryAh: (dailyWh * p.autonomy) / (p.batteryV * p.dod * p.invEff),
  }
}
