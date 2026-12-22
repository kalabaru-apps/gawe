// Pure logic for the wellness tool: interval timer, water, running pace.

export type IntervalPhase = { phase: 'work' | 'rest' | 'done'; round: number; remainingSec: number; totalSec: number }

/** Work/rest intervals. Rest sits between rounds only (no rest after the last round). */
export function intervalState(elapsedSec: number, work: number, rest: number, rounds: number): IntervalPhase {
  const totalSec = rounds * work + Math.max(0, rounds - 1) * rest
  if (!(work > 0) || !(rounds >= 1) || elapsedSec >= totalSec) return { phase: 'done', round: rounds, remainingSec: 0, totalSec }
  let pos = Math.max(0, elapsedSec)
  for (let r = 1; r <= rounds; r++) {
    if (pos < work) return { phase: 'work', round: r, remainingSec: Math.ceil(work - pos), totalSec }
    pos -= work
    if (r < rounds) {
      if (pos < rest) return { phase: 'rest', round: r, remainingSec: Math.ceil(rest - pos), totalSec }
      pos -= rest
    }
  }
  return { phase: 'done', round: rounds, remainingSec: 0, totalSec }
}

export function addWater(current: number, delta: number): number {
  return Math.max(0, current + delta)
}

/** 0..1 progress toward goal. */
export function waterProgress(current: number, goal: number): number {
  return goal > 0 ? Math.min(1, current / goal) : 0
}

/** "h:mm:ss", "m:ss" or plain seconds. Returns null when unparseable. */
export function parseHms(input: string): number | null {
  const parts = input.trim().split(':')
  if (parts.length < 1 || parts.length > 3) return null
  if (!parts.every((p) => /^\d+$/.test(p.trim()))) return null
  const nums = parts.map((p) => Number(p.trim()))
  if (nums.length > 1 && nums.slice(1).some((n) => n > 59)) return null
  let sec = 0
  for (const n of nums) sec = sec * 60 + n
  return sec
}

export function fmtHms(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}

/** Pace from distance (km) and total time (s). Returns null for non-positive inputs. */
export function paceFromRun(distanceKm: number, timeSec: number) {
  if (!(distanceKm > 0) || !(timeSec > 0)) return null
  const secPerKm = timeSec / distanceKm
  const secPerMi = secPerKm * 1.609344
  return {
    minPerKm: fmtHms(secPerKm),
    minPerMi: fmtHms(secPerMi),
    kmh: Math.round((distanceKm / (timeSec / 3600)) * 10) / 10,
  }
}
