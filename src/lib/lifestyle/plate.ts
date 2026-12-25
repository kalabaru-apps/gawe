// Indonesian plate parser and region lookup. Pure, no DOM. No owner lookup, ever.
export interface PlateCode { code: string; region: string }
export interface ParsedPlate { area: string; number: string; suffix: string }

/** 1-2 letters, 1-4 digits, 0-3 letters. Spaces and dashes optional. */
export function parsePlate(raw: string): ParsedPlate | null {
  const m = /^([A-Z]{1,2})(\d{1,4})([A-Z]{0,3})$/.exec(raw.toUpperCase().replace(/[\s-]+/g, ''))
  if (!m) return null
  if (Number(m[2]) === 0) return null
  return { area: m[1], number: m[2], suffix: m[3] }
}

export type PlateError = 'no-digits' | 'zero' | 'too-many-digits' | 'bad-suffix' | 'shape'

/** Why a non-empty input is not a plate; null when empty or valid. */
export function plateError(raw: string): PlateError | null {
  const t = raw.toUpperCase().replace(/[\s-]+/g, '')
  if (!t || parsePlate(raw)) return null
  const m = /^([A-Z]{1,2})(\d*)([A-Z]*)$/.exec(t)
  if (!m) return 'shape'
  if (!m[2]) return 'no-digits'
  if (m[2].length > 4) return 'too-many-digits'
  if (m[3].length > 3) return 'bad-suffix'
  return Number(m[2]) === 0 ? 'zero' : 'shape'
}

export const lookup = (area: string, table: PlateCode[]): PlateCode | null => table.find((c) => c.code === area) ?? null

/** Region search by name or code, case-insensitive. */
export function searchRegion(q: string, table: PlateCode[]): PlateCode[] {
  const s = q.trim().toLowerCase()
  if (!s) return []
  return table.filter((c) => c.region.toLowerCase().includes(s) || c.code.toLowerCase() === s)
}

export const formatPlate = (p: ParsedPlate): string => [p.area, p.number, p.suffix].filter(Boolean).join(' ')
