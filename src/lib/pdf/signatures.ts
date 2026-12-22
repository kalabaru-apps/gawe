// PDF digital signature inspection: scan raw bytes for /ByteRange, check coverage, parse CMS, compare digests.
// Inspects only. Certificate trust chains and revocation are NOT checked.
// ponytail: '.ts' suffix keeps node-run checks working; drop it and the ignore once the check script runs through a bundler
/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */
// @ts-ignore
import { children, content, intHex, nameGet, nameToString, oidOf, parseName, parseTime, raw, readNode, type DerNode } from './der.ts'

export type Rng = [number, number, number, number]

export interface RawSignature {
  byteRange: Rng
  /** True when bytes [a+b, c) are exactly one `<hex>` string. */
  gapOk: boolean
  contents: Uint8Array
  filter: string
  subFilter: string
  name: string
  reason: string
  location: string
  contactInfo: string
  m: string
}

export interface CertInfo {
  subject: [string, string][]
  issuer: [string, string][]
  issuerRaw: Uint8Array
  serial: string
  notBefore: Date | null
  notAfter: Date | null
  spki: Uint8Array
}

export interface CmsInfo {
  digestAlgOid: string
  digestName: string
  /** WebCrypto hash name, or '' when unsupported. */
  hashName: string
  messageDigest: Uint8Array | null
  signingTime: Date | null
  signer: CertInfo | null
  certs: CertInfo[]
  signatureAlgOid: string
  signedAttrsDer: Uint8Array | null
  signature: Uint8Array | null
  /** Bytes the CMS blob really uses (the rest of /Contents is zero padding). */
  usedBytes: number
}

export interface Finding { level: 'ok' | 'warn' | 'bad'; text: string }

export interface Coverage {
  revision: number
  wholeFile: boolean
  trailing: number
  laterCovers: boolean | null
  findings: Finding[]
}

export type Status = 'intact' | 'changed' | 'warning' | 'unknown'

export interface SigReport {
  revision: number
  raw: RawSignature
  coverage: Coverage
  cms: CmsInfo | null
  cmsError: string
  digest: 'match' | 'mismatch' | 'unchecked'
  digestText: string
  math: 'valid' | 'invalid' | 'not-checked'
  mathText: string
  signerName: string
  signedAt: Date | null
  signedAtSource: string
  certValidAtSigning: boolean | null
  status: Status
  headline: string
}

