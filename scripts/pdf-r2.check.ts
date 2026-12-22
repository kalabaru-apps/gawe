/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { readMetadata, stripJpegMetadata } from '../src/lib/image/exif.ts'
import { targetSize, fitQuality } from '../src/lib/image/resize.ts'
import { parseBase64Image, formatEncoded } from '../src/lib/image/base64.ts'
import { stripComments, roundNumbers, minify } from '../src/lib/image/svg.ts'

// Build a little-endian TIFF with IFD0 (make, model, exif ptr, gps ptr), exif IFD (date), GPS IFD.
function buildJpeg() {
  const t = []
  const w16 = (v) => t.push(v & 255, v >> 8)
  const w32 = (v) => t.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255)
  // layout: header 8, IFD0 at 8 (4 entries: 2+48+4=54) -> 62; strings after
  const ifd0 = 8, ifd0Len = 2 + 4 * 12 + 4
  const exifIfd = ifd0 + ifd0Len, exifLen = 2 + 12 + 4
  const gpsIfd = exifIfd + exifLen, gpsLen = 2 + 4 * 12 + 4
  const data = gpsIfd + gpsLen
  const make = 'Canon\0', model = 'EOS R5\0', date = '2024:05:06 07:08:09\0'
  const makeOff = data, modelOff = makeOff + make.length, dateOff = modelOff + model.length, latOff = dateOff + date.length, lonOff = latOff + 24
  t.push(0x49, 0x49, 42, 0); w32(8)
  w16(4)
  const ent = (tag, type, count, val) => { w16(tag); w16(type); w32(count); w32(val) }
  ent(0x010f, 2, make.length, makeOff); ent(0x0110, 2, model.length, modelOff); ent(0x8769, 4, 1, exifIfd); ent(0x8825, 4, 1, gpsIfd); w32(0)
  w16(1); ent(0x9003, 2, date.length, dateOff); w32(0)
  w16(4)
  ent(1, 2, 2, 'S'.charCodeAt(0)); ent(2, 5, 3, latOff); ent(3, 2, 2, 'E'.charCodeAt(0)); ent(4, 5, 3, lonOff); w32(0)
  for (const s of [make, model, date]) for (const c of s) t.push(c.charCodeAt(0))
  const rats = (d, m, s) => { for (const [n, dd] of [[d, 1], [m, 1], [s, 1]]) { w32(n); w32(dd) } }
  rats(33, 51, 0); rats(151, 12, 0)
  const body = [...Buffer.from('Exif\0\0'), ...t]
  const len = body.length + 2
  return Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 255, ...body, 0xff, 0xd9])
}
const m = readMetadata(buildJpeg())
assert.equal(m.format, 'jpeg'); assert.equal(m.make, 'Canon'); assert.equal(m.model, 'EOS R5')
assert.equal(m.date, '2024:05:06 07:08:09')
assert.ok(Math.abs(m.gps.lat - -33.85) < 1e-6 && Math.abs(m.gps.lon - 151.2) < 1e-6, JSON.stringify(m.gps))
assert.equal(readMetadata(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9])).hasMetadata, false)
assert.equal(readMetadata(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9, 0, 0])).format, 'jpeg')
assert.equal(readMetadata(new Uint8Array(4)).hasMetadata, false)
// PNG with tEXt
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 7, 0x74, 0x45, 0x58, 0x74, ...Buffer.from('Author\0'), 0, 0, 0, 0, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0])
assert.ok(readMetadata(png).notes[0].includes('Author'))

assert.deepEqual(targetSize('fit', 4000, 3000, { w: 1000, h: 1000, pct: 50 }), { w: 1000, h: 750 })
assert.deepEqual(targetSize('fit', 500, 300, { w: 1000, h: 1000, pct: 50 }), { w: 500, h: 300 })
assert.deepEqual(targetSize('scale', 1001, 500, { w: 1, h: 1, pct: 50 }), { w: 501, h: 250 })
assert.deepEqual(targetSize('exact', 10, 10, { w: 7, h: 9, pct: 1 }), { w: 7, h: 9 })
const q = await fitQuality(async (q) => q * 1000, 500); assert.ok(q > 0.45 && q <= 0.5)
assert.equal(await fitQuality(async () => 9999, 10), null)

assert.equal(parseBase64Image('data:image/png;base64,iVBORw0KGgo=').mime, 'image/png')
assert.equal(parseBase64Image('/9j/4AAQ').mime, 'image/jpeg')
assert.ok(parseBase64Image('not base64!!').error)
assert.ok(parseBase64Image('AAAA').error)
assert.equal(formatEncoded('bare', 'data:image/png;base64,AAA', 'x'), 'AAA')
assert.ok(formatEncoded('html', 'data:a,b', 'a"b').includes('a&quot;b'))

assert.equal(stripComments('<svg><!-- hi --><metadata>x</metadata><path/></svg>'), '<svg><path/></svg>')
assert.equal(roundNumbers('<path d="M1.23456 2.5"/>', 2), '<path d="M1.23 2.5"/>')
assert.equal(minify('<a>\n  <b/>\n</a>'), '<a><b/></a>')
// lossless strip: metadata segments removed, everything else byte for byte
{
  const exifSeg = buildJpeg().slice(2, -2) // the APP1 segment (marker, length, Exif data)
  const seg = (m, ...d) => Uint8Array.from([0xff, m, 0, d.length + 2, ...d])
  const cat = (...a) => Uint8Array.from(a.flatMap((x) => Array.from(x)))
  const app0 = seg(0xe0, 74, 70, 73, 70, 0), dqt = seg(0xdb, 1, 2, 3), com = seg(0xfe, 104, 105)
  const sos = Uint8Array.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0, 0x11, 0x22, 0xff, 0x00, 0x33, 0xff, 0xd9])
  const src = cat([0xff, 0xd8], app0, exifSeg, com, dqt, sos)
  const out = stripJpegMetadata(src)
  assert.ok(out, 'strip returns bytes for a normal JPEG')
  assert.deepEqual(Array.from(out), Array.from(cat([0xff, 0xd8], app0, dqt, sos))) // only APP1 and COM removed
  assert.equal(readMetadata(src).hasMetadata, true)
  assert.equal(readMetadata(out).hasMetadata, false)
  assert.equal(stripJpegMetadata(new Uint8Array([1, 2, 3, 4, 5])), null) // not a JPEG
  assert.equal(stripJpegMetadata(Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x20, 0x01])), null) // truncated segment
}
console.log('OK')
