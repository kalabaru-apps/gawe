/** WhatsApp helpers: Indonesian number normalization, wa.me links, contact sheet. No API, no sending. */
import { parseCsv, csvCell } from './csv.ts'

export type PhoneResult = { ok: true; value: string } | { ok: false; error: 'empty' | 'prefix' | 'length' }

/** 08xx, 8xx, +62 8xx and 628xx all become 628xx. Only Indonesian mobile-style numbers pass. */
export function normalizeIdPhone(raw: string): PhoneResult {
  let s = raw.trim().replace(/[\s\-().]/g, '')
  if (s.startsWith('+')) s = s.slice(1)
  if (s.startsWith('00')) s = s.slice(2)
  if (!s) return { ok: false, error: 'empty' }
  if (s.startsWith('0')) s = `62${s.slice(1)}`
  else if (s.startsWith('8')) s = `62${s}`
  if (!/^\d+$/.test(s) || !s.startsWith('62')) return { ok: false, error: 'prefix' }
  if (!/^8\d{8,11}$/.test(s.slice(2))) return { ok: false, error: 'length' }
  return { ok: true, value: s }
}

export function fillTemplate(tpl: string, name: string): string {
  return tpl.replace(/\{\{\s*nama\s*\}\}/gi, name)
}

export function waLink(phone: string, text = ''): string {
  const base = `https://wa.me/${phone}`
  return text ? `${base}?text=${encodeURIComponent(text)}` : base
}

export interface Contact { name: string; raw: string }

/** First row is a header when it names a name column and a phone column; otherwise column 1 is name, column 2 phone. */
export function readContacts(text: string): Contact[] {
  const rows = parseCsv(text).filter((r) => r.some((c) => c.trim()))
  if (rows.length === 0) return []
  const head = rows[0].map((c) => c.toLowerCase())
  const ni = head.findIndex((c) => /nama|name/.test(c))
  const pi = head.findIndex((c) => /hp|telp|phone|nomor|whatsapp|\bwa\b/.test(c))
  const hasHeader = ni >= 0 && pi >= 0
  const n = hasHeader ? ni : 0
  const p = hasHeader ? pi : 1
  return (hasHeader ? rows.slice(1) : rows).map((r) => ({ name: (r[n] ?? '').trim(), raw: (r[p] ?? '').trim() }))
}

export interface BroadcastRow {
  name: string
  phone: string
  message: string
  link: string
  status: 'ok' | 'optout' | 'invalid'
  error?: string
}

/** optOut holds normalized numbers (628...). */
export function buildBroadcast(contacts: Contact[], template: string, optOut: Set<string>): BroadcastRow[] {
  return contacts.map((c) => {
    const res = normalizeIdPhone(c.raw)
    if (!res.ok) return { name: c.name, phone: c.raw, message: '', link: '', status: 'invalid', error: res.error }
    const message = fillTemplate(template, c.name || 'Kak')
    const link = waLink(res.value, message)
    return { name: c.name, phone: res.value, message, link, status: optOut.has(res.value) ? 'optout' : 'ok' }
  })
}

export function broadcastCsv(rows: BroadcastRow[]): string {
  const head = 'name,phone,status,link'
  const lines = rows.map((r) => [r.name, r.phone, r.status, r.link].map(csvCell).join(','))
  return [head, ...lines].join('\r\n') + '\r\n'
}