export interface InspectResult {
  isPdf: boolean
  encrypted: boolean
  fileLength: number
  signatures: SigReport[]
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const p2 = (n: number) => String(n).padStart(2, '0')

export function formatDate(d: Date | null): string {
  if (!d) return '-'
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())} UTC`
}

/** "D:YYYYMMDDHHmmSS+HH'mm'" to a readable string plus the instant. Null when it does not look like a PDF date. */
export function parsePdfDate(s: string): { date: Date; text: string } | null {
  const m = /^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?(Z|[+-]\d{2}(?:'?\d{2}'?)?)?/.exec(s.trim())
  if (!m) return null
  const [Y, Mo, D, H, Mi, S] = [m[1], m[2] ?? '01', m[3] ?? '01', m[4] ?? '00', m[5] ?? '00', m[6] ?? '00'].map(Number)
  let t = Date.UTC(Y, Mo - 1, D, H, Mi, S)
  let tzText = ''
  const z = m[7]
  if (z) {
    if (z === 'Z') tzText = ' (UTC)'
    else {
      const sign = z[0] === '-' ? -1 : 1
      const digits = z.slice(1).replace(/'/g, '')
      const hh = Number(digits.slice(0, 2))
      const mm = Number(digits.slice(2, 4) || 0)
      t -= sign * (hh * 60 + mm) * 60000
      tzText = ` (UTC${z[0]}${p2(hh)}:${p2(mm)})`
    }
  }
  if (Number.isNaN(t)) return null
  return { date: new Date(t), text: `${D} ${MONTHS[Mo - 1] ?? '?'} ${Y}, ${p2(H)}:${p2(Mi)}${tzText}` }
}

// ---------- raw scanning ----------

export function latin1(b: Uint8Array, from: number, to: number): string {
  let s = ''
  const end = Math.min(to, b.length)
  for (let i = Math.max(0, from); i < end; i += 8192) s += String.fromCharCode(...b.subarray(i, Math.min(i + 8192, end)))
  return s
}

export function indexOfAscii(b: Uint8Array, token: string, from = 0): number {
  const n = token.length
  const c0 = token.charCodeAt(0)
  outer: for (let i = from; i <= b.length - n; i++) {
    if (b[i] !== c0) continue
    for (let j = 1; j < n; j++) if (b[i + j] !== token.charCodeAt(j)) continue outer
    return i
  }
  return -1
}

function hexToBytes(h: string): Uint8Array {
  const clean = h.replace(/\s+/g, '')
  const out = new Uint8Array(Math.floor(clean.length / 2))
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16)
  return out
}

function pdfStringAt(d: string, pos: number): string {
  let out = ''
  if (d[pos] === '<') {
    const end = d.indexOf('>', pos)
    out = String.fromCharCode(...hexToBytes(d.slice(pos + 1, end < 0 ? d.length : end)))
  } else {
    let depth = 0
    for (let i = pos; i < d.length; i++) {
      const c = d[i]
      if (c === '\\') {
        const n = d[++i]
        if (n === 'n') out += '\n'
        else if (n === 'r') out += '\r'
        else if (n === 't') out += '\t'
        else if (n === 'b') out += '\b'
        else if (n === 'f') out += '\f'
        else if (n >= '0' && n <= '7') {
          let o = n
          while (o.length < 3 && d[i + 1] >= '0' && d[i + 1] <= '7') o += d[++i]
          out += String.fromCharCode(parseInt(o, 8) & 255)
        } else if (n === '\r') { if (d[i + 1] === '\n') i++ } else if (n !== '\n') out += n ?? ''
      } else if (c === '(') { if (depth++ > 0) out += c } else if (c === ')') { if (--depth === 0) break; out += c } else out += c
    }
  }
  if (out.charCodeAt(0) === 0xfe && out.charCodeAt(1) === 0xff) {
    let s = ''
    for (let i = 2; i + 1 < out.length; i += 2) s += String.fromCharCode((out.charCodeAt(i) << 8) | out.charCodeAt(i + 1))
    return s
  }
  return out
}

function getString(d: string, key: string): string {
  const m = new RegExp(`/${key}\\s*([(<])`).exec(d)
  return m ? pdfStringAt(d, m.index + m[0].length - 1) : ''
}

function getName(d: string, key: string): string {
  return new RegExp(`/${key}\\s*/([^\\s/<>\\[\\]()]+)`).exec(d)?.[1] ?? ''
}

const stripHex = (s: string) => s.replace(/<[0-9A-Fa-f\s]{64,}>/g, '<>')

/** Text of the dictionary that contains offset idx, with giant hex strings blanked. */
function enclosingDict(bytes: Uint8Array, idx: number): string {
  const WIN = 80000
  const before = stripHex(latin1(bytes, idx - WIN, idx))
  const after = stripHex(latin1(bytes, idx, idx + WIN))
  let start = 0
  let depth = 0
  for (let i = before.length - 2; i >= 0; i--) {
    if (before[i] === '>' && before[i + 1] === '>') { depth++; i-- } else if (before[i] === '<' && before[i + 1] === '<') {
      if (depth === 0) { start = i; break }
      depth--; i--
    }
  }
  let end = after.length
  depth = 0
  for (let i = 0; i < after.length - 1; i++) {
    if (after[i] === '<' && after[i + 1] === '<') { depth++; i++ } else if (after[i] === '>' && after[i + 1] === '>') {
      if (depth === 0) { end = i; break }
      depth--; i++
    }
  }
  return before.slice(start) + after.slice(0, end)
}

export function isPdfBytes(b: Uint8Array): boolean {
  return indexOfAscii(b.subarray(0, Math.min(b.length, 1024)), '%PDF-') >= 0
}

export function findSignatures(bytes: Uint8Array): RawSignature[] {
  const out: RawSignature[] = []
  let from = 0
  for (;;) {
    const idx = indexOfAscii(bytes, '/ByteRange', from)
    if (idx < 0) break
    from = idx + 10
    const m = /^\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/.exec(latin1(bytes, from, from + 200))
    if (!m) continue
    const byteRange = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])] as Rng
    const [a, b, c] = byteRange
    const s = a + b
    // ponytail: contents found only through the ByteRange gap; add a /Contents text search when a writer leaves odd gaps
    const gapOk = c > s + 1 && c <= bytes.length && bytes[s] === 0x3c && bytes[c - 1] === 0x3e
    const contents = gapOk ? hexToBytes(latin1(bytes, s + 1, c - 1)) : new Uint8Array(0)
    const d = enclosingDict(bytes, idx)
    out.push({
      byteRange, gapOk, contents,
      filter: getName(d, 'Filter'),
      subFilter: getName(d, 'SubFilter'),
      name: getString(d, 'Name'),
      reason: getString(d, 'Reason'),
      location: getString(d, 'Location'),
      contactInfo: getString(d, 'ContactInfo'),
      m: getString(d, 'M'),
    })
  }
  return out
}

// ---------- coverage ----------

const endOf = (s: RawSignature) => s.byteRange[2] + s.byteRange[3]

/** Revision order is by end offset. Result is parallel to the input array. */
export function analyzeCoverage(sigs: RawSignature[], fileLength: number): Coverage[] {
  const order = sigs.map((_, i) => i).sort((x, y) => endOf(sigs[x]) - endOf(sigs[y]) || x - y)
  return sigs.map((s, i) => {
    const [a, b, c, d] = s.byteRange
    const end = c + d
    const findings: Finding[] = []
    if (a === 0) findings.push({ level: 'ok', text: 'Range starts at the first byte of the file.' })
    else findings.push({ level: 'bad', text: `Range starts at byte ${a}, not 0, so the file header is not covered.` })
    if (a + b > c) findings.push({ level: 'bad', text: 'The two signed ranges overlap, which is not valid.' })
    else if (!s.gapOk) findings.push({ level: 'bad', text: 'The gap between the two ranges is not exactly one <hex> signature string.' })
    else findings.push({ level: 'ok', text: `The gap (${c - a - b} bytes) is exactly the signature data.` })
    let trailing = 0
    let laterCovers: boolean | null = null
    let wholeFile = false
    if (end > fileLength) findings.push({ level: 'bad', text: 'The range reaches past the end of the file (file is truncated or the range is forged).' })
    else if (end === fileLength) {
      wholeFile = true
      findings.push({ level: 'ok', text: 'Covers the whole file.' })
    } else {
      trailing = fileLength - end
      laterCovers = sigs.some((o, j) => j !== i && endOf(o) === fileLength && endOf(o) > end)
      if (laterCovers) findings.push({ level: 'ok', text: `${trailing} bytes follow this signature, and a later signature covers them (normal for counter-signing or incremental saves).` })
      else findings.push({ level: 'warn', text: `${trailing} bytes were added after this signature and no later signature covers them. Possible edit after signing.` })
    }
    return { revision: order.indexOf(i) + 1, wholeFile, trailing, laterCovers, findings }
  })
}

// ---------- CMS ----------

const DIGESTS: Record<string, [string, string]> = {
  '1.3.14.3.2.26': ['SHA-1', 'SHA-1'],
  '2.16.840.1.101.3.4.2.1': ['SHA-256', 'SHA-256'],
  '2.16.840.1.101.3.4.2.2': ['SHA-384', 'SHA-384'],
  '2.16.840.1.101.3.4.2.3': ['SHA-512', 'SHA-512'],
  '2.16.840.1.101.3.4.2.4': ['SHA-224', ''],
}

const RSA_OIDS = new Set([
  '1.2.840.113549.1.1.1', '1.2.840.113549.1.1.5', '1.2.840.113549.1.1.11', '1.2.840.113549.1.1.12', '1.2.840.113549.1.1.13', '1.2.840.113549.1.1.14',
])

export function parseCert(n: DerNode): CertInfo {
  const tbs = children(children(n)[0])
  const i = tbs[0].cls === 2 && tbs[0].tag === 0 ? 1 : 0
  const validity = children(tbs[i + 3])
  return {
    serial: intHex(tbs[i]),
    issuerRaw: raw(tbs[i + 2]),
    issuer: parseName(tbs[i + 2]),
    notBefore: parseTime(validity[0]),
    notAfter: parseTime(validity[1]),
    subject: parseName(tbs[i + 4]),
    spki: raw(tbs[i + 5]),
  }
}

const sameBytes = (x: Uint8Array, y: Uint8Array) => x.length === y.length && x.every((v, i) => v === y[i])

export function parseCms(b: Uint8Array): CmsInfo {
  const top = readNode(b)
  const ci = children(top)
  if (ci.length < 2 || oidOf(ci[0]) !== '1.2.840.113549.1.7.2') throw new Error('Not CMS SignedData')
  const f = children(children(ci[1])[0])
  const certNode = f.find((n) => n.cls === 2 && n.tag === 0)
  const certs: CertInfo[] = []
  if (certNode) {
    for (const c of children(certNode)) {
      try { certs.push(parseCert(c)) } catch { /* skip non-certificate choices */ }
    }
  }
  const signerInfos = f[f.length - 1]
  const first = children(signerInfos)[0]
  if (!first) throw new Error('SignedData has no signer')
  const si = children(first)
  const digestAlgOid = oidOf(children(si[2])[0])
  const [digestName, hashName] = DIGESTS[digestAlgOid] ?? [digestAlgOid, '']
  let k = 3
  let attrsNode: DerNode | null = null
  if (si[k].cls === 2 && si[k].tag === 0) attrsNode = si[k++]
  const signatureAlgOid = oidOf(children(si[k])[0])
  const sigNode = si[k + 1]
  let messageDigest: Uint8Array | null = null
  let signingTime: Date | null = null
  let signedAttrsDer: Uint8Array | null = null
  if (attrsNode) {
    signedAttrsDer = raw(attrsNode).slice()
    signedAttrsDer[0] = 0x31
    for (const attr of children(attrsNode)) {
      const [o, vals] = children(attr)
      const oid = oidOf(o)
      const v = vals && children(vals)[0]
      if (!v) continue
      if (oid === '1.2.840.113549.1.9.4') messageDigest = content(v).slice()
      else if (oid === '1.2.840.113549.1.9.5') signingTime = parseTime(v)
    }
  }
  let signer: CertInfo | null = null
  const sid = si[1]
  if (sid.tag === 0x10 && sid.cls === 0) {
    const [iss, ser] = children(sid)
    if (iss && ser) {
      const issRaw = raw(iss)
      const serial = intHex(ser)
      signer = certs.find((c) => c.serial === serial && sameBytes(c.issuerRaw, issRaw)) ?? null
    }
  }
  signer ??= certs[0] ?? null
  return {
    digestAlgOid, digestName, hashName, messageDigest, signingTime, signer, certs, signatureAlgOid, signedAttrsDer,
    signature: sigNode ? content(sigNode).slice() : null,
    usedBytes: top.end,
  }
}

function signedBytes(bytes: Uint8Array, r: Rng): Uint8Array {
  const [a, b, c, d] = r
  const out = new Uint8Array(b + d)
  out.set(bytes.subarray(a, a + b), 0)
  out.set(bytes.subarray(c, c + d), b)
  return out
}

// ---------- inspection ----------

const toArrayBuffer = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer

async function verifyRsa(cms: CmsInfo, data: Uint8Array): Promise<{ math: SigReport['math']; text: string }> {
  if (!cms.signature) return { math: 'not-checked', text: 'Signature math: not checked (no signature value).' }
  if (!RSA_OIDS.has(cms.signatureAlgOid) || !cms.hashName || !cms.signer) {
    return { math: 'not-checked', text: `Signature math: not checked (only RSA PKCS#1 v1.5 is supported here, found ${cms.signatureAlgOid}).` }
  }
  try {
    const key = await crypto.subtle.importKey('spki', toArrayBuffer(cms.signer.spki), { name: 'RSASSA-PKCS1-v1_5', hash: cms.hashName }, false, ['verify'])
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, toArrayBuffer(cms.signature), toArrayBuffer(data))
    return ok
      ? { math: 'valid', text: 'Signature math checked: the RSA signature matches the signer certificate key.' }
      : { math: 'invalid', text: 'Signature math FAILED: the signature does not match the signer certificate key.' }
  } catch {
    return { math: 'not-checked', text: 'Signature math: not checked (the certificate key could not be read).' }
  }
}

