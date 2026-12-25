/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { wrapText, fitText, captionBarHeight } from '../src/lib/image/meme.ts'
import { toAscii, toBraille, gridSize, RAMPS } from '../src/lib/image/ascii.ts'
import { packShelf, buildCss, buildAtlas, cssClass, uniqueNames } from '../src/lib/image/pack.ts'
import { formatExposure, formatAperture, formatFocal, formatExifDate, cameraName, infoLines, frameLayout, readShotInfo } from '../src/lib/image/frame.ts'
import { scanMetadata, stripMetadata, jpegOrientation, detectFormat } from '../src/lib/image/metastrip.ts'
import { fitUnderSize } from '../src/lib/image/thumb.ts'
import { embed, extract, hasMessage, capacity, crc32, StegoError } from '../src/lib/image/stego.ts'

const enc = (s) => new TextEncoder().encode(s)
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length } return o }

// meme
const m = (t, px) => t.length * px * 0.5
assert.deepEqual(wrapText('aaa bbb ccc', 40, 10, m), ['aaa bbb', 'ccc'])
assert.deepEqual(wrapText('averyveryverylongword', 10, 10, m), ['averyveryverylongword'])
const fit = fitText('hello world', 100, 30, m, 40, 10)
assert.equal(fit.fontPx, 18); assert.equal(fit.lines.length, 1); assert.equal(fit.overflow, false)
assert.equal(captionBarHeight('', 100, 10, m, 5), 0)

// ascii
const px = (...v) => new Uint8ClampedArray(v.flatMap((g) => [g, g, g, 255]))
assert.equal(toAscii(px(0, 100, 200, 255), 4, 1, { ramp: '@. ', invert: false, contrast: 1, gamma: 1 }), '@.  ')
assert.equal(toAscii(px(0, 100, 200, 255), 4, 1, { ramp: '@. ', invert: true, contrast: 1, gamma: 1 }), ' .@@')
assert.deepEqual(gridSize(100, 50, 40, 0.5), { cols: 40, rows: 10 })
assert.ok(RAMPS.classic.length > 3)
const o = { invert: false, contrast: 1, gamma: 1 }
assert.equal(toBraille(px(0, 0, 0, 0, 0, 0, 0, 0), 1, 1, o), '\u28ff')
assert.equal(toBraille(px(255, 255, 255, 255, 255, 255, 255, 255), 1, 1, o), '\u2800')
assert.equal(toBraille(px(0, 255, 255, 255, 255, 255, 255, 255), 1, 1, o), '\u2801')

// pack
const r = packShelf([{ name: 'a.png', w: 10, h: 20 }, { name: 'b.png', w: 10, h: 10 }, { name: 'c.png', w: 30, h: 5 }, { name: 'big.png', w: 60, h: 5 }], { maxWidth: 50, padding: 2, pow2: false })
assert.deepEqual(r.tooWide, ['big.png'])
assert.deepEqual([r.width, r.height], [34, 31])
assert.deepEqual(r.placed.map((p) => [p.name, p.x, p.y]), [['a.png', 2, 2], ['b.png', 14, 2], ['c.png', 2, 24]])
assert.deepEqual(packShelf(r.placed, { maxWidth: 50, padding: 2, pow2: true }).width, 64)
const many = Array.from({ length: 40 }, (_, i) => ({ name: `s${i}`, w: 5 + ((i * 7) % 23), h: 4 + ((i * 11) % 19) }))
const pk = packShelf(many, { maxWidth: 128, padding: 1, pow2: true })
for (const a of pk.placed) {
  assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= pk.width && a.y + a.h <= pk.height)
  for (const b of pk.placed) if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, 'overlap')
}
assert.equal(pk.placed.length, 40)
assert.equal(cssClass('My Icon (1).PNG'), 'sprite-my-icon-1')
assert.ok(buildCss(r, 'sheet.png').includes('.sprite-b { width: 10px; height: 10px; background-position: -14px -2px; }'))
assert.equal(JSON.parse(buildAtlas(r, 'sheet.png')).frames[2].y, 24)
assert.deepEqual(uniqueNames(['a.png', 'a.png']), ['a.png', 'a.png#2'])

