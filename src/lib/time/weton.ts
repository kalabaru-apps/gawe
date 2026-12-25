// Javanese weton: day name (7-day week) plus pasaran (5-day market cycle) and neptu. Pure, no DOM.
import { weekday } from './jdn.ts'

// Index = weekday from jdn (0 = Sunday). Neptu values are the standard Javanese day values.
export const WETON_DAYS = [
  { id: 'Minggu', en: 'Sunday', neptu: 5 },
  { id: 'Senin', en: 'Monday', neptu: 4 },
  { id: 'Selasa', en: 'Tuesday', neptu: 3 },
  { id: 'Rabu', en: 'Wednesday', neptu: 7 },
  { id: 'Kamis', en: 'Thursday', neptu: 8 },
  { id: 'Jumat', en: 'Friday', neptu: 6 },
  { id: 'Sabtu', en: 'Saturday', neptu: 9 },
]

// Index = JDN mod 5, so 17 Agustus 1945 (JDN 2431685, mod 5 = 0) is Legi.
export const PASARAN = [
  { id: 'Legi', neptu: 5 },
  { id: 'Pahing', neptu: 9 },
  { id: 'Pon', neptu: 7 },
  { id: 'Wage', neptu: 4 },
  { id: 'Kliwon', neptu: 8 },
]

export interface Weton {
  day: string
  dayEn: string
  dayNeptu: number
  pasaran: string
  pasaranNeptu: number
  neptu: number
}

export function wetonOf(jdn: number): Weton {
  const d = WETON_DAYS[weekday(jdn)]
  const p = PASARAN[((jdn % 5) + 5) % 5]
  return {
    day: d.id,
    dayEn: d.en,
    dayNeptu: d.neptu,
    pasaran: p.id,
    pasaranNeptu: p.neptu,
    neptu: d.neptu + p.neptu,
  }
}
