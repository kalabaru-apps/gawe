// Column-level masking for datasets. Row count is always preserved. Pure except crypto.subtle for SHA-256.
import { type Row, type Table, numericValue } from './table-io.ts'

export type Rule = 'keep' | 'first-letter' | 'hash' | 'fake-name' | 'seq-id' | 'bucket' | 'drop'

export const RULE_LIST: Rule[] = ['keep', 'first-letter', 'hash', 'fake-name', 'seq-id', 'bucket', 'drop']

export const FAKE_NAMES = [
  'Andi Pratama', 'Budi Santoso', 'Citra Lestari', 'Dewi Anggraini', 'Eko Wijaya', 'Fitri Handayani',
  'Gunawan Setiawan', 'Hana Permata', 'Indra Kusuma', 'Joko Susilo', 'Kartika Sari', 'Lukman Hakim',
  'Maya Puspita', 'Nanda Ramadhan', 'Oki Saputra', 'Putri Ayu', 'Rina Marlina', 'Surya Darma',
  'Tono Wibowo', 'Umi Kalsum', 'Vino Hidayat', 'Wati Rahayu', 'Yudi Firmansyah', 'Zahra Nabila',
]

export interface AnonOpts { salt: string; bucketWidth: number; idPrefix: string }

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Same value and same salt always give the same hash. Unsalted or guessable values (NIK, phone) can still be brute-forced. */
export function saltedHash(value: string, salt: string): Promise<string> {
  return sha256Hex(`${salt}\u001f${value}`)
}

/** "Budi" to "B***". Keeps the length. */
export function firstLetter(v: string): string {
  const chars = Array.from(v)
  return chars.length ? chars[0] + '*'.repeat(chars.length - 1) : ''
}

/** Equal-width bucket as "20 to <30". Null when not a plain number. */
export function bucket(v: string, width: number): string | null {
  const n = numericValue(v)
  if (n === null) return null
  const lo = Math.floor(n / width) * width
  return `${lo} to <${lo + width}`
}

/** Returns a message when the options cannot be used, else null. */
export function checkOpts(o: AnonOpts, rules: Record<string, Rule>): string | null {
  if (Object.values(rules).includes('hash') && !o.salt) return 'Hash rule needs a salt.'
  if (!Number.isInteger(o.bucketWidth) || o.bucketWidth < 1) return 'Bucket width must be a whole number of 1 or more.'
  return null
}

/**
 * Consistent per-column mapping: first distinct value gets the first name or id, and so on.
 * Columns are masked independently, so links between columns are not kept.
 */
export async function anonymize(t: Table, rules: Record<string, Rule>, o: AnonOpts): Promise<{ table: Table; notes: string[] }> {
  const rows: Row[] = t.rows.map((r) => ({ ...r }))
  const notes: string[] = []
  for (const h of t.headers) {
    const rule = rules[h] ?? 'keep'
    if (rule === 'keep' || rule === 'drop') continue
    const map = new Map<string, string>()
    let skipped = 0
    for (const r of rows) {
      const v = r[h] ?? ''
      if (v === '') continue
      if (rule === 'first-letter') { r[h] = firstLetter(v); continue }
      if (rule === 'bucket') {
        const b = bucket(v, o.bucketWidth)
        if (b === null) { skipped++; r[h] = '' } else r[h] = b
        continue
      }
      if (!map.has(v)) {
        const i = map.size
        if (rule === 'hash') map.set(v, (await saltedHash(v, o.salt)))
        else if (rule === 'fake-name') {
          const n = FAKE_NAMES[i % FAKE_NAMES.length]
          const cycle = Math.floor(i / FAKE_NAMES.length)
          map.set(v, cycle ? `${n} ${cycle + 1}` : n)
        } else map.set(v, `${o.idPrefix}${String(i + 1).padStart(4, '0')}`)
      }
      r[h] = map.get(v) ?? ''
    }
    if (skipped) notes.push(`${skipped} non-numeric value(s) in "${h}" were left blank by the bucket rule.`)
  }
  const headers = t.headers.filter((h) => (rules[h] ?? 'keep') !== 'drop')
  return {
    table: { headers, rows: rows.map((r) => Object.fromEntries(headers.map((h) => [h, r[h] ?? '']))) },
    notes,
  }
}
