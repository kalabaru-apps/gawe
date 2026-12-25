// Bulk checks for email, Indonesian mobile phone, IBAN, NIK and NPWP. Format and checksum only: no lookup against any service.
import { parseNik, parseNpwp } from '../legal/nik.ts'
import { data as ibanLengths } from '../../data/iban-lengths.ts'

export type ValueType = 'email' | 'phone' | 'iban' | 'nik' | 'npwp'

export type Reason =
  | 'ok' | 'empty' | 'unknown'
  | 'email'
  | 'phoneDigits' | 'phonePrefix' | 'phoneLength'
  | 'ibanChars' | 'ibanLength' | 'ibanChecksum'
  | 'nikLength' | 'nikDigits' | 'nikDay' | 'nikMonth' | 'nikDate' | 'nikSerial'
  | 'npwpLength' | 'npwpDigits'

export interface CheckResult {
  type: ValueType | null
  valid: boolean
  /** Canonical form when valid (phone 62..., IBAN without spaces, NIK/NPWP digits). Otherwise the cleaned input. */
  normalized: string
  reason: Reason
  /** Neutral technical detail (dates, codes). Empty when not useful. */
  detail: string
}

const fail = (type: ValueType | null, normalized: string, reason: Reason): CheckResult =>
  ({ type, valid: false, normalized, reason, detail: '' })

const EMAIL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i

export function checkEmail(raw: string): CheckResult {
  const s = raw.trim()
  const [local, domain] = s.split('@')
  const ok = EMAIL.test(s) && s.length <= 254 && (local?.length ?? 0) <= 64 && (domain?.length ?? 0) > 0
  return ok ? { type: 'email', valid: true, normalized: s, reason: 'ok', detail: '' } : fail('email', s, 'email')
}

/** Indonesian mobile only (08xx, +62 8xx, 62 8xx). Landlines are not checked. */
export function checkPhone(raw: string): CheckResult {
  const cleaned = raw.trim().replace(/[\s\-.()]/g, '')
  if (!/^\+?\d+$/.test(cleaned)) return fail('phone', cleaned, 'phoneDigits')
  let d = cleaned.replace(/^\+/, '')
  if (d.startsWith('62')) d = d.slice(2)
  else if (d.startsWith('0')) d = d.slice(1)
  else return fail('phone', cleaned, 'phonePrefix')
  if (d.startsWith('0')) d = d.slice(1) // +62 (0)812...
  if (!d.startsWith('8')) return fail('phone', cleaned, 'phonePrefix')
  if (d.length < 9 || d.length > 11) return fail('phone', cleaned, 'phoneLength')
  const normalized = `62${d}`
  return { type: 'phone', valid: true, normalized, reason: 'ok', detail: `+${normalized}` }
}

/** ISO 13616 check: letters become 10..35, move the first four characters to the end, mod 97 must be 1. */
export function checkIban(raw: string): CheckResult {
  const s = raw.replace(/\s+/g, '').toUpperCase()
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return fail('iban', s, 'ibanChars')
  const expected = ibanLengths.values[s.slice(0, 2)]
  if (expected !== undefined && s.length !== expected) return fail('iban', s, 'ibanLength')
  const numeric = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55))
  let rem = 0
  for (const ch of numeric) rem = (rem * 10 + Number(ch)) % 97
  if (rem !== 1) return fail('iban', s, 'ibanChecksum')
  return { type: 'iban', valid: true, normalized: s, reason: 'ok', detail: s.slice(0, 2) }
}

const NIK_REASON = { length: 'nikLength', digits: 'nikDigits', day: 'nikDay', month: 'nikMonth', date: 'nikDate', serial: 'nikSerial' } as const

export function checkNik(raw: string, year: number): CheckResult {
  const digits = raw.replace(/[\s.-]/g, '')
  const r = parseNik(raw, year)
  if (!r.ok) return fail('nik', digits, NIK_REASON[r.error])
  return { type: 'nik', valid: true, normalized: digits, reason: 'ok', detail: `${r.birthDate} ${r.gender} ${r.regencyCode}` }
}

export function checkNpwp(raw: string): CheckResult {
  const digits = raw.replace(/[\s.-]/g, '')
  const r = parseNpwp(raw)
  if (!r.ok) return fail('npwp', digits, r.error === 'length' ? 'npwpLength' : 'npwpDigits')
  return { type: 'npwp', valid: true, normalized: digits, reason: 'ok', detail: r.formatted }
}

/** Guess the type from the shape of the value. Null when nothing fits. */
export function detectType(raw: string): ValueType | null {
  const s = raw.trim()
  if (s.includes('@')) return 'email'
  if (/^[A-Za-z]{2}\d{2}\s?[A-Za-z0-9]/.test(s) && /[A-Za-z]/.test(s.slice(4))) return 'iban'
  if (/^\+62/.test(s)) return 'phone'
  const d = s.replace(/[\s.-]/g, '')
  if (/^0\d{9,12}$/.test(d)) return 'phone'
  if (/^\d{16}$/.test(d)) return 'nik'
  if (/^\d{15}$/.test(d)) return 'npwp'
  return null
}

export function checkValue(raw: string, type: ValueType | 'auto', year: number): CheckResult {
  const s = raw.trim()
  if (s === '') return fail(null, '', 'empty')
  const t = type === 'auto' ? detectType(s) : type
  if (t === null) return fail(null, s, 'unknown')
  switch (t) {
    case 'email': return checkEmail(s)
    case 'phone': return checkPhone(s)
    case 'iban': return checkIban(s)
    case 'nik': return checkNik(s, year)
    case 'npwp': return checkNpwp(s)
  }
}
