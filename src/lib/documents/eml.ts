/**
 * Pure .eml (RFC 5322 + MIME) reader. Works on bytes, never fetches anything.
 * Structure is parsed on a "binary" string (one char per byte) so QP/base64 bytes survive,
 * then headers and text parts are decoded to Unicode with their charset.
 */

export interface EmlHeader { name: string; value: string }
export interface EmlAttachment { name: string; type: string; size: number; bytes: Uint8Array; cid: string }
export interface EmlMessage {
  /** All top-level headers, unfolded, RFC 2047 words decoded. */
  headers: EmlHeader[]
  /** Header block as readable text (folding kept). */
  rawHeaders: string
  from: string
  to: string
  cc: string
  subject: string
  date: string
  messageId: string
  receivedHops: number
  text: string
  html: string
  attachments: EmlAttachment[]
}

interface Leaf { type: string; params: Record<string, string>; disp: string; dparams: Record<string, string>; cte: string; cid: string; bytes: Uint8Array }

export function bytesFromBinary(s: string): Uint8Array {
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff
  return out
}

export function binaryFromBytes(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return out
}

/** Decode bytes with a charset label. Unknown labels fall back to UTF-8. */
export function decodeText(bytes: Uint8Array, charset = 'utf-8'): string {
  const label = (charset || 'utf-8').trim().toLowerCase()
  try { return new TextDecoder(label).decode(bytes) } catch { return new TextDecoder('utf-8').decode(bytes) }
}

function b64ToBytes(s: string): Uint8Array {
  let clean = s.replace(/[^A-Za-z0-9+/]/g, '')
  if (clean.length % 4 === 1) clean = clean.slice(0, -1)
  while (clean.length % 4) clean += '='
  try { return bytesFromBinary(atob(clean)) } catch { return new Uint8Array(0) }
}

function qpToBytes(s: string): Uint8Array {
  const bin = s
    .replace(/[ \t]+(?=\r?\n|$)/g, '')
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
  return bytesFromBinary(bin)
}

/** Body transfer decoding: base64, quoted-printable, or raw. Input is a binary string. */
export function decodeTransfer(body: string, cte: string): Uint8Array {
  const enc = cte.trim().toLowerCase()
  if (enc === 'base64') return b64ToBytes(body)
  if (enc === 'quoted-printable') return qpToBytes(body)
  return bytesFromBinary(body)
}

/** RFC 2047 encoded words, e.g. =?UTF-8?B?...?= or =?UTF-8?Q?...?=. Whitespace between adjacent words is dropped. */
export function decodeWords(s: string): string {
  return s
    .replace(/(=\?[^?\s]+\?[BbQq]\?[^?\s]*\?=)\s+(?==\?)/g, '$1')
    .replace(/=\?([^?\s]+)\?([BbQq])\?([^?\s]*)\?=/g, (_, charset: string, enc: string, txt: string) => {
      const bytes = enc.toUpperCase() === 'B' ? b64ToBytes(txt) : qpToBytes(txt.replace(/_/g, ' '))
      return decodeText(bytes, charset.split('*')[0])
    })
}

/** Unfold (CRLF + whitespace joins lines), then split "Name: value" lines. */
export function parseHeaderBlock(block: string): EmlHeader[] {
  const out: EmlHeader[] = []
  for (const line of block.replace(/\r?\n(?=[ \t])/g, '').split(/\r?\n/)) {
    const i = line.indexOf(':')
    if (i > 0) out.push({ name: line.slice(0, i).trim(), value: line.slice(i + 1).trim() })
  }
  return out
}

/** "text/plain; charset=utf-8" -> value and lower-cased params. Handles quoted strings. */
export function parseParams(v: string): { value: string; params: Record<string, string> } {
  const semi = v.indexOf(';')
  const value = (semi < 0 ? v : v.slice(0, semi)).trim()
  const params: Record<string, string> = {}
  const re = /;\s*([^\s=;]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]*))/g
  const rest = semi < 0 ? '' : v.slice(semi)
  for (const m of rest.matchAll(re)) {
    params[m[1].toLowerCase()] = m[2] !== undefined ? m[2].replace(/\\(.)/g, '$1') : (m[3] ?? '').trim()
  }
  return { value, params }
}

