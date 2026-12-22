/** Small metadata reader for the EXIF remover. Pure: works on bytes, no DOM. */

export interface MetaInfo {
  format: 'jpeg' | 'png' | 'heic' | 'webp' | 'other'
  hasMetadata: boolean
  gps?: { lat: number; lon: number; alt?: number }
  make?: string
  model?: string
  lens?: string
  date?: string
  software?: string
  orientation?: number
  owner?: string[]
  hasThumbnail?: boolean
  xmp?: boolean
  iptc?: boolean
  notes: string[]
}

const ORIENT: Record<number, string> = { 1: 'Normal', 2: 'Mirrored', 3: 'Rotated 180°', 4: 'Flipped', 5: 'Transposed', 6: 'Rotated 90° clockwise', 7: 'Transverse', 8: 'Rotated 90° counter-clockwise' }
export const orientationLabel = (o?: number) => (o ? ORIENT[o] ?? String(o) : '')

const ascii = (b: Uint8Array, s: number, n: number) => { let o = ''; for (let i = s; i < s + n && i < b.length; i++) o += String.fromCharCode(b[i]); return o }

function parseTiff(b: Uint8Array, base: number, info: MetaInfo) {
  if (base + 8 > b.length) return
  const le = b[base] === 0x49
  if (!le && b[base] !== 0x4d) return
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const u16 = (o: number) => dv.getUint16(o, le)
  const u32 = (o: number) => dv.getUint32(o, le)
  const inRange = (o: number, n = 1) => o >= 0 && o + n <= b.length

  type Entry = { tag: number; type: number; count: number; at: number }
  const readIfd = (off: number): { entries: Entry[]; next: number } => {
    const p = base + off
    if (!inRange(p, 2)) return { entries: [], next: 0 }
    const n = Math.min(u16(p), 512)
    const entries: Entry[] = []
    for (let i = 0; i < n; i++) {
      const e = p + 2 + i * 12
      if (!inRange(e, 12)) break
      const type = u16(e + 2), count = u32(e + 4)
      const size = ([0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8][type] ?? 1) * count
      entries.push({ tag: u16(e), type, count, at: size <= 4 ? e + 8 : base + u32(e + 8) })
    }
    const nx = p + 2 + n * 12
    return { entries, next: inRange(nx, 4) ? u32(nx) : 0 }
  }
  const str = (e: Entry) => (inRange(e.at, Math.min(e.count, 1)) ? ascii(b, e.at, Math.min(e.count, 256)).replace(/\0[\s\S]*$/, '').trim() : '')
  const num = (e: Entry) => (!inRange(e.at, 2) ? 0 : e.type === 3 ? u16(e.at) : u32(e.at))
  const rat = (at: number) => { if (!inRange(at, 8)) return 0; const d = u32(at + 4); return d ? u32(at) / d : 0 }
  const dms = (e: Entry) => (e.count >= 3 ? rat(e.at) + rat(e.at + 8) / 60 + rat(e.at + 16) / 3600 : NaN)

  const ifd0 = readIfd(u32(base + 4))
  let exifPtr = 0, gpsPtr = 0
  for (const e of ifd0.entries) {
    if (e.tag === 0x010f) info.make = str(e)
    else if (e.tag === 0x0110) info.model = str(e)
    else if (e.tag === 0x0112) info.orientation = num(e)
    else if (e.tag === 0x0131) info.software = str(e)
    else if (e.tag === 0x0132) info.date ??= str(e)
    else if (e.tag === 0x013b) { const v = str(e); if (v) (info.owner ??= []).push(`Artist: ${v}`) }
    else if (e.tag === 0x8298) { const v = str(e); if (v) (info.owner ??= []).push(`Copyright: ${v}`) }
    else if (e.tag === 0x8769) exifPtr = num(e)
    else if (e.tag === 0x8825) gpsPtr = num(e)
  }
  if (ifd0.next) {
    const ifd1 = readIfd(ifd0.next)
    if (ifd1.entries.some((e) => e.tag === 0x0201 || e.tag === 0x0111)) info.hasThumbnail = true
  }
  if (exifPtr) {
    for (const e of readIfd(exifPtr).entries) {
      if (e.tag === 0x9003) { const v = str(e); if (v) info.date = v }
      else if (e.tag === 0xa434) info.lens = str(e)
      else if (e.tag === 0xa433 && !info.lens) info.lens = str(e)
      else if (e.tag === 0xa430) { const v = str(e); if (v) (info.owner ??= []).push(`Owner: ${v}`) }
      else if (e.tag === 0xa431) { const v = str(e); if (v) (info.owner ??= []).push(`Camera serial: ${v}`) }
    }
  }
  if (gpsPtr) {
    const g: Record<number, Entry> = {}
    for (const e of readIfd(gpsPtr).entries) g[e.tag] = e
    if (g[2] && g[4]) {
      let lat = dms(g[2]), lon = dms(g[4])
      if (g[1] && str(g[1]).startsWith('S')) lat = -lat
      if (g[3] && str(g[3]).startsWith('W')) lon = -lon
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        info.gps = { lat, lon }
        if (g[6]) { const a = rat(g[6].at); info.gps.alt = g[5] && b[g[5].at] === 1 ? -a : a }
      }
    }
  }
}

