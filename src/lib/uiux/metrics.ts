// UX metrics: SUS, NPS, CSAT, CES, task success (Wilson 95%), time stats, Fitts and Hick. Pure maths, no DOM.

export const Z95 = 1.959963984540054

/** "5, 6 2;3" -> [5, 6, 2, 3]. Drops anything that is not a number. */
export function parseNumbers(text: string): number[] {
  return text.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite)
}

export interface SusResult { score: number; steps: string[] }

/** SUS: ten answers 1..5. Odd items score answer-1, even items 5-answer, sum * 2.5. */
export function susScore(answers: number[]): SusResult | null {
  if (answers.length !== 10 || !answers.every((a) => Number.isInteger(a) && a >= 1 && a <= 5)) return null
  const steps: string[] = []
  let sum = 0
  answers.forEach((a, i) => {
    const item = i + 1
    const c = item % 2 === 1 ? a - 1 : 5 - a
    steps.push(`Q${item}: ${item % 2 === 1 ? `${a} - 1` : `5 - ${a}`} = ${c}`)
    sum += c
  })
  steps.push(`Sum ${sum} x 2.5 = ${sum * 2.5}`)
  return { score: sum * 2.5, steps }
}

/** NPS = % promoters (9-10) minus % detractors (0-6). Passives (7-8) only count in the total. */
export function npsScore(promoters: number, passives: number, detractors: number): number | null {
  const total = promoters + passives + detractors
  if (total <= 0 || [promoters, passives, detractors].some((n) => !Number.isInteger(n) || n < 0)) return null
  return ((promoters - detractors) / total) * 100
}

/** CSAT = satisfied responses (4 or 5 on a 5-point scale) as % of all responses. */
export function csatPercent(satisfied: number, total: number): number | null {
  if (total <= 0 || !Number.isInteger(satisfied) || !Number.isInteger(total) || satisfied < 0 || satisfied > total) return null
  return (satisfied / total) * 100
}

export function cesAverage(scores: number[]): number | null {
  if (scores.length === 0 || !scores.every(Number.isFinite)) return null
  return scores.reduce((a, b) => a + b, 0) / scores.length
}

export interface Interval { p: number; low: number; high: number }

/** Wilson score interval for a proportion at 95 percent (z = 1.96). */
export function wilsonInterval(successes: number, n: number, z = Z95): Interval | null {
  if (!Number.isInteger(n) || !Number.isInteger(successes) || n <= 0 || successes < 0 || successes > n) return null
  const p = successes / n
  const z2n = (z * z) / n
  const centre = (p + (z * z) / (2 * n)) / (1 + z2n)
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + z2n)
  return { p, low: Math.max(0, centre - half), high: Math.min(1, centre + half) }
}

export function timeStats(times: number[]): { mean: number; median: number } | null {
  const t = times.filter(Number.isFinite)
  if (t.length === 0) return null
  const sorted = [...t].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  return { mean: t.reduce((a, b) => a + b, 0) / t.length, median }
}

/** Fitts's law index of difficulty, bits: ID = log2(D / W + 1). D distance, W target width, same units. */
export function fittsID(distance: number, width: number): number | null {
  if (!(distance >= 0) || !(width > 0)) return null
  return Math.log2(distance / width + 1)
}

/**
 * Hick's law reaction time estimate: RT = a + b * log2(n + 1).
 * a and b are the intercept and slope you measure. The defaults in the UI are illustrative, not calibrated.
 */
export function hickRT(a: number, b: number, n: number): number | null {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isInteger(n) || n < 0) return null
  return a + b * Math.log2(n + 1)
}
