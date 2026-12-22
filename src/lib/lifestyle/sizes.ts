// Shoe, apparel top and ring size conversion. Pure.
// Rough guide only. Sizes vary by brand. Check the brand chart.

export type ShoeSystem = 'usMen' | 'usWomen' | 'uk' | 'eu' | 'cm'

export interface ShoeSizes { footCm: number; eu: number; uk: number; usMen: number; usWomen: number }

const RANGE: Record<ShoeSystem, [number, number]> = {
  usMen: [3, 17], usWomen: [4, 18], uk: [2, 16], eu: [33, 50], cm: [15, 35],
}

/** Documented approximations (brand-chart style):
 *  EU (Paris point) ~= (foot cm + 1.5) x 1.5
 *  UK = EU - 33 (same offset for men and women here; women's charts vary)
 *  US men = UK + 1, US women = UK + 2 */
export function shoeFromEntry(system: ShoeSystem, value: number): ShoeSizes {
  const [lo, hi] = RANGE[system]
  if (!Number.isFinite(value) || value < lo || value > hi) {
    throw new Error(`Enter a size between ${lo} and ${hi} for this system.`)
  }
  let footCm: number
  if (system === 'cm') footCm = value
  else if (system === 'eu') footCm = value / 1.5 - 1.5
  else if (system === 'uk') footCm = (value + 33) / 1.5 - 1.5
  else if (system === 'usMen') footCm = (value - 1 + 33) / 1.5 - 1.5
  else footCm = (value - 2 + 33) / 1.5 - 1.5
  return shoeFromFoot(footCm)
}

export function shoeFromFoot(footCm: number): ShoeSizes {
  const eu = (footCm + 1.5) * 1.5
  const uk = eu - 33
  return { footCm, eu, uk, usMen: uk + 1, usWomen: uk + 2 }
}

export interface TopSize { label: string; chestMaxCm: number; chest: string; us: string; uk: string; eu: string }

// Rough static table. chestMaxCm is the top of each chest range.
export const TOP_SIZES: TopSize[] = [
  { label: 'XS', chestMaxCm: 81, chest: '76-81 cm', us: '32-34', uk: '32', eu: '42' },
  { label: 'S', chestMaxCm: 88, chest: '81-88 cm', us: '34-36', uk: '34-36', eu: '44-46' },
  { label: 'M', chestMaxCm: 96, chest: '88-96 cm', us: '38-40', uk: '38-40', eu: '48-50' },
  { label: 'L', chestMaxCm: 104, chest: '96-104 cm', us: '42-44', uk: '42-44', eu: '52-54' },
  { label: 'XL', chestMaxCm: 112, chest: '104-112 cm', us: '46-48', uk: '46-48', eu: '56-58' },
  { label: 'XXL', chestMaxCm: 122, chest: '112-122 cm', us: '50-52', uk: '50-52', eu: '60-62' },
]

/** Smallest size whose chest range covers the measurement. Null if out of range. */
export function suggestTop(chestCm: number): TopSize | null {
  if (!Number.isFinite(chestCm) || chestCm <= 0) throw new Error('Enter your chest measurement in cm.')
  return TOP_SIZES.find((t) => chestCm <= t.chestMaxCm) ?? null
}

// US ring size to inside circumference, mm. Approximate standard table.
export const RING_TABLE: [number, number][] = [
  [3, 44.2], [4, 46.5], [5, 49.0], [6, 51.9], [7, 54.4], [8, 56.8], [9, 59.5], [10, 61.9], [11, 64.1], [12, 66.9], [13, 69.2],
]

export interface Ring { us: number; circumferenceMm: number; diameterMm: number }

export function ringFromUs(us: number): Ring {
  const row = RING_TABLE.find(([s]) => s === us)
  if (!row) throw new Error(`Ring sizes are ${RING_TABLE[0][0]} to ${RING_TABLE[RING_TABLE.length - 1][0]} in whole steps.`)
  return { us, circumferenceMm: row[1], diameterMm: row[1] / Math.PI }
}

/** Nearest US size for a measured inside circumference. */
export function ringFromCircumference(mm: number): Ring {
  if (!Number.isFinite(mm) || mm <= 0) throw new Error('Enter the inside circumference in mm.')
  const [us, c] = RING_TABLE.reduce((best, cur) => (Math.abs(cur[1] - mm) < Math.abs(best[1] - mm) ? cur : best))
  return { us, circumferenceMm: c, diameterMm: c / Math.PI }
}
