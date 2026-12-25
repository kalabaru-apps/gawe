// PII detection and scrubbing for pasted text. Pure logic: no DOM, runs in Node for checks.
// Detection is pattern + checksum only (Luhn, IBAN mod 97, NIK date structure). Nothing is looked up anywhere.
import { parseNik } from '../legal/nik.ts'
import { sha256Hex } from './hash.ts'

export type PiiKind = 'email' | 'iban' | 'ipv4' | 'nik' | 'npwp' | 'card' | 'phone-id' | 'phone-intl'
export type Mode = 'redact' | 'mask' | 'pseudonymize'

export interface Hit { start: number; end: number; kind: PiiKind; original: string }
export interface Replaced extends Hit { replacement: string }
export interface ScrubResult { out: string; hits: Replaced[]; counts: Partial<Record<PiiKind, number>> }

export const KIND_LABEL: Record<PiiKind, string> = {
  email: 'EMAIL', iban: 'IBAN', ipv4: 'IP', nik: 'NIK', npwp: 'NPWP', card: 'CARD', 'phone-id': 'PHONE', 'phone-intl': 'PHONE',
}

/** Luhn (mod 10) check for card numbers. Digits only. */
export function luhn(digits: string): boolean {
  if (!/^\d{2,}$/.test(digits)) return false
  let sum = 0
  let alt = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48
    if (alt) { n *= 2; if (n > 9) n -= 9 }
    sum += n
    alt = !alt
  }
  return sum % 10 === 0
}

/** IBAN format + ISO 13616 mod 97 checksum. */
export function ibanValid(raw: string): boolean {
  const s = raw.replace(/\s/g, '').toUpperCase()
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false
  let rem = 0
  for (const ch of s.slice(4) + s.slice(0, 4)) {
    const v = ch >= 'A' && ch <= 'Z' ? String(ch.charCodeAt(0) - 55) : ch
    for (const d of v) rem = (rem * 10 + Number(d)) % 97
  }
  return rem === 1
}

/** Indonesian mobile (08xx or +62 8xx) or international number with a leading plus. digits = digits only. */
export function phoneKind(digits: string, hasPlus: boolean): PiiKind | null {
  if (/^(62|0)8\d{7,11}$/.test(digits)) return 'phone-id'
  if (hasPlus && digits.length >= 8 && digits.length <= 15) return 'phone-intl'
  return null
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}\b/g
const IPV4 = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g
// A run of 8+ digits, optionally separated by space, dot, dash or parentheses, optionally led by +.
const DIGITS = /\+?\d(?:[ .()-]?\d){7,}/g
const PRIORITY: Record<PiiKind, number> = { email: 1, iban: 2, ipv4: 3, nik: 4, npwp: 4, 'phone-id': 4, card: 4, 'phone-intl': 4 }

/**
 * Find PII spans. todayYear is passed in (NIK 2-digit years pivot on it), so the function stays pure.
 * ponytail: NPWP is only detected next to the word "NPWP" (within 20 chars before). Without it, 15-digit
 * numbers are often IMEIs or other IDs. Add a format-only detector when a sample set shows the need.
 */
export function detect(text: string, todayYear: number): Hit[] {
  const cands: Hit[] = []
  const add = (kind: PiiKind, m: RegExpExecArray) => cands.push({ start: m.index, end: m.index + m[0].length, kind, original: m[0] })
  for (const m of text.matchAll(EMAIL)) add('email', m as RegExpExecArray)
  for (const m of text.matchAll(IBAN)) if (ibanValid(m[0])) add('iban', m as RegExpExecArray)
  for (const m of text.matchAll(IPV4)) add('ipv4', m as RegExpExecArray)
  for (const m of text.matchAll(DIGITS)) {
    const raw = m[0]
    const hasPlus = raw.startsWith('+')
    const digits = raw.replace(/\D/g, '')
    const ctx = text.slice(Math.max(0, m.index - 20), m.index).toLowerCase()
    let kind: PiiKind | null = null
    if (!hasPlus && digits.length === 16 && parseNik(digits, todayYear).ok) kind = 'nik'
    else if (ctx.includes('npwp') && (digits.length === 15 || digits.length === 16)) kind = 'npwp'
    else kind = phoneKind(digits, hasPlus)
    // Card: 13 to 19 digits, Luhn valid, not already a NIK. 15 digits are IMEI candidates and never CARD.
    if (!kind && digits.length >= 13 && digits.length <= 19 && digits.length !== 15 && luhn(digits)) kind = 'card'
    if (kind) add(kind, m as RegExpExecArray)
  }
  // Higher priority wins on overlap (an email containing digits is not also a phone).
  const accepted: Hit[] = []
  for (const h of [...cands].sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind] || a.start - b.start)) {
    if (!accepted.some((a) => h.start < a.end && a.start < h.end)) accepted.push(h)
  }
  return accepted.sort((a, b) => a.start - b.start)
}

/** Keep the last 4 letters/digits, star the rest. Emails keep first letter and domain. IPs keep the last octet. */
export function maskValue(kind: PiiKind, v: string): string {
  if (kind === 'email') { const [l, d] = v.split('@'); return `${l[0]}***@${d}` }
  if (kind === 'ipv4') { const p = v.split('.'); return `***.***.***.${p[3]}` }
  let seen = 0
  let out = ''
  for (let i = v.length - 1; i >= 0; i--) {
    const ch = v[i]
    if (/[A-Za-z0-9]/.test(ch)) { out = (seen < 4 ? ch : '*') + out; seen++ } else out = ch + out
  }
  return out
}

/** Stable token for the same value under the same salt. */
export async function pseudonym(kind: PiiKind, v: string, salt: string): Promise<string> {
  const norm = v.replace(/[\s.()-]/g, '').toUpperCase()
  const h = await sha256Hex(`${salt}\u0000${KIND_LABEL[kind]}\u0000${norm}`)
  return `${KIND_LABEL[kind]}-${h.slice(0, 8).toUpperCase()}`
}

export async function scrub(text: string, o: { mode: Mode; salt: string; todayYear: number }): Promise<ScrubResult> {
  const hits = detect(text, o.todayYear)
  const replaced: Replaced[] = []
  for (const h of hits) {
    const replacement =
      o.mode === 'redact' ? `[${KIND_LABEL[h.kind]}]`
        : o.mode === 'mask' ? maskValue(h.kind, h.original)
          : await pseudonym(h.kind, h.original, o.salt)
    replaced.push({ ...h, replacement })
  }
  let out = ''
  let pos = 0
  const counts: Partial<Record<PiiKind, number>> = {}
  for (const r of replaced) {
    out += text.slice(pos, r.start) + r.replacement
    pos = r.end
    counts[r.kind] = (counts[r.kind] ?? 0) + 1
  }
  return { out: out + text.slice(pos), hits: replaced, counts }
}