// frame
assert.equal(formatExposure(1 / 250), '1/250 s'); assert.equal(formatExposure(2), '2 s'); assert.equal(formatExposure(1.5), '1.5 s'); assert.equal(formatExposure(0), '')
assert.equal(formatAperture(1.8), 'f/1.8'); assert.equal(formatAperture(2), 'f/2'); assert.equal(formatFocal(35), '35 mm')
assert.equal(formatExifDate('2024:05:01 14:22:09'), '1 May 2024'); assert.equal(formatExifDate('x'), '')
assert.equal(cameraName('Canon', 'Canon EOS R5'), 'Canon EOS R5'); assert.equal(cameraName('SONY', 'ILCE-7M3'), 'SONY ILCE-7M3')
assert.deepEqual(infoLines({ make: 'SONY', model: 'ILCE-7M3', focal: 35, aperture: 1.8, exposure: 0.004, iso: 400, date: '2024:05:01 10:00:00' }),
  { camera: 'SONY ILCE-7M3', settings: '35 mm  f/1.8  1/250 s  ISO 400', date: '1 May 2024' })
const L = frameLayout(3000, 2000, 'polaroid')
assert.deepEqual([L.width, L.height], [3300, 2630])
// hand-built big-endian EXIF
const be16 = (n) => [n >> 8, n & 255], be32 = (n) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]
const ent = (tag, type, v) => [...be16(tag), ...be16(type), ...be32(1), ...(type === 3 ? [...be16(v), 0, 0] : be32(v))]
const tiff = [0x4d, 0x4d, 0, 0x2a, ...be32(8), ...be16(1), ...ent(0x8769, 4, 26), ...be32(0),
  ...be16(4), ...ent(0x829a, 5, 80), ...ent(0x829d, 5, 88), ...ent(0x8827, 3, 400), ...ent(0x920a, 5, 96), ...be32(0),
  ...be32(1), ...be32(250), ...be32(18), ...be32(10), ...be32(35), ...be32(1)]
const app1 = (pl) => [0xff, 0xe1, ...be16(pl.length + 2), ...pl]
const exifJpeg = Uint8Array.from([0xff, 0xd8, ...app1([...enc('Exif\0\0'), ...tiff]), 0xff, 0xd9])
const si = readShotInfo(exifJpeg)
assert.equal(si.exposure, 1 / 250); assert.equal(si.aperture, 1.8); assert.equal(si.iso, 400); assert.equal(si.focal, 35)

