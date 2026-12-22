// Pure logic for 1RM estimates, plate loading and the lift log.

/** Epley: w * (1 + r/30). Valid reps 1-30 (rough guide, best under ~10 reps). */
export const epley = (w: number, r: number) => w * (1 + r / 30)
/** Brzycki: w * 36 / (37 - r). Valid reps 1-36. */
export const brzycki = (w: number, r: number) => (w * 36) / (37 - r)

export function oneRepMax(w: number, r: number) {
  if (!(w > 0) || !Number.isInteger(r) || r < 1 || r > 30) return null
  const e = epley(w, r)
  const b = brzycki(w, r)
  return { epley: e, brzycki: b, avg: (e + b) / 2 }
}

/** Percent table of the estimate, 95% down to 50%. */
export function percentTable(oneRm: number) {
  return [95, 90, 85, 80, 75, 70, 65, 60, 55, 50].map((pct) => ({ pct, weight: Math.round(((oneRm * pct) / 100) * 100) / 100 }))
}

export const PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25]
export const PLATES_LB = [45, 35, 25, 10, 5, 2.5]

export type PlateResult = { perSide: { plate: number; count: number }[]; exact: boolean; leftover: number }

/**
 * Greedy plate loading. ponytail: assumes unlimited plates of each size, add a per-size count when a gym's stock matters.
 *
 * Works in hundredths to avoid float drift. Greedy is exact for these denominations,
 * but a target that no plate combo can hit reports leftover (total, both sides).
 */
export function loadPlates(target: number, bar: number, plates: number[]): PlateResult | null {
  if (!(target >= bar) || !(bar >= 0)) return null
  const toC = (x: number) => Math.round(x * 100)
  let rem = Math.round((toC(target) - toC(bar)) / 2)
  const perSide: PlateResult['perSide'] = []
  for (const p of [...plates].sort((a, b) => b - a)) {
    const pc = toC(p)
    const count = Math.floor(rem / pc)
    if (count > 0) {
      perSide.push({ plate: p, count })
      rem -= count * pc
    }
  }
  return { perSide, exact: rem === 0, leftover: (rem * 2) / 100 }
}

export type LiftEntry = { id: string; name: string; weight: number; reps: number; date: string }

/** Best estimated 1RM per lift name (case-insensitive). */
export function bestPerLift(entries: LiftEntry[]) {
  const best = new Map<string, { name: string; est: number; entry: LiftEntry }>()
  for (const e of entries) {
    const r = oneRepMax(e.weight, e.reps)
    if (!r) continue
    const key = e.name.trim().toLowerCase()
    const cur = best.get(key)
    if (!cur || r.avg > cur.est) best.set(key, { name: e.name.trim(), est: r.avg, entry: e })
  }
  return [...best.values()].sort((a, b) => b.est - a.est)
}
