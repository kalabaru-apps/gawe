// Home inventory: warranty dates, totals and CSV export. Stored in state only.

export const MAX_ITEMS = 40 // ponytail: state-only cap, add IndexedDB or the DB capability when lists grow
export const EXPIRING_DAYS = 60

export interface Item {
  id: string
  name: string
  room: string
  category: string
  serial: string
  value: number
  purchased: string // YYYY-MM-DD
  warrantyMonths: number // 0 = no warranty
}

export type WarrantyStatus = 'none' | 'active' | 'expiring' | 'expired'

/** Purchase date + months, clamped to the last day of short months. */
export function warrantyEnd(purchased: string, months: number): Date | null {
  const [y, m, d] = purchased.split('-').map(Number)
  if (!y || !m || !d || months <= 0) return null
  const first = new Date(y, m - 1 + months, 1)
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  first.setDate(Math.min(d, lastDay))
  return first
}

export function warrantyStatus(item: Item, today: Date): { status: WarrantyStatus; end: Date | null } {
  const end = warrantyEnd(item.purchased, item.warrantyMonths)
  if (!end) return { status: 'none', end: null }
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const days = Math.round((end.getTime() - startOfToday.getTime()) / 86400000)
  if (days < 0) return { status: 'expired', end }
  return { status: days <= EXPIRING_DAYS ? 'expiring' : 'active', end }
}

export function totalValue(items: Item[]): number {
  return items.reduce((s, i) => s + (Number.isFinite(i.value) ? i.value : 0), 0)
}

/** Quote a CSV field. Text starting with = + - @ gets a leading ' so spreadsheets do not run it as a formula. */
export function csvField(v: string | number): string {
  let s = String(v)
  if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const pad2 = (n: number) => String(n).padStart(2, '0')

export function toCsv(items: Item[], today: Date): string {
  const head = ['name', 'room', 'category', 'serial', 'value', 'purchased', 'warranty_months', 'warranty_ends', 'status']
  const rows = items.map((i) => {
    const { status, end } = warrantyStatus(i, today)
    const ends = end ? `${end.getFullYear()}-${pad2(end.getMonth() + 1)}-${pad2(end.getDate())}` : ''
    return [i.name, i.room, i.category, i.serial, i.value, i.purchased, i.warrantyMonths, ends, status].map(csvField).join(',')
  })
  return [head.join(','), ...rows].join('\r\n')
}