function signerLabel(raw: RawSignature, cms: CmsInfo | null): string {
  if (cms?.signer) {
    const cn = nameGet(cms.signer.subject, 'CN')
    return cn || nameGet(cms.signer.subject, 'O') || nameToString(cms.signer.subject) || raw.name
  }
  return raw.name
}

export async function inspectPdf(bytes: Uint8Array): Promise<InspectResult> {
  const fileLength = bytes.length
  if (!isPdfBytes(bytes)) return { isPdf: false, encrypted: false, fileLength, signatures: [] }
  const encrypted = indexOfAscii(bytes, '/Encrypt') >= 0
  const found = findSignatures(bytes)
  const cov = analyzeCoverage(found, fileLength)
  const signatures: SigReport[] = []
  for (let i = 0; i < found.length; i++) {
    const rawSig = found[i]
    const coverage = cov[i]
    let cms: CmsInfo | null = null
    let cmsError = ''
    try {
      if (rawSig.contents.length === 0) throw new Error('No signature data found in the gap')
      cms = parseCms(rawSig.contents)
    } catch (e) {
      cmsError = e instanceof Error ? e.message : 'Unreadable signature data'
    }
    let digest: SigReport['digest'] = 'unchecked'
    let digestText = 'Digest not checked.'
    let math: SigReport['math'] = 'not-checked'
    let mathText = 'Signature math: not checked.'
    const rangeOk = rawSig.gapOk && rawSig.byteRange[0] === 0 && rawSig.byteRange[2] + rawSig.byteRange[3] <= fileLength
    if (cms && rangeOk) {
      const data = signedBytes(bytes, rawSig.byteRange)
      if (cms.messageDigest && cms.hashName) {
        const got = new Uint8Array(await crypto.subtle.digest(cms.hashName, toArrayBuffer(data)))
        if (sameBytes(got, cms.messageDigest)) {
          digest = 'match'
          digestText = `Document digest matches the signature (file unchanged in the signed range, ${cms.digestName}).`
        } else {
          digest = 'mismatch'
          digestText = 'DOES NOT MATCH: the signed content changed.'
        }
      } else if (!cms.messageDigest && cms.signedAttrsDer) digestText = 'Digest not checked: the signature has no messageDigest attribute.'
      else if (!cms.hashName) digestText = `Digest not checked: ${cms.digestName} is not supported by this browser API.`
      else digestText = 'Digest not checked: the signature signs the document directly (no signed attributes).'
      ;({ math, text: mathText } = await verifyRsa(cms, cms.signedAttrsDer ?? data))
    } else if (cms) digestText = 'Digest not checked: the signed ranges are not valid.'

    const signedAtPdf = parsePdfDate(rawSig.m)
    const signedAt = cms?.signingTime ?? signedAtPdf?.date ?? null
    const signedAtSource = cms?.signingTime ? 'signed attribute' : signedAtPdf ? '/M entry (claimed by the signer)' : ''
    const certValidAtSigning = cms?.signer && signedAt && cms.signer.notBefore && cms.signer.notAfter
      ? signedAt >= cms.signer.notBefore && signedAt <= cms.signer.notAfter
      : null

    const covBad = coverage.findings.some((f) => f.level === 'bad')
    const covWarn = coverage.findings.some((f) => f.level === 'warn')
    let status: Status
    if (digest === 'mismatch' || math === 'invalid') status = 'changed'
    else if (!cms || covBad) status = 'warning'
    else if (digest === 'match' && !covWarn) status = 'intact'
    else status = digest === 'match' ? 'warning' : 'unknown'

    const who = signerLabel(rawSig, cms)
    const when = signedAt ? ` on ${formatDate(signedAt).replace(/, .*$/, '')}` : ''
    const n = coverage.revision
    const headline =
      status === 'intact' ? `Signature ${n}: intact${who ? `, signed by ${who}` : ''}${when}`
      : status === 'changed' ? `Signature ${n}: content changed after signing${who ? ` (claims ${who})` : ''}`
      : status === 'warning' ? `Signature ${n}: warning, ${!cms ? 'signature data unreadable' : covWarn && !covBad ? 'bytes added after signing' : 'range problem'}${who ? ` (${who})` : ''}`
      : `Signature ${n}: could not be fully checked${who ? ` (${who})` : ''}`

    signatures.push({
      revision: coverage.revision, raw: rawSig, coverage, cms, cmsError, digest, digestText, math, mathText,
      signerName: who, signedAt, signedAtSource, certValidAtSigning, status, headline,
    })
  }
  signatures.sort((x, y) => x.revision - y.revision)
  return { isPdf: true, encrypted, fileLength, signatures }
}

