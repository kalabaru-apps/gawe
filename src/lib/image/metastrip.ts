/** Find and remove metadata segments (EXIF, XMP, IPTC, C2PA, PNG text) in JPEG/PNG/WebP bytes. Pure: no re-encoding. */

export type Kind = 'exif' | 'xmp' | 'iptc' | 'c2pa' | 'text' | 'comment' | 'time'
export interface Finding {
  kind: Kind
  label: string // e.g. "PNG tEXt 'parameters'"
  bytes: number
  /** the segment looks like an AI generator record or declares AI-generated media */
  ai: boolean
  /** plain-words sentence for the user */
  plain: string
}
export type Format = 'jpeg' | 'png' | 'webp' | 'other'

const dec = (b: Uint8Array, s: number, n: number) => { let o = ''; for (let i = s; i < Math.min(b.length, s + n); i++) o += String.fromCharCode(b[i]); return o }
const u32be = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0
const u32le = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0

export function detectFormat(b: Uint8Array): Format {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8) return 'jpeg'
  if (b.length > 8 && b[0] === 0x89 && dec(b, 1, 3) === 'PNG') return 'png'
  if (b.length > 12 && dec(b, 0, 4) === 'RIFF' && dec(b, 8, 4) === 'WEBP') return 'webp'
  return 'other'
}

const AI_KEYS = /^(parameters|prompt|workflow|dream|sd-metadata|invokeai_metadata|invokeai|fooocus_scheme|negative_prompt)$/i
const AI_TEXT = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|Steps: \d+, Sampler|"class_type"|\bseed\b.{0,40}\bcfg/i

function latin(b: Uint8Array, s: number, n: number): string { return dec(b, s, Math.min(n, 4096)) }

function xmpFinding(label: string, bytes: number, text: string): Finding {
  const ai = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia/.test(text)
  return { kind: 'xmp', label, bytes, ai, plain: ai ? 'XMP data that declares the image as AI-generated.' : 'XMP data (editing history, author, software or rights fields).' }
}

interface Seg { start: number; end: number; keep: boolean; finding?: Finding }

function jpegSegments(b: Uint8Array): Seg[] | null {
  const segs: Seg[] = [{ start: 0, end: 2, keep: true }]
  let p = 2
  while (p + 4 <= b.length) {
    if (b[p] !== 0xff) return null
    const m = b[p + 1]
    if (m === 0xff) { p++; continue }
    if (m === 0xda || m === 0xd9) { segs.push({ start: p, end: b.length, keep: true }); return segs }
    const len = (b[p + 2] << 8) | b[p + 3]
    if (len < 2 || p + 2 + len > b.length) return null
    const s = p + 4, end = p + 2 + len
    let f: Finding | undefined
    if (m === 0xe1) {
      if (dec(b, s, 6) === 'Exif\0\0') f = { kind: 'exif', label: 'JPEG EXIF (APP1)', bytes: len + 2, ai: false, plain: 'EXIF: camera, date, and possibly GPS location.' }
      else if (dec(b, s, 29).startsWith('http://ns.adobe.com/xap/1.0/')) f = xmpFinding('JPEG XMP (APP1)', len + 2, latin(b, s, len))
    } else if (m === 0xeb && (dec(b, s, 2) === 'JP' || dec(b, s, Math.min(len, 400)).toLowerCase().includes('c2pa') || dec(b, s, 400).includes('jumb'))) {
      f = { kind: 'c2pa', label: 'JPEG APP11 (JUMBF)', bytes: len + 2, ai: false, plain: 'Contains C2PA content credentials (signed provenance data, may state which tool made or edited the image).' }
    } else if (m === 0xed && dec(b, s, 13) === 'Photoshop 3.0') f = { kind: 'iptc', label: 'JPEG IPTC/Photoshop (APP13)', bytes: len + 2, ai: false, plain: 'IPTC data: caption, creator, copyright, keywords.' }
    else if (m === 0xfe) {
      const t = latin(b, s, len - 2)
      f = { kind: 'comment', label: 'JPEG comment', bytes: len + 2, ai: AI_TEXT.test(t), plain: AI_TEXT.test(t) ? 'A comment that looks like an AI generator record.' : 'A free-text comment.' }
    }
    segs.push({ start: p, end, keep: !f, finding: f })
    p = end
  }
  return segs
}

