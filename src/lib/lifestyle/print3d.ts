// 3D print spool and job cost math. Rough guide: PLA, 1.75 mm filament.

export const PLA_DENSITY = 1.24 // g/cm3
const RADIUS_CM = 0.0875 // 1.75 mm filament
export const FLOW_WARN_MM3S = 15 // rough guide for typical hotends

/** Filament length in metres from mass in grams. length cm = g / (pi r^2 density). */
export function spoolMetres(grams: number, density = PLA_DENSITY): number {
  return grams / (Math.PI * RADIUS_CM * RADIUS_CM * density) / 100
}

export function spoolLeft(netG: number, remainingG: number): { percent: number; metres: number } {
  const left = Math.min(Math.max(remainingG, 0), netG)
  return { percent: netG > 0 ? (left / netG) * 100 : 0, metres: spoolMetres(left) }
}

export interface JobInput {
  grams: number
  pricePerKg: number
  hours: number
  watts: number
  kwhPrice: number
  machinePerHour: number
}

export interface JobResult {
  filament: number
  power: number
  machine: number
  total: number
  perGram: number | null
}

export function jobCost(j: JobInput): JobResult {
  const filament = (j.grams / 1000) * j.pricePerKg
  const power = (j.watts / 1000) * j.hours * j.kwhPrice
  const machine = j.hours * j.machinePerHour
  const total = filament + power + machine
  return { filament, power, machine, total, perGram: j.grams > 0 ? total / j.grams : null }
}

/** Filament mass from a volume in cm3, using PLA density. */
export function gramsFromVolume(cm3: number, density = PLA_DENSITY): number {
  return cm3 * density
}

export function volumetricFlow(speedMmS: number, lineWidthMm: number, layerMm: number): number {
  return speedMmS * lineWidthMm * layerMm
}
