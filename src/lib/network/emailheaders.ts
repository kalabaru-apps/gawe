/**
 * Email header analysis: Received hop trace, Authentication-Results, From vs Return-Path.
 * Works on already-parsed headers. Never contacts any server. Pure logic, no DOM, no React.
 */
import { parseHeaderBlock } from '../documents/eml.ts'
import type { EmlHeader } from '../documents/eml.ts'

export interface Msg { en: string; id: string }
export interface Hop {
  from: string
  by: string
  ips: string[]
  time: number | null
  /** Seconds since the previous hop. null for the first hop or when a time is missing. */
  delaySec: number | null
}
export interface Finding { level: 'ok' | 'info' | 'warn' | 'fail'; msg: Msg }
export interface Analysis {
  hops: Hop[]
  transitSec: number | null
  auth: { spf: string | null; dkim: string | null; dmarc: string | null }
  fromDomain: string
  returnPathDomain: string
  dkimDomains: string[]
  findings: Finding[]
}

export const parseRawHeaders = (text: string): EmlHeader[] => parseHeaderBlock(text)

/** All values of a header name, top of the message first. */
export function headerValues(headers: EmlHeader[], name: string): string[] {
  const n = name.toLowerCase()
  return headers.filter((h) => h.name.toLowerCase() === n).map((h) => h.value)
}

/** Domain of the first address in a header value. "" when none. */
export function addrDomain(value: string): string {
  const m = /<([^>]+)>/.exec(value)
  const addr = (m ? m[1] : value).trim().replace(/^"|"$/g, '')
  const at = addr.lastIndexOf('@')
  return at < 0 ? '' : addr.slice(at + 1).replace(/[\s>"]/g, '').toLowerCase()
}

/** Received lines, oldest hop first. Each hop has from, by, IPs in brackets and the time after the last ";". */
export function extractHops(headers: EmlHeader[]): Hop[] {
  const raw = headerValues(headers, 'Received').slice().reverse()
  const parsed = raw.map((v) => {
    const from = /^from\s+(\S+)/i.exec(v)?.[1] ?? ''
    const by = /\bby\s+(\S+)/i.exec(v)?.[1] ?? ''
    const ips = [...v.matchAll(/\[([0-9a-fA-F:.]+)\]/g)].map((m) => m[1])
    const stamp = v.slice(v.lastIndexOf(';') + 1).trim()
    const t = stamp && v.includes(';') ? Date.parse(stamp) : NaN
    return { from, by, ips, time: Number.isNaN(t) ? null : t }
  })
  return parsed.map((h, i) => ({
    ...h,
    delaySec: i === 0 || h.time === null || parsed[i - 1].time === null
      ? null
      : Math.round(((h.time as number) - (parsed[i - 1].time as number)) / 1000),
  }))
}

const AUTH_WORD = /\b(pass|fail|softfail|neutral|none|temperror|permerror|policy|bestguesspass)\b/i

/** First result per method from Authentication-Results, falling back to Received-SPF for SPF. */
export function authResults(headers: EmlHeader[]): Analysis['auth'] {
  const out: Analysis['auth'] = { spf: null, dkim: null, dmarc: null }
  for (const v of headerValues(headers, 'Authentication-Results')) {
    for (const m of v.matchAll(/\b(spf|dkim|dmarc)=([a-z]+)/gi)) {
      const k = m[1].toLowerCase() as keyof Analysis['auth']
      if (out[k] === null && AUTH_WORD.test(m[2])) out[k] = m[2].toLowerCase()
    }
  }
  if (out.spf === null) {
    const rs = headerValues(headers, 'Received-SPF')[0]
    const word = rs ? /^\s*([a-z]+)/i.exec(rs)?.[1]?.toLowerCase() : undefined
    if (word && AUTH_WORD.test(word)) out.spf = word
  }
  return out
}

const aligned = (a: string, b: string) => !!a && !!b && (a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`))

export function analyzeHeaders(headers: EmlHeader[]): Analysis {
  const hops = extractHops(headers)
  const first = hops.find((h) => h.time !== null)
  const last = [...hops].reverse().find((h) => h.time !== null)
  const transitSec = first && last && first !== last ? Math.round(((last.time as number) - (first.time as number)) / 1000) : null
  const auth = authResults(headers)
  const fromDomain = addrDomain(headerValues(headers, 'From')[0] ?? '')
  const returnPathDomain = addrDomain(headerValues(headers, 'Return-Path')[0] ?? '')
  const dkimDomains = headerValues(headers, 'DKIM-Signature')
    .map((s) => /(?:^|;)\s*d=([^;\s]+)/i.exec(s)?.[1]?.toLowerCase() ?? '')
    .filter(Boolean)
  const findings: Finding[] = []

  const verdict = (name: string, v: string | null, idName: string): Finding => {
    if (v === null) return { level: 'warn', msg: { en: `${name}: no result in the headers`, id: `${idName}: tidak ada hasil di header` } }
    if (v === 'pass') return { level: 'ok', msg: { en: `${name}: pass`, id: `${idName}: lulus` } }
    if (['fail', 'permerror'].includes(v)) return { level: 'fail', msg: { en: `${name}: ${v}`, id: `${idName}: ${v === 'fail' ? 'gagal' : 'permerror'}` } }
    return { level: 'warn', msg: { en: `${name}: ${v}`, id: `${idName}: ${v}` } }
  }
  findings.push(verdict('SPF', auth.spf, 'SPF'), verdict('DKIM', auth.dkim, 'DKIM'), verdict('DMARC', auth.dmarc, 'DMARC'))

  if (fromDomain && returnPathDomain && fromDomain !== returnPathDomain) {
    findings.push({ level: 'info', msg: { en: `From (${fromDomain}) and Return-Path (${returnPathDomain}) differ. Common for newsletters. DMARC still passes if SPF or DKIM aligns with From.`, id: `From (${fromDomain}) dan Return-Path (${returnPathDomain}) berbeda. Umum untuk newsletter. DMARC tetap lulus jika SPF atau DKIM selaras dengan From.` } })
  }
  if (fromDomain && dkimDomains.length && !dkimDomains.some((d) => aligned(d, fromDomain))) {
    findings.push({ level: 'warn', msg: { en: `No DKIM signing domain (d=) matches the From domain ${fromDomain}`, id: `Tidak ada domain penandatangan DKIM (d=) yang cocok dengan domain From ${fromDomain}` } })
  }
  const skew = hops.find((h) => h.delaySec !== null && h.delaySec < 0)
  if (skew) findings.push({ level: 'warn', msg: { en: `Clock skew: a hop is earlier than the one before it (${skew.from || 'unknown'})`, id: `Jam tidak sinkron: satu hop lebih awal dari hop sebelumnya (${skew.from || 'tidak diketahui'})` } })
  const slow = hops.find((h) => h.delaySec !== null && h.delaySec > 300)
  if (slow) findings.push({ level: 'info', msg: { en: `Slow hop: ${slow.delaySec} s from ${slow.from || 'unknown'}`, id: `Hop lambat: ${slow.delaySec} dtk dari ${slow.from || 'tidak diketahui'}` } })
  if (hops.length === 0) findings.push({ level: 'warn', msg: { en: 'No Received headers. This may be a draft or a copied subset.', id: 'Tidak ada header Received. Mungkin draf atau salinan sebagian.' } })

  return { hops, transitSec, auth, fromDomain, returnPathDomain, dkimDomains, findings }
}