function pngChunks(b: Uint8Array): Seg[] | null {
  const segs: Seg[] = [{ start: 0, end: 8, keep: true }]
  let p = 8
  while (p + 12 <= b.length) {
    const len = u32be(b, p), type = dec(b, p + 4, 4), end = p + 12 + len
    if (end > b.length) return null
    let f: Finding | undefined
    if (type === 'tEXt' || type === 'zTXt' || type === 'iTXt') {
      let z = p + 8; while (z < p + 8 + len && b[z] !== 0) z++
      const key = dec(b, p + 8, z - (p + 8))
      const body = type === 'tEXt' ? latin(b, z + 1, p + 8 + len - z - 1) : ''
      if (type === 'iTXt' && key === 'XML:com.adobe.xmp') f = xmpFinding(`PNG iTXt '${key}'`, len + 12, latin(b, z + 1, len))
      else {
        const ai = AI_KEYS.test(key) || AI_TEXT.test(body)
        f = { kind: 'text', label: `PNG ${type} '${key}'`, bytes: len + 12, ai,
          plain: ai ? `Contains prompt or settings text from an AI generator (key '${key}').` : `Text note '${key}' (for example Software or Comment).` }
      }
    } else if (type === 'eXIf') f = { kind: 'exif', label: 'PNG eXIf', bytes: len + 12, ai: false, plain: 'EXIF: camera, date, and possibly GPS location.' }
    else if (type === 'caBX') f = { kind: 'c2pa', label: 'PNG caBX', bytes: len + 12, ai: false, plain: 'Contains C2PA content credentials (signed provenance data).' }
    else if (type === 'tIME') f = { kind: 'time', label: 'PNG tIME', bytes: len + 12, ai: false, plain: 'Last-modified timestamp.' }
    segs.push({ start: p, end, keep: !f, finding: f })
    p = end
    if (type === 'IEND') break
  }
  if (p < b.length) segs.push({ start: p, end: b.length, keep: true })
  return segs
}

function webpChunks(b: Uint8Array): Seg[] | null {
  const segs: Seg[] = [{ start: 0, end: 12, keep: true }]
  let p = 12
  while (p + 8 <= b.length) {
    const len = u32le(b, p + 4), type = dec(b, p, 4), end = Math.min(b.length, p + 8 + len + (len & 1))
    let f: Finding | undefined
    if (type === 'EXIF') f = { kind: 'exif', label: 'WebP EXIF', bytes: end - p, ai: false, plain: 'EXIF: camera, date, and possibly GPS location.' }
    else if (type === 'XMP ') f = xmpFinding('WebP XMP', end - p, latin(b, p + 8, len))
    else if (type === 'C2PA') f = { kind: 'c2pa', label: 'WebP C2PA', bytes: end - p, ai: false, plain: 'Contains C2PA content credentials (signed provenance data).' }
    segs.push({ start: p, end, keep: !f, finding: f })
    p = end
  }
  return segs
}

function segsFor(b: Uint8Array): { fmt: Format; segs: Seg[] | null } {
  const fmt = detectFormat(b)
  return { fmt, segs: fmt === 'jpeg' ? jpegSegments(b) : fmt === 'png' ? pngChunks(b) : fmt === 'webp' ? webpChunks(b) : null }
}

export function scanMetadata(b: Uint8Array): { format: Format; findings: Finding[]; malformed: boolean } {
  const { fmt, segs } = segsFor(b)
  if (!segs) return { format: fmt, findings: [], malformed: fmt !== 'other' }
  return { format: fmt, findings: segs.filter((s) => s.finding).map((s) => s.finding!), malformed: false }
}

/** JPEG EXIF orientation (1-8) or 0 when absent. */
export function jpegOrientation(b: Uint8Array): number {
  const segs = jpegSegments(b)
  for (const s of segs ?? []) {
    if (s.finding?.kind !== 'exif') continue
    const t = s.start + 10
    const le = b[t] === 0x49
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
    const ifd = t + dv.getUint32(t + 4, le)
    if (ifd + 2 > b.length) return 0
    const n = dv.getUint16(ifd, le)
    for (let i = 0; i < n && ifd + 2 + i * 12 + 12 <= b.length; i++) {
      const e = ifd + 2 + i * 12
      if (dv.getUint16(e, le) === 0x0112) return dv.getUint16(e + 8, le)
    }
  }
  return 0
}

/** Smallest valid EXIF APP1 segment holding only the orientation tag (so a rotated photo still displays upright). */
export function orientationOnlyExif(o: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08,
    0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, o & 0xff, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00,
  ])
}

export interface StripResult { data: Uint8Array | null; removed: Finding[]; note?: string }

/** Lossless strip. Returns data null when the format is unsupported or malformed (use the canvas fallback). */
export function stripMetadata(b: Uint8Array): StripResult {
  const { fmt, segs } = segsFor(b)
  if (!segs) return { data: null, removed: [], note: fmt === 'other' ? 'Format not supported for lossless strip.' : 'File structure is damaged.' }
  const removed = segs.filter((s) => s.finding).map((s) => s.finding!)
  const parts: Uint8Array[] = []
  let note: string | undefined
  const orient = fmt === 'jpeg' ? jpegOrientation(b) : 0
  for (const s of segs) if (s.keep) parts.push(b.subarray(s.start, s.end))
  if (fmt === 'jpeg' && orient > 1) { parts.splice(1, 0, orientationOnlyExif(orient)); note = 'Kept the rotation flag only, so the photo still displays upright.' }
  let n = 0; for (const p of parts) n += p.length
  const out = new Uint8Array(n)
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  if (fmt === 'webp') {
    const dv = new DataView(out.buffer)
    dv.setUint32(4, out.length - 8, true)
    if (dec(out, 12, 4) === 'VP8X') out[20] &= ~0x0c // clear EXIF (0x08) and XMP (0x04) flags
  }
  return { data: out, removed, note }
}