/** Filename from filename= or RFC 2231 filename*=UTF-8''percent-encoded. */
function fileNameOf(p: Record<string, string>): string {
  const star = p['filename*']
  if (star) {
    const m = /^([^']*)'[^']*'(.*)$/.exec(star)
    if (m) return decodeText(bytesFromBinary(m[2].replace(/%([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))), m[1] || 'utf-8')
    return star
  }
  return decodeWords(p.filename ?? p.name ?? '')
}

const toUtf8 = (bin: string) => decodeText(bytesFromBinary(bin), 'utf-8')

function splitEntity(raw: string): { headers: EmlHeader[]; head: string; body: string } {
  const m = /\r?\n\r?\n/.exec(raw)
  const head = toUtf8(m ? raw.slice(0, m.index) : raw)
  const body = m ? raw.slice(m.index + m[0].length) : ''
  return { headers: parseHeaderBlock(head), head, body }
}

/** Split a multipart body on its boundary lines. Preamble and epilogue are dropped. */
function splitMultipart(body: string, boundary: string): string[] {
  const esc = boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(?:^|\\r?\\n)--${esc}(--)?[ \\t]*(?=\\r?\\n|$)`, 'g')
  const parts: string[] = []
  let start = -1
  for (const m of body.matchAll(re)) {
    if (start >= 0) parts.push(body.slice(start, m.index).replace(/^\r?\n/, ''))
    if (m[1]) return parts
    start = m.index + m[0].length
  }
  return parts
}

function walk(raw: string, leaves: Leaf[], depth: number): void {
  const { headers, body } = splitEntity(raw)
  const get = (n: string) => headers.find((h) => h.name.toLowerCase() === n)?.value ?? ''
  const ct = parseParams(get('content-type') || 'text/plain')
  const type = ct.value.toLowerCase() || 'text/plain'
  if (type.startsWith('multipart/') && ct.params.boundary && depth < 20) {
    for (const p of splitMultipart(body, ct.params.boundary)) walk(p, leaves, depth + 1)
    return
  }
  const cd = parseParams(get('content-disposition'))
  const cte = get('content-transfer-encoding')
  leaves.push({
    type, params: ct.params, disp: cd.value.toLowerCase(), dparams: cd.params,
    cte, cid: get('content-id'), bytes: decodeTransfer(body, cte),
  })
}

const EXT: Record<string, string> = {
  'application/pdf': '.pdf', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif',
  'text/plain': '.txt', 'text/html': '.html', 'message/rfc822': '.eml', 'text/calendar': '.ics',
}

// ponytail: cid images are listed as attachments, not drawn inline; RFC 2231 continuations (filename*0=) not joined. Add when a real mail needs them.
/** Parse a whole .eml file. Never throws on odd input; missing parts come back empty. */
export function parseEml(bytes: Uint8Array): EmlMessage {
  const raw = binaryFromBytes(bytes)
  const top = splitEntity(raw)
  const leaves: Leaf[] = []
  walk(raw, leaves, 0)

  const hv = (name: string) => decodeWords(top.headers.find((h) => h.name.toLowerCase() === name)?.value ?? '')
  const isBody = (l: Leaf) => l.disp !== 'attachment' && !fileNameOf({ ...l.dparams, ...l.params }) && (l.type === 'text/plain' || l.type === 'text/html')
  const firstBody = (type: string) => {
    const l = leaves.find((x) => x.type === type && isBody(x))
    return l ? decodeText(l.bytes, l.params.charset) : ''
  }

  const attachments: EmlAttachment[] = []
  for (const l of leaves) {
    if (isBody(l)) continue
    const name = fileNameOf({ ...l.dparams, ...l.params }) || `attachment-${attachments.length + 1}${EXT[l.type] ?? ''}`
    attachments.push({ name, type: l.type, size: l.bytes.length, bytes: l.bytes, cid: l.cid.replace(/^<|>$/g, '') })
  }

  return {
    headers: top.headers.map((h) => ({ name: h.name, value: decodeWords(h.value) })),
    rawHeaders: top.head,
    from: hv('from'),
    to: hv('to'),
    cc: hv('cc'),
    subject: hv('subject'),
    date: hv('date'),
    messageId: hv('message-id'),
    receivedHops: top.headers.filter((h) => h.name.toLowerCase() === 'received').length,
    text: firstBody('text/plain'),
    html: firstBody('text/html'),
    attachments,
  }
}

/** Small sample for "Load sample" and tests. Fictional names only. */
export const SAMPLE_EML = [
  'Received: from mx1.example.test by mx2.example.test; Mon, 22 Dec 2026 08:00:00 +0700',
  'Received: from client.example.test by mx1.example.test; Mon, 22 Dec 2026 07:59:00 +0700',
  'From: =?UTF-8?Q?Ani_Lestari?= <ani@example.test>',
  'To: budi@example.test',
  'Cc: legal@example.test,',
  ' tim@example.test',
  'Subject: =?UTF-8?B?UmFwYXQgbWluZ2d1YW4=?=',
  'Date: Mon, 22 Dec 2026 08:00:00 +0700',
  'Message-ID: <sample-1@example.test>',
  'MIME-Version: 1.0',
  'Content-Type: multipart/mixed; boundary="BOUND"',
  '',
  '--BOUND',
  'Content-Type: multipart/alternative; boundary="ALT"',
  '',
  '--ALT',
  'Content-Type: text/plain; charset=utf-8',
  'Content-Transfer-Encoding: quoted-printable',
  '',
  'Halo Budi, rapat dipindah ke Kamis caf=C3=A9 jam 10.',
  '',
  '--ALT',
  'Content-Type: text/html; charset=utf-8',
  'Content-Transfer-Encoding: 7bit',
  '',
  '<p>Halo Budi, rapat dipindah ke Kamis.</p><img src="https://remote.example.test/x.png">',
  '--ALT--',
  '--BOUND',
  'Content-Type: text/plain; name="catatan.txt"',
  'Content-Disposition: attachment; filename="catatan.txt"',
  'Content-Transfer-Encoding: base64',
  '',
  'SGFsIGluaSBhZGFsYWggY2F0YXRhbi4=',
  '--BOUND--',
  '',
].join('\r\n')
