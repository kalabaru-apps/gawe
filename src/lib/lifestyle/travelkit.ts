// Rough packing counts and well-known mains facts. Verify before you travel;
// some countries use several plug types and voltages vary by region.

export type Climate = 'warm' | 'cold' | 'mixed'
export type Activity = 'beach' | 'city' | 'hiking' | 'business'

export interface PackItem { label: string; qty?: number }
export interface PackCategory { category: string; items: PackItem[] }

export interface PackInput {
  days: number
  climate: Climate
  activities: Activity[]
}

/**
 * Checklist with suggested counts.
 * ponytail: counts are fixed heuristics, no weather data; add a forecast or per-person input when needed.
 */
export function generateChecklist(input: PackInput): { categories: PackCategory[]; laundry: boolean } {
  const days = Math.max(1, Math.floor(input.days) || 1)
  const clothes = Math.min(Math.max(days, 3), 14) // cap 3 to 14 with a laundry note past 14
  const acts = new Set(input.activities)
  const cats: PackCategory[] = []

  const clothing: PackItem[] = [
    { label: 'Tops', qty: clothes },
    { label: 'Bottoms', qty: Math.ceil(clothes / 2) },
    { label: 'Underwear', qty: days + 1 },
    { label: 'Socks pairs', qty: days + 1 },
    { label: 'Sleepwear', qty: 2 },
  ]
  if (input.climate === 'cold') clothing.push({ label: 'Warm insulated jacket' }, { label: 'Warm hat, gloves, scarf' })
  if (input.climate === 'mixed') clothing.push({ label: 'Light jacket or fleece' })
  if (input.climate === 'warm') clothing.push({ label: 'Sun hat' }, { label: 'Sunglasses' }, { label: 'Sunscreen' })
  if (acts.has('beach')) clothing.push({ label: 'Swimwear', qty: 2 }, { label: 'Sandals' })
  if (acts.has('city')) clothing.push({ label: 'Comfortable walking shoes' })
  if (acts.has('hiking')) clothing.push({ label: 'Hiking boots' }, { label: 'Rain layer' })
  if (acts.has('business')) clothing.push({ label: 'Formal outfit', qty: 2 })
  cats.push({ category: 'Clothing', items: clothing })

  cats.push({
    category: 'Essentials',
    items: [
      { label: 'Passport' },
      { label: 'Bank and ID cards' },
      { label: 'Medication, in carry-on' },
      { label: 'Phone charger' },
      { label: 'Power adapter for destination' },
    ],
  })

  cats.push({
    category: 'Toiletries',
    items: [{ label: 'Toothbrush and toothpaste' }, { label: 'Deodorant' }, { label: 'Personal medication and first aid' }],
  })

  return { categories: cats, laundry: days > 14 }
}

/** Luggage weight guidance. Rough guide, check your airline's limits. */
export const WEIGHT_GUIDE = { carryOnKg: '7 to 10', checkInKg: '23' }

export interface Country {
  name: string
  volts: string
  hz: string
  plugs: string
  emergency: string
}

// Well-established facts only. Multi-plug and regional notes go in the UI hint.
export const COUNTRIES: Country[] = [
  { name: 'United States', volts: '120 V', hz: '60 Hz', plugs: 'A, B', emergency: '911' },
  { name: 'United Kingdom', volts: '230 V', hz: '50 Hz', plugs: 'G', emergency: '999 (112 also works)' },
  { name: 'European Union (most countries)', volts: '230 V', hz: '50 Hz', plugs: 'C, F (E in France and Belgium)', emergency: '112' },
  { name: 'Japan', volts: '100 V', hz: '50 Hz east, 60 Hz west', plugs: 'A, B', emergency: '110 police, 119 fire and ambulance' },
  { name: 'Australia', volts: '230 V', hz: '50 Hz', plugs: 'I', emergency: '000 (112 from mobiles)' },
  { name: 'India', volts: '230 V', hz: '50 Hz', plugs: 'C, D, M', emergency: '112' },
  { name: 'China', volts: '220 V', hz: '50 Hz', plugs: 'A, C, I', emergency: '110 police, 120 ambulance' },
  { name: 'Brazil', volts: '127 V or 220 V (by region)', hz: '60 Hz', plugs: 'N (C also common)', emergency: '190 police, 192 ambulance' },
  { name: 'South Africa', volts: '230 V', hz: '50 Hz', plugs: 'M (C, D, N in some places)', emergency: '10111 police, 112 from mobiles' },
  { name: 'Canada', volts: '120 V', hz: '60 Hz', plugs: 'A, B', emergency: '911' },
  { name: 'Mexico', volts: '127 V', hz: '60 Hz', plugs: 'A, B', emergency: '911' },
  { name: 'Thailand', volts: '230 V', hz: '50 Hz', plugs: 'A, B, C, F', emergency: '191 police, 1669 ambulance' },
]
