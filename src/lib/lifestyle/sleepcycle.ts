// Pure logic for 90-minute sleep cycles and caffeine half-life decay.
// Times are minutes since local midnight (0-1439).

export const CYCLE_MIN = 90
export const FALL_ASLEEP_MIN = 15
export const CYCLE_COUNTS = [6, 5, 4, 3] as const
export const CAFFEINE_ALERT_MG = 25

const wrap = (m: number) => ((Math.round(m) % 1440) + 1440) % 1440

export function parseClock(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

export function fmtClock(min: number): string {
  const t = wrap(min)
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

/** Wake time in -> bedtimes that land on whole cycles, latest (6 cycles) first. */
export function bedtimesForWake(wakeMin: number) {
  return CYCLE_COUNTS.map((c) => ({ cycles: c, time: fmtClock(wakeMin - FALL_ASLEEP_MIN - c * CYCLE_MIN) }))
}

/** Bedtime in -> wake times on whole cycles, latest (6 cycles) first. */
export function wakeTimesForBed(bedMin: number) {
  return CYCLE_COUNTS.map((c) => ({ cycles: c, time: fmtClock(bedMin + FALL_ASLEEP_MIN + c * CYCLE_MIN) }))
}

// ponytail: one half-life, no absorption delay, add a two-phase absorption model when accuracy needs it.
/** Remaining caffeine after `hours`, first-order half-life decay. */
export function caffeineLeft(dose: number, hours: number, halfLife: number): number {
  return dose * Math.pow(0.5, hours / halfLife)
}

/** Hours after intake until the amount falls to CAFFEINE_ALERT_MG. 0 if already below. */
export function hoursUntilBelow(dose: number, halfLife: number, threshold = CAFFEINE_ALERT_MG): number {
  if (dose <= threshold) return 0
  return halfLife * Math.log2(dose / threshold)
}

/** Points for a line chart over `spanHours` after intake, every 15 min. */
export function decayCurve(dose: number, halfLife: number, spanHours = 12) {
  const pts: { h: number; mg: number }[] = []
  for (let q = 0; q <= spanHours * 4; q++) {
    const h = q / 4
    pts.push({ h, mg: caffeineLeft(dose, h, halfLife) })
  }
  return pts
}

/** Hours from intake to bedtime, wrapping past midnight (0-23.99). */
export function hoursBetween(fromMin: number, toMin: number): number {
  return ((wrap(toMin) - wrap(fromMin) + 1440) % 1440) / 60
}
