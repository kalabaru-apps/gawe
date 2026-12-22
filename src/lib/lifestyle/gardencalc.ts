// Raised bed soil volume, bag count, square-foot planting and companion pairs. Rules of thumb.

export const FT3_PER_M3 = 35.3146667
export const SETTLE = 1.1 // 10% settling allowance

/** Volume in cubic feet from L x W x H in feet, or metres converted to cubic feet. */
export function bedVolumeFt3(l: number, w: number, h: number, unit: 'ft' | 'm'): number {
  const v = l * w * h
  return unit === 'm' ? v * FT3_PER_M3 : v
}

export function bagsNeeded(volumeFt3: number, bagFt3: number): number {
  if (!(volumeFt3 > 0) || !(bagFt3 > 0)) return 0
  return Math.ceil((volumeFt3 * SETTLE) / bagFt3)
}

// Typical spacing, check your seed packet. Plants per square foot.
export const CROPS = [
  { id: 'lettuce', name: 'Lettuce', perSqFt: 4 },
  { id: 'carrot', name: 'Carrot', perSqFt: 16 },
  { id: 'tomato', name: 'Tomato', perSqFt: 1 },
  { id: 'onion', name: 'Onion', perSqFt: 16 },
  { id: 'bean', name: 'Bush bean', perSqFt: 9 },
  { id: 'spinach', name: 'Spinach', perSqFt: 9 },
  { id: 'radish', name: 'Radish', perSqFt: 16 },
  { id: 'beet', name: 'Beet', perSqFt: 9 },
  { id: 'chard', name: 'Chard', perSqFt: 4 },
  { id: 'pepper', name: 'Pepper', perSqFt: 1 },
  { id: 'cucumber', name: 'Cucumber', perSqFt: 1 },
  { id: 'basil', name: 'Basil', perSqFt: 4 },
] as const

export type CropId = (typeof CROPS)[number]['id']

export function plantsFor(crop: CropId, sqFt: number): number {
  const c = CROPS.find((x) => x.id === crop)
  return c && sqFt > 0 ? Math.floor(sqFt * c.perSqFt) : 0
}

// Rule of thumb pairings, commonly cited in companion planting guides. Not guaranteed.
type Verdict = 'good' | 'avoid'
const PAIRS: [CropId, CropId, Verdict][] = [
  ['tomato', 'basil', 'good'],
  ['tomato', 'carrot', 'good'],
  ['carrot', 'onion', 'good'],
  ['carrot', 'lettuce', 'good'],
  ['lettuce', 'radish', 'good'],
  ['cucumber', 'radish', 'good'],
  ['pepper', 'basil', 'good'],
  ['beet', 'onion', 'good'],
  ['bean', 'onion', 'avoid'],
  ['bean', 'beet', 'avoid'],
]

export function companion(a: CropId, b: CropId): Verdict | 'neutral' | 'same' {
  if (a === b) return 'same'
  const hit = PAIRS.find(([x, y]) => (x === a && y === b) || (x === b && y === a))
  return hit ? hit[2] : 'neutral'
}