// metastrip: JPEG
const seg = (mk, pl) => [0xff, mk, ...be16(pl.length + 2), ...pl]
const orient6 = [...enc('Exif\0\0'), 0x4d, 0x4d, 0, 0x2a, ...be32(8), ...be16(1), ...ent(0x0112, 3, 6), ...be32(0)]
const jpg = Uint8Array.from([0xff, 0xd8, ...seg(0xe0, [...enc('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]),
  ...seg(0xe1, orient6),
  ...seg(0xe1, [...enc('http://ns.adobe.com/xap/1.0/\0'), ...enc('<x:xmpmeta>trainedAlgorithmicMedia</x:xmpmeta>')]),
  ...seg(0xeb, [...enc('JP'), 0, 0, ...enc('jumb c2pa')]),
  ...seg(0xed, [...enc('Photoshop 3.0\0')]), ...seg(0xfe, enc('hello')),
  0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9])
assert.equal(detectFormat(jpg), 'jpeg'); assert.equal(jpegOrientation(jpg), 6)
const sj = scanMetadata(jpg)
assert.deepEqual(sj.findings.map((f) => f.kind), ['exif', 'xmp', 'c2pa', 'iptc', 'comment'])
assert.equal(sj.findings[1].ai, true); assert.equal(sj.findings[4].ai, false)
const oj = stripMetadata(jpg)
assert.equal(jpegOrientation(oj.data), 6)
assert.deepEqual(scanMetadata(oj.data).findings.map((f) => f.kind), ['exif'])
assert.ok(oj.data.length < jpg.length)
assert.deepEqual(Array.from(oj.data.slice(-8)), [0xff, 0xda, 0, 2, 1, 2, 3, 0xff].concat([0xd9]).slice(1))
const jn = Uint8Array.from([0xff, 0xd8, ...seg(0xe1, [...enc('Exif\0\0'), 0x4d, 0x4d, 0, 0x2a, ...be32(8), ...be16(0), ...be32(0)]), 0xff, 0xda, 0, 2, 9, 0xff, 0xd9])
assert.deepEqual(scanMetadata(stripMetadata(jn).data).findings, [])
assert.equal(stripMetadata(enc('not an image')).data, null)

// PNG
const chunk = (type, body) => { const t = enc(type); const d = cat(t, body); return cat(Uint8Array.from(be32(body.length)), d, Uint8Array.from(be32(crc32(d)))) }
const png = cat(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', new Uint8Array(13)),
  chunk('tEXt', enc('parameters\0a cat, Steps: 20, Sampler: Euler')), chunk('tEXt', enc('Software\0Gimp')), chunk('caBX', enc('jumbc2pa')),
  chunk('IDAT', Uint8Array.from([1, 2, 3])), chunk('IEND', new Uint8Array(0)))
const sp = scanMetadata(png)
assert.deepEqual(sp.findings.map((f) => [f.kind, f.ai]), [['text', true], ['text', false], ['c2pa', false]])
const op = stripMetadata(png)
assert.deepEqual(scanMetadata(op.data).findings, [])
assert.equal(op.data.length, png.length - sp.findings.reduce((n, f) => n + f.bytes, 0))
assert.equal(detectFormat(op.data), 'png')

// WebP
const wc = (type, body) => cat(enc(type), Uint8Array.from([body.length, 0, 0, 0]), body, new Uint8Array(body.length & 1))
const vp8x = new Uint8Array(10); vp8x[0] = 0x1c
const wbody = cat(enc('WEBP'), wc('VP8X', vp8x), wc('VP8L', Uint8Array.from([1, 2, 3, 4, 5])), wc('EXIF', enc('Exif12')), wc('XMP ', enc('xmp')))
const webp = cat(enc('RIFF'), Uint8Array.from([wbody.length, 0, 0, 0]), wbody)
assert.deepEqual(scanMetadata(webp).findings.map((f) => f.kind), ['exif', 'xmp'])
const ow = stripMetadata(webp).data
assert.deepEqual(scanMetadata(ow).findings, [])
assert.equal(ow[20], 0x10)
assert.equal(new DataView(ow.buffer).getUint32(4, true), ow.length - 8)
assert.equal(ow.length, 12 + 18 + 14)

// thumb
const e1 = async (q, s) => Math.round(4_000_000 * q * s * s)
const t1 = await fitUnderSize(e1, 2 * 1024 * 1024)
assert.ok(t1.ok && t1.scale === 1 && t1.bytes <= 2097152 && t1.quality > 0.51 && t1.quality < 0.525, JSON.stringify(t1))
const t2 = await fitUnderSize(e1, 500000)
assert.ok(t2.ok && t2.scale === 0.6 && t2.bytes <= 500000, JSON.stringify(t2))
const t3 = await fitUnderSize(e1, 100000)
assert.ok(!t3.ok && t3.scale === 0.4)
assert.equal((await fitUnderSize(async () => 10, 100)).quality, 0.95)

// stego
assert.equal(crc32(enc('123456789')), 0xcbf43926)
let seed = 7
const img = new Uint8ClampedArray(16 * 16 * 4)
for (let i = 0; i < img.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; img[i] = i % 4 === 3 ? 255 : seed >> 8 & 255 }
assert.equal(capacity(16, 16), 83)
assert.equal(hasMessage(img).found, false)
const plain = await embed(img, 16, 16, 0, '', enc('secret'))
for (let i = 0; i < img.length; i++) assert.ok(Math.abs(img[i] - plain[i]) <= 1 && (i % 4 !== 3 || img[i] === plain[i]))
const got = await extract(plain, 16, 16)
assert.equal(new TextDecoder().decode(got.data), 'secret'); assert.equal(got.kind, 0)
const encd = await embed(img, 16, 16, 1, 'a.txt', enc('hi'), 'pw')
assert.equal(hasMessage(encd).encrypted, true)
const g2 = await extract(encd, 16, 16, 'pw')
assert.equal(g2.name, 'a.txt'); assert.equal(new TextDecoder().decode(g2.data), 'hi'); assert.equal(g2.kind, 1)
const code = async (p) => { try { await p; return 'none' } catch (e) { assert.ok(e instanceof StegoError); return e.code } }
assert.equal(await code(extract(encd, 16, 16, 'bad')), 'wrong-password')
assert.equal(await code(extract(encd, 16, 16)), 'password-needed')
assert.equal(await code(extract(img, 16, 16)), 'no-message')
assert.equal(await code(embed(img, 16, 16, 0, '', new Uint8Array(200))), 'too-big')
const tr = new Uint8ClampedArray(img); tr[3] = 100
assert.equal(await code(embed(tr, 16, 16, 0, '', enc('x'))), 'transparent')
const bad = new Uint8ClampedArray(plain); bad[(13 * 8 + 3) / 3 * 4 | 0] ^= 1
assert.equal(await code(extract(bad, 16, 16)), 'corrupt')
console.log('OK')
