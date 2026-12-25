/** Photo frame layout maths and EXIF shot-info formatting. Pure: bytes and numbers only. */
import { readMetadata } from './exif.ts'

export interface ShotInfo {
  make?: string; model?: string; lens?: string; date?: string
  focal?: number; aperture?: number; exposure?: number; iso?: number
}

export function formatExposure(s?: number): string {
  if (!s || !Number.isFinite(s) || s <= 0) return ''
  if (s >= 1) return `${+s.toFixed(1)} s`
  return `1/${Math.round(1 / s)} s`
}
export const formatAperture = (f?: number) => (f && f > 0 ? `f/${+f.toFixed(1)}` : '')
export const formatFocal = (mm?: number) => (mm && mm > 0 ? `${+mm.toFixed(1)} mm` : '')
export const formatIso = (n?: number) => (n && n > 0 ? `ISO ${Math.round(n)}` : '')

/** "2024:05:01 14:22:09" to "1 May 2024" (English short month, no locale surprises). */
export function formatExifDate(d?: string): string {
  const m = d?.match(/^(\d{4}):(\d{2}):(\d{2})/)
  if (!m) return ''
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1]
  return mon ? `${+m[3]} ${mon} ${m[1]}` : ''
}

/** Camera name without repeating the make ("Canon" + "Canon EOS R5" gives "Canon EOS R5"). */
export function cameraName(make?: string, model?: string): string {
  const mk = (make ?? '').trim(), md = (model ?? '').trim()
  if (!md) return mk
  return mk && !md.toLowerCase().startsWith(mk.toLowerCase().split(' ')[0]) ? `${mk} ${md}` : md
}

export function infoLines(s: ShotInfo): { camera: string; settings: string; date: string } {
  return {
    camera: cameraName(s.make, s.model),
    settings: [formatFocal(s.focal), formatAperture(s.aperture), formatExposure(s.exposure), formatIso(s.iso)].filter(Boolean).join('  '),
    date: formatExifDate(s.date),
  }
}

// --- EXIF reading (exposure tags are not in exif.ts, which only returns identity fields) ---
export function readShotInfo(b: Uint8Array): ShotInfo {
  const base = readMetadata(b)
  const out: ShotInfo = { make: base.make, model: base.model, lens: base.lens, date: base.date }
  if (b.length < 12 || b[0] !== 0xff || b[1] !== 0xd8) return out
  let p = 2
  while (p + 4 <= b.length && b[p] === 0xff) {
    const m = b[p + 1]
    if (m === 0xd9 || m === 0xda) break
    const len = (b[p + 2] << 8) | b[p + 3]
    if (m === 0xe1 && String.fromCharCode(...b.subarray(p + 4, p + 10)) === 'Exif\0\0') { readExposure(b, p + 10, out); break }
    p += 2 + len
  }
  return out
}

function readExposure(b: Uint8Array, base: number, out: ShotInfo) {
  const le = b[base] === 0x49
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const ok = (o: number, n: number) => o >= 0 && o + n <= b.length
  const u16 = (o: number) => dv.getUint16(o, le), u32 = (o: number) => dv.getUint32(o, le)
  const rat = (o: number) => (ok(o, 8) && u32(o + 4) ? u32(o) / u32(o + 4) : 0)
  const ifd = (off: number) => {
    const q = base + off
    if (!ok(q, 2)) return []
    const n = Math.min(u16(q), 256)
    const es: { tag: number; type: number; at: number }[] = []
    for (let i = 0; i < n; i++) {
      const e = q + 2 + i * 12
      if (!ok(e, 12)) break
      const type = u16(e + 2), count = u32(e + 4)
      const size = ([0, 1, 1, 2, 4, 8][type] ?? 1) * count
      es.push({ tag: u16(e), type, at: size <= 4 ? e + 8 : base + u32(e + 8) })
    }
    return es
  }
  if (!ok(base, 8)) return
  let exifPtr = 0
  for (const e of ifd(u32(base + 4))) if (e.tag === 0x8769) exifPtr = u32(e.at)
  if (!exifPtr) return
  for (const e of ifd(exifPtr)) {
    if (e.tag === 0x829a) out.exposure = rat(e.at) || undefined
    else if (e.tag === 0x829d) out.aperture = rat(e.at) || undefined
    else if (e.tag === 0x8827 && ok(e.at, 2)) out.iso = e.type === 3 ? u16(e.at) : u32(e.at)
    else if (e.tag === 0x920a) out.focal = rat(e.at) || undefined
  }
}

// --- layout ---
export type FramePreset = 'bar' | 'polaroid' | 'border'
export interface FrameLayout {
  width: number; height: number
  img: { x: number; y: number; w: number; h: number }
  text: { x: number; y: number; align: 'left' | 'center' }
  titlePx: number; subPx: number
}

/** Frame geometry from the photo size. Border scales with the longer side so every export looks proportional. */
export function frameLayout(photoW: number, photoH: number, preset: FramePreset): FrameLayout {
  const L = Math.max(photoW, photoH)
  if (preset === 'polaroid') {
    const side = Math.round(L * 0.05), bottom = Math.round(L * 0.16)
    return { width: photoW + side * 2, height: photoH + side + bottom, img: { x: side, y: side, w: photoW, h: photoH },
      text: { x: Math.round((photoW + side * 2) / 2), y: side + photoH + Math.round(bottom * 0.3), align: 'center' },
      titlePx: Math.round(bottom * 0.2), subPx: Math.round(bottom * 0.14) }
  }
  if (preset === 'border') {
    const b = Math.round(L * 0.03)
    return { width: photoW + b * 2, height: photoH + b * 2, img: { x: b, y: b, w: photoW, h: photoH },
      text: { x: 0, y: 0, align: 'left' }, titlePx: 0, subPx: 0 }
  }
  const side = Math.round(L * 0.02), bottom = Math.round(L * 0.1)
  return { width: photoW + side * 2, height: photoH + side + bottom, img: { x: side, y: side, w: photoW, h: photoH },
    text: { x: side, y: side + photoH + Math.round(bottom * 0.28), align: 'left' },
    titlePx: Math.round(bottom * 0.24), subPx: Math.round(bottom * 0.17) }
}