export function summaryLines(r: InspectResult): string[] {
  if (!r.isPdf) return ['This file is not a PDF.']
  if (r.signatures.length === 0) return ['No digital signature found in this file.']
  const n = r.signatures.length
  return [`${n} signature${n === 1 ? '' : 's'} found.`, ...r.signatures.map((s) => s.headline)]
}

const certLine = (c: CertInfo) =>
  `${nameToString(c.subject) || '(no subject)'} | issuer ${nameToString(c.issuer) || '-'} | serial ${c.serial} | valid ${formatDate(c.notBefore)} to ${formatDate(c.notAfter)}`

export function buildReport(r: InspectResult, fileName: string): string {
  const L = [`PDF signature report: ${fileName}`, 'Inspection only: certificate trust and revocation are NOT validated.', '']
  L.push(...summaryLines(r))
  if (r.encrypted) L.push('Note: the file declares encryption (/Encrypt).')
  for (const s of r.signatures) {
    const g = s.raw
    L.push('', `== Revision ${s.revision}: ${s.status.toUpperCase()} ==`)
    L.push(`ByteRange: [${g.byteRange.join(' ')}]`)
    L.push(`Filter: ${g.filter || '-'}  SubFilter: ${g.subFilter || '-'}`)
    for (const [k, v] of [['Name', g.name], ['Reason', g.reason], ['Location', g.location], ['Contact', g.contactInfo]] as const) if (v) L.push(`${k}: ${v}`)
    if (g.m) L.push(`Signing time (/M): ${parsePdfDate(g.m)?.text ?? g.m}`)
    if (s.signedAt) L.push(`Signed at: ${formatDate(s.signedAt)} (${s.signedAtSource})`)
    for (const f of s.coverage.findings) L.push(`[${f.level}] ${f.text}`)
    L.push(s.digestText, s.mathText)
    if (s.cmsError) L.push(`Signature data: ${s.cmsError}`)
    if (s.cms?.signer) {
      L.push(`Signer certificate: ${certLine(s.cms.signer)}`)
      if (s.certValidAtSigning !== null) L.push(`Certificate was ${s.certValidAtSigning ? 'valid' : 'NOT valid'} at signing time.`)
    }
    if (s.cms && s.cms.certs.length) {
      L.push(`Embedded certificates (${s.cms.certs.length}):`)
      for (const c of s.cms.certs) L.push(`  - ${certLine(c)}`)
    }
  }
  return L.join('\n')
}
