/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { validPrefix, exhibitLabel, toWinAnsi, stampBox, indexPageCount, startPages, fitText } from '../src/lib/legal/exhibit.ts'
import { passwordErrorKind, decideUnlock, rebuildSummary, ptFromPx } from '../src/lib/pdf/unlock.ts'
import { hex, rgbToHsl, fitSize, pixelAt, extractPalette, cssVars, tailwindColors } from '../src/lib/image/palette.ts'
import { findOverlap, stackLayout, commonWidth, tooLarge } from '../src/lib/image/stitch.ts'
import { mulberry32 } from '../src/lib/visual/spiro.ts'

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `expected ${b}, got ${a}`)

// exhibit
assert.equal(exhibitLabel('P-', 1, 0), 'P-1')
assert.equal(exhibitLabel('A-', 1, 2), 'A-3')
assert.equal(validPrefix('P-'), true)
assert.equal(validPrefix('Ä-'), false)
assert.equal(validPrefix('ABCDEFGHIJK'), false)
assert.equal(toWinAnsi('a\n b\u20ac '), 'a b?')
const box = stampBox(595.28, 841.89, 40)
near(box.w, 56); near(box.h, 22); near(box.x, 503.28); near(box.y, 783.89)
assert.equal(indexPageCount(0), 1)
assert.equal(indexPageCount(28), 1)
assert.equal(indexPageCount(29), 2)
assert.deepEqual(startPages([2, 3]), [2, 4])
assert.equal(startPages(Array(29).fill(1))[0], 3)
assert.equal(fitText('abcdefghij', 6, (s) => s.length), 'abc...')
assert.equal(fitText('short', 6, (s) => s.length), 'short')

// unlock
assert.equal(passwordErrorKind({ name: 'PasswordException', code: 1 }), 'need')
assert.equal(passwordErrorKind({ name: 'PasswordException', code: 2 }), 'wrong')
assert.equal(passwordErrorKind(new Error('x')), 'other')
const probe = (o) => ({ parsed: true, encrypted: false, needsPassword: false, passwordGiven: false, passwordOk: null, ...o })
assert.deepEqual(decideUnlock(probe({})), { kind: 'none' })
assert.deepEqual(decideUnlock(probe({ parsed: false, needsPassword: true })), { kind: 'ask-password' })
assert.deepEqual(decideUnlock(probe({ parsed: false, needsPassword: true, passwordGiven: true, passwordOk: false })), { kind: 'wrong-password' })
assert.deepEqual(decideUnlock(probe({ parsed: false, needsPassword: true, passwordGiven: true, passwordOk: true })), { kind: 'rebuild', reason: 'user-password' })
assert.deepEqual(decideUnlock(probe({ encrypted: true })), { kind: 'rebuild', reason: 'owner-restricted' })
assert.deepEqual(decideUnlock(probe({ parsed: false })), { kind: 'repair' })
assert.ok(rebuildSummary(5, 0).startsWith('All 5'))
assert.ok(rebuildSummary(5, 2).startsWith('3 of 5'))
near(ptFromPx(1240), 595.2)

// palette
assert.equal(hex([255, 0, 128]), '#ff0080')
assert.equal(hex([0, 0, 0]), '#000000')
assert.deepEqual(rgbToHsl([255, 0, 0]), [0, 100, 50])
assert.deepEqual(rgbToHsl([0, 0, 255]), [240, 100, 50])
assert.deepEqual(rgbToHsl([128, 128, 128]), [0, 0, 50])
assert.deepEqual(fitSize(1000, 500, 200), { w: 200, h: 100 })
assert.deepEqual(fitSize(100, 50, 200), { w: 100, h: 50 })
assert.deepEqual(pixelAt(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 0]), 2, 1, 0), { rgb: [4, 5, 6], alpha: 0 })
const two = new Uint8ClampedArray(200 * 4)
for (let i = 0; i < 200; i++) { const red = i < 100; two.set([red ? 255 : 0, 0, red ? 0 : 255, 255], i * 4) }
const pal2 = extractPalette(two, 2, 7)
assert.deepEqual(pal2.map((s) => s.hex).sort(), ['#0000ff', '#ff0000'])
assert.deepEqual(pal2.map((s) => s.count), [100, 100])
near(pal2[0].share, 0.5)
assert.deepEqual(extractPalette(new Uint8ClampedArray(16), 3, 1), [])
assert.ok(extractPalette(two.slice(0, 8), 10, 1).length <= 2)
// three noisy clusters should come back as three near-pure colours
const rng = mulberry32(42)
const noisy = new Uint8ClampedArray(90 * 4)
const bases = [[255, 0, 0], [0, 255, 0], [0, 0, 255]]
for (let i = 0; i < 90; i++) {
  const b = bases[Math.floor(i / 30)]
  noisy.set(b.map((v) => Math.min(255, Math.max(0, v + Math.round((rng() - 0.5) * 6)))).concat([255]), i * 4)
}
const pal3 = extractPalette(noisy, 3, 5)
assert.equal(pal3.length, 3)
for (const b of bases) assert.ok(pal3.some((s) => s.rgb.every((v, j) => Math.abs(v - b[j]) <= 6)), `no cluster near ${b}`)
assert.deepEqual(extractPalette(noisy, 4, 9), extractPalette(noisy, 4, 9))
assert.equal(cssVars([{ hex: '#ff0000' }], 'brand'), ':root {\n  --brand-1: #ff0000;\n}')
assert.equal(JSON.parse(tailwindColors([{ hex: '#ff0000' }])).colors['palette-1'], '#ff0000')

// stitch
const mkPix = (rows) => {
  const w = rows[0].length, h = rows.length, data = new Uint8ClampedArray(w * h * 4)
  rows.forEach((r, y) => r.forEach((v, x) => data.set([v, v, v, 255], (y * w + x) * 4)))
  return { w, h, data }
}
const rr = mulberry32(3)
const full = Array.from({ length: 30 }, () => Array.from({ length: 5 }, () => Math.floor(rr() * 256)))
const A = mkPix(full.slice(0, 20)), B = mkPix(full.slice(12, 30))
assert.deepEqual(findOverlap(A, B), { overlap: 8, matched: true })
const other = mkPix(Array.from({ length: 18 }, () => Array.from({ length: 5 }, () => Math.floor(rr() * 256))))
assert.deepEqual(findOverlap(A, other), { overlap: 0, matched: false })
const white = (n) => Array.from({ length: n }, () => [255, 255, 255, 255, 255])
const blankTop = mkPix(full.slice(0, 10).concat(white(20)))
const blankBottom = mkPix(white(20).concat(full.slice(0, 10)))
assert.equal(findOverlap(blankTop, blankBottom).matched, false)
assert.equal(findOverlap(A, mkPix([[1, 2, 3]])).matched, false)
assert.deepEqual(stackLayout([100, 50, 80], [10, 0]), { y: [0, 90, 140], total: 220 })
assert.deepEqual(stackLayout([10, 10], [99]), { y: [0, 0], total: 10 })
assert.equal(commonWidth([3, 9, 5]), 9)
assert.equal(tooLarge(16385, 10), true)
assert.equal(tooLarge(16384, 16384), false)

console.log('OK')
