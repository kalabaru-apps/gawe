// ISO yyyy-mm-dd helpers. UTC only, so no timezone drift between machines.

export function parseIso(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return null
  const y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3])
  const date = new Date(Date.UTC(y, mo, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo && date.getUTCDate() === d ? date : null
}

export function toIso(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** Whole days from a to b (b - a). Both must be valid ISO dates. */
export function diffDays(a: string, b: string): number {
  const da = parseIso(a), db = parseIso(b)
  if (!da || !db) return NaN
  return Math.round((db.getTime() - da.getTime()) / 86400000)
}

export function addDaysIso(s: string, n: number): string {
  const d = parseIso(s)
  if (!d) return s
  return toIso(new Date(d.getTime() + n * 86400000))
}

export function weekday(s: string): number {
  return parseIso(s)?.getUTCDay() ?? -1
}
