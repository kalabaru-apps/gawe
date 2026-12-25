// Prioritization: RICE, ICE, MoSCoW and Kano values for a backlog. Pure logic, no DOM.

export const MOSCOW = ['must', 'should', 'could', 'wont'] as const
export type Moscow = (typeof MOSCOW)[number]
export const MOSCOW_LABEL: Record<Moscow, string> = { must: 'Must', should: 'Should', could: 'Could', wont: "Won't" }

export const KANO = ['must-be', 'one-dimensional', 'attractive', 'indifferent', 'reverse', 'questionable'] as const
export type Kano = (typeof KANO)[number]
export const KANO_LABEL: Record<Kano, string> = {
  'must-be': 'Must-be (basic)',
  'one-dimensional': 'One-dimensional (more is better)',
  attractive: 'Attractive (delighter)',
  indifferent: 'Indifferent',
  reverse: 'Reverse',
  questionable: 'Questionable',
}

export interface Item {
  id: string
  name: string
  /** Users affected per period, e.g. 1000 per quarter. */
  reach: number
  /** Impact per user on a 0.25 to 3 scale (Intercom style) or any consistent scale. */
  impact: number
  /** Confidence as a fraction 0 to 1. */
  confidence: number
  /** Effort in person-units, must be above 0. */
  effort: number
  /** ICE ease on the same scale as impact and confidence. */
  ease: number
  moscow: Moscow
  kano: Kano
}

export type SortKey = 'rice' | 'ice' | 'name' | 'moscow' | 'kano'

export function riceScore(i: Pick<Item, 'reach' | 'impact' | 'confidence' | 'effort'>): number | null {
  const { reach, impact, confidence, effort } = i
  if (![reach, impact, confidence, effort].every(Number.isFinite)) return null
  if (effort <= 0 || confidence < 0 || confidence > 1 || reach < 0) return null
  return (reach * impact * confidence) / effort
}

export function iceScore(i: Pick<Item, 'impact' | 'confidence' | 'ease'>): number | null {
  const { impact, confidence, ease } = i
  if (![impact, confidence, ease].every(Number.isFinite)) return null
  return impact * confidence * ease
}

/** Sort by a key. Scores sort high to low, missing scores go last. Returns a new array. */
export function sortItems(items: Item[], key: SortKey): Item[] {
  const rice = (i: Item) => riceScore(i)
  const ice = (i: Item) => iceScore(i)
  const order = (i: Item) => (key === 'moscow' ? MOSCOW.indexOf(i.moscow) : KANO.indexOf(i.kano))
  return [...items].sort((a, b) => {
    if (key === 'name') return a.name.localeCompare(b.name)
    if (key === 'moscow' || key === 'kano') return order(a) - order(b)
    const va = key === 'rice' ? rice(a) : ice(a)
    const vb = key === 'rice' ? rice(b) : ice(b)
    if (va === null && vb === null) return 0
    if (va === null) return 1
    if (vb === null) return -1
    return vb - va
  })
}

export function exampleBacklog(): Item[] {
  return [
    { id: 'b1', name: 'Guest checkout', reach: 1000, impact: 2, confidence: 0.5, effort: 4, ease: 6, moscow: 'must', kano: 'must-be' },
    { id: 'b2', name: 'Dark mode', reach: 400, impact: 0.5, confidence: 0.8, effort: 2, ease: 8, moscow: 'could', kano: 'attractive' },
    { id: 'b3', name: 'Saved search filters', reach: 700, impact: 1, confidence: 0.7, effort: 3, ease: 5, moscow: 'should', kano: 'one-dimensional' },
    { id: 'b4', name: 'Legacy CSV import', reach: 120, impact: 0.25, confidence: 0.9, effort: 1, ease: 7, moscow: 'wont', kano: 'indifferent' },
  ]
}

const csv = (v: string | number | null) => {
  const s = v === null ? '' : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function backlogToCsv(items: Item[]): string {
  const head = ['name', 'reach', 'impact', 'confidence', 'effort', 'ease', 'rice', 'ice', 'moscow', 'kano']
  const rows = items.map((i) => [
    i.name, i.reach, i.impact, i.confidence, i.effort, i.ease,
    riceScore(i) === null ? null : round(riceScore(i) as number),
    iceScore(i) === null ? null : round(iceScore(i) as number),
    MOSCOW_LABEL[i.moscow], KANO_LABEL[i.kano],
  ].map((v) => csv(v as string | number | null)).join(','))
  return [head.join(','), ...rows].join('\r\n') + '\r\n'
}

function round(n: number): number {
  return Math.round(n * 100) / 100
}