export function readMetadata(b: Uint8Array): MetaInfo {
  const info: MetaInfo = { format: 'other', hasMetadata: false, notes: [] }
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8) {
    info.format = 'jpeg'
    let p = 2
    while (p + 4 <= b.length && b[p] === 0xff) {
      const m = b[p + 1]
      if (m === 0xd9 || m === 0xda) break
      if (m === 0xff) { p++; continue }
      const len = (b[p + 2] << 8) | b[p + 3]
      const s = p + 4
      if (m === 0xe1 && ascii(b, s, 6) === 'Exif\0\0') parseTiff(b, s + 6, info)
      else if (m === 0xe1 && ascii(b, s, 28).startsWith('http://ns.adobe.com/xap/1.0/')) info.xmp = true
      else if (m === 0xed && ascii(b, s, 13) === 'Photoshop 3.0') info.iptc = true
      else if (m === 0xfe) info.notes.push('JPEG comment')
      p += 2 + len
    }
  } else if (b.length > 8 && ascii(b, 1, 3) === 'PNG') {
    info.format = 'png'
    let p = 8
    while (p + 8 <= b.length) {
      const len = ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0
      const type = ascii(b, p + 4, 4)
      if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') { const k = ascii(b, p + 8, 24).split('\0')[0]; if (k) info.notes.push(`PNG text chunk: ${k}`) }
      else if (type === 'eXIf') { info.notes.push('PNG EXIF chunk'); parseTiff(b, p + 8, info) }
      else if (type === 'IDAT' || type === 'IEND') { if (type === 'IEND') break }
      p += 12 + len
    }
    if (info.notes.length > 6) info.notes = [...info.notes.slice(0, 6), `and ${info.notes.length - 6} more`]
  } else if (b.length > 12 && ascii(b, 4, 4) === 'ftyp' && ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1', 'heim', 'heis'].includes(ascii(b, 8, 4))) {
    info.format = 'heic'
    // ponytail: HEIC EXIF lives in an item box, not parsed here; add a box walker when users need HEIC field detail.
    info.notes.push('HEIC: metadata is present (location, camera and date are usually included) and will be removed')
    info.hasMetadata = true
  } else if (b.length > 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    info.format = 'webp'
    const tail = ascii(b, 12, Math.min(b.length - 12, 4096))
    if (tail.includes('EXIF') || tail.includes('XMP ')) { info.notes.push('WebP: EXIF/XMP chunk present'); info.hasMetadata = true }
  }
  if (info.format !== 'heic' && info.format !== 'webp') {
    info.hasMetadata = !!(info.gps || info.make || info.model || info.lens || info.date || info.software || info.owner?.length || info.hasThumbnail || info.xmp || info.iptc || info.notes.length || info.orientation)
  }
  return info
}

/**
 * Lossless JPEG metadata removal: drops EXIF/XMP (APP1), Photoshop/IPTC (APP13) and comment segments and copies
 * everything else, including the compressed image data, byte for byte. Keeps JFIF (APP0), ICC colour profile
 * (APP2) and Adobe colour flags (APP14), which affect how colours display.
 * Returns null when the input is not a JPEG, is malformed, or carries a rotation tag (orientation 2-8):
 * dropping that tag would show the photo sideways, so the caller should re-encode on a canvas instead.
 */
export function stripJpegMetadata(b: Uint8Array): Uint8Array | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null
  if (readMetadata(b).orientation && readMetadata(b).orientation !== 1) return null
  const parts: Uint8Array[] = [b.subarray(0, 2)]
  let p = 2
  while (p + 4 <= b.length) {
    if (b[p] !== 0xff) return null
    const m = b[p + 1]
    if (m === 0xff) { p++; continue }
    if (m === 0xda) { parts.push(b.subarray(p)); break } // start of scan: the rest is image data, keep as is
    if (m === 0xd9) { parts.push(b.subarray(p)); break }
    const len = (b[p + 2] << 8) | b[p + 3]
    if (len < 2 || p + 2 + len > b.length) return null
    const isMeta = m === 0xe1 || m === 0xed || m === 0xfe
    if (!isMeta) parts.push(b.subarray(p, p + 2 + len))
    p += 2 + len
  }
  const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0))
  let o = 0
  for (const x of parts) { out.set(x, o); o += x.length }
  return out
}
