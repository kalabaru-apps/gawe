/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import jsQR from 'jsqr'
import { rgbToCmyk, rgbToCmykRaw, totalInk, applyLimit, richBlack, cmykToProof, renderView, PROFILES } from '../src/lib/visual/cmyk.ts'
import { sheetSize, cropMarkSegments, mirrorExtend, reflect, registrationMarks, colorBars, mmToPt, artworkPxPerMm } from '../src/lib/visual/bleed.ts'
import { makeMatrix, qrSvg, matrixBitmap, DEFAULT_STYLE, effectiveEcl, contrastRatio, styleContrast } from '../src/lib/visual/qrart.ts'
import { planRenames, DEFAULT_OPTS, expandTokens, applyCase, sanitizeName, resolveCollisions, csvMap, padNum, readIso, formatExifDate } from '../src/lib/image/rename.ts'

// ---- cmyk
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`)
let p = rgbToCmyk(255, 255, 255, 3)
near(totalInk(p), 0)
p = rgbToCmyk(0, 0, 0, 3)
assert.deepStrictEqual([p.c, p.m, p.y, p.k], [0, 0, 0, 1])
p = rgbToCmyk(255, 0, 0, 3)
assert.deepStrictEqual([p.c, p.m, p.y, p.k], [0, 1, 1, 0])
near(totalInk(p), 2)
// limit clamp over many colours and limits
for (const lim of [2.4, 2.6, 3]) {
  for (let i = 0; i < 400; i++) {
    const r = (i * 37) % 256, g = (i * 91) % 256, b = (i * 53) % 256
    assert.ok(totalInk(rgbToCmyk(r, g, b, lim, 0.3)) <= lim + 1e-9)
  }
}
const heavy = applyLimit({ c: 1, m: 1, y: 1, k: 1 }, 3)
near(totalInk(heavy), 3); near(heavy.k, 1)
assert.ok(totalInk(richBlack(2.4)) <= 2.4 + 1e-9)
assert.deepStrictEqual(cmykToProof({ c: 0, m: 0, y: 0, k: 0 }, [248, 248, 246]), [248, 248, 246])
const dark = cmykToProof({ c: 0, m: 0, y: 0, k: 1 }, [248, 248, 246])
assert.ok(dark[0] < 50)
const px = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 255, 255])
const cov = renderView(px, { view: 'coverage', limit: 2.4, gcr: 0.3, paper: PROFILES.coated.paper, tinted: false })
assert.ok(cov.over > 0 && cov.over <= 1)
assert.strictEqual(rgbToCmykRaw(0, 0, 0, 1).k, 1)

// ---- bleed
const base = { trimW: 90, trimH: 50, bleed: 3, cropMarks: true, markOffset: 1, markLen: 5, markThick: 0.25, registration: false, colorBars: false, slug: false }
let s = sheetSize(base)
near(s.margin, 6); near(s.w, 90 + 6 + 12); near(s.h, 50 + 6 + 12)
s = sheetSize({ ...base, cropMarks: false })
near(s.w, 96); near(s.h, 56)
s = sheetSize({ ...base, cropMarks: false, slug: true })
near(s.margin, 9)
near(mmToPt(25.4), 72)
const segs = cropMarkSegments(base)
assert.strictEqual(segs.length, 8)
// top-left horizontal mark: trim y0 = 6+3 = 9, starts left of bleed edge by offset 1 -> x = 9-3-1 = 5, ends x=0
assert.deepStrictEqual(segs[0], { x1: 5, y1: 9, x2: 0, y2: 9 })
for (const g of segs) for (const v of [g.x1, g.x2]) assert.ok(v >= 0 && v <= sheetSize(base).w)
assert.strictEqual(registrationMarks({ ...base, registration: true }).length, 4)
assert.ok(colorBars({ ...base, colorBars: true }).length > 0)
assert.strictEqual(reflect(-1, 4), 0); assert.strictEqual(reflect(-2, 4), 1); assert.strictEqual(reflect(4, 4), 3); assert.strictEqual(reflect(9, 4), 1)
// 3x1 pixels R,G,B extended by 2 -> G R | R G B | B G
const src = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255])
const ext = mirrorExtend(src, 3, 1, 2)
assert.strictEqual(ext.length, 7 * 5 * 4)
const rowMid = (x) => Array.from(ext.slice((2 * 7 + x) * 4, (2 * 7 + x) * 4 + 3)).join(',')
assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 6].map(rowMid), ['0,255,0', '255,0,0', '255,0,0', '0,255,0', '0,0,255', '0,0,255', '0,255,0'])
assert.ok(artworkPxPerMm(8000, 6000, 100, 100, 3) <= 300 / 25.4 + 1e-9)

// ---- qr
const m = makeMatrix('hello world', 'M')
assert.strictEqual(m.size, 21)
const bmp = matrixBitmap(m, 8, 4)
const dec = jsQR(bmp.data, bmp.width, bmp.height)
assert.ok(dec && dec.data === 'hello world')
const svg = qrSvg(m, DEFAULT_STYLE, 256)
assert.ok(svg.startsWith('<svg') && svg.includes('id="eyes"') && svg.includes('id="modules"'))
assert.strictEqual((svg.match(/id="eyes"/g) || []).length, 1)
// three eyes x (outer+hole+pupil) = 9 closed squares in eye path
assert.strictEqual((qrSvg(m, DEFAULT_STYLE).match(/id="eyes"[^>]*d="([^"]*)"/)[1].match(/z|(?=M)/g) || []).length >= 9, true)
for (const shape of ['dots', 'rounded', 'diamond', 'bars']) assert.ok(qrSvg(m, { ...DEFAULT_STYLE, shape, eye: 'circle', gradient: true }).includes('<linearGradient'))
const withBadge = qrSvg(m, { ...DEFAULT_STYLE, badge: { kind: 'text', text: 'AB', href: '', pct: 99, color: '#000', bg: '#fff' } })
assert.ok(withBadge.includes('<text'))
assert.strictEqual(effectiveEcl('L', true), 'H'); assert.strictEqual(effectiveEcl('L', false), 'L')
near(contrastRatio('#000000', '#ffffff'), 21, 0.01)
assert.ok(styleContrast({ ...DEFAULT_STYLE, fg: '#aaaaaa' }).ratio < 4)
assert.ok(styleContrast({ ...DEFAULT_STYLE, fg: '#ffffff', bg: '#000000' }).inverted)

// ---- rename
const infos = [
  { name: 'IMG_2.JPG', size: 1, modified: Date.UTC(2024, 0, 2), make: 'Canon', model: 'R5', iso: 400, exifDate: '2023:05:01 12:30:45', w: 4000, h: 3000 },
  { name: 'IMG_10.JPG', size: 1, modified: Date.UTC(2024, 0, 1) },
  { name: 'notes.txt', size: 1, modified: Date.UTC(2024, 0, 3) },
]
const now = new Date(2025, 5, 7, 8, 9, 10)
assert.strictEqual(expandTokens('{make}_{model}_{iso}_{w}x{h}_{exifDate}_{n}_{ext}_{date}_{time}_{zzz}', infos[0], '007', now), 'Canon_R5_400_4000x3000_2023-05-01_123045_007_JPG_2025-06-07_080910_{zzz}')
assert.strictEqual(expandTokens('{camera}', infos[0], '1', now), 'Canon R5')
assert.strictEqual(padNum(7, 3), '007'); assert.strictEqual(padNum(1234, 3), '1234')
let plan = planRenames(infos, { ...DEFAULT_OPTS, counterOn: true, pad: 2, start: 5, step: 5, position: 'prefix', sep: '_' }, now)
assert.deepStrictEqual(plan.rows.map((r) => r.next), ['05_IMG_2.jpg', '10_IMG_10.jpg', '15_notes.txt']) // natural sort by name
plan = planRenames(infos, { ...DEFAULT_OPTS, counterOn: false, findOn: true, find: 'img_(\\d+)', repl: 'photo-$1', regex: true }, now)
assert.deepStrictEqual(plan.rows.map((r) => r.next).sort(), ['notes.txt', 'photo-10.jpg', 'photo-2.jpg'])
plan = planRenames(infos, { ...DEFAULT_OPTS, counterOn: false, findOn: true, find: '(', regex: true }, now)
assert.ok(plan.regexError.length > 0)
plan = planRenames(infos, { ...DEFAULT_OPTS, counterOn: false, sort: 'modified' }, now)
assert.deepStrictEqual(plan.rows.map((r) => r.old), ['IMG_10.JPG', 'IMG_2.JPG', 'notes.txt'])
// collisions
const same = [{ name: 'a.png', size: 1, modified: 1 }, { name: 'A.PNG', size: 1, modified: 2 }, { name: 'b.png', size: 1, modified: 3 }]
let c = planRenames(same, { ...DEFAULT_OPTS, counterOn: false, tplOn: true, template: 'x' }, now)
assert.deepStrictEqual(c.rows.map((r) => r.next), ['x.png', 'x-2.png', 'x-3.png'])
c = planRenames(same, { ...DEFAULT_OPTS, counterOn: false, tplOn: true, template: 'x', autoSuffix: false }, now)
assert.ok(c.blocked === 3 && c.rows.every((r) => r.status === 'collision'))
assert.deepStrictEqual(resolveCollisions(['a', 'A', 'b'], true).names, ['a', 'A-2', 'b'])
// empty + sanitising
c = planRenames([{ name: 'z.png', size: 1, modified: 1 }], { ...DEFAULT_OPTS, counterOn: false, tplOn: true, template: '' }, now)
assert.strictEqual(c.rows[0].status, 'empty'); assert.strictEqual(c.blocked, 1)
assert.strictEqual(sanitizeName('a/b:c*?.png'), 'a_b_c__.png')
assert.strictEqual(sanitizeName('  name.  '), 'name'); assert.strictEqual(sanitizeName('CON.txt'), 'CON_.txt')
assert.strictEqual(applyCase('My Photo_2024 shot', 'kebab'), 'my-photo-2024-shot')
assert.strictEqual(applyCase('myPhotoShot', 'snake'), 'my_photo_shot')
assert.strictEqual(applyCase('my photo-shot', 'title'), 'My Photo-Shot')
assert.strictEqual(formatExifDate('bad'), '')
assert.strictEqual(csvMap([{ old: 'a,b.png', next: 'c.png' }]), 'old_name,new_name\r\n"a,b.png",c.png\r\n')
// template with {ext}
c = planRenames([{ name: 'p.JPG', size: 1, modified: 1 }], { ...DEFAULT_OPTS, counterOn: false, tplOn: true, template: 'shot.{ext}' }, now)
assert.strictEqual(c.rows[0].next, 'shot.jpg')
// ISO from a hand-built EXIF JPEG (little endian)
const tiff = [0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x69, 0x87, 4, 0, 1, 0, 0, 0, 26, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0x27, 0x88, 3, 0, 1, 0, 0, 0, 0x90, 0x01, 0, 0, 0, 0, 0, 0]
const body = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]
const seg = [0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255, ...body]
// tag 0x8769 value points at exif IFD at offset 26 (8 + 2 + 12 + 4 = 26)
assert.strictEqual(readIso(new Uint8Array([0xff, 0xd8, ...seg, 0xff, 0xd9])), 400)

console.log('OK')
