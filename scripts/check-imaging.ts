/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/check-imaging.ts
import assert from 'node:assert/strict'
import { wrapText } from '../src/lib/og-card.ts'
import { histogram, diffImages, ditherFloydSteinberg, ditherBayer, quantizeGray } from '../src/lib/imaging.ts'

const px = (...rgb) => Uint8ClampedArray.from(rgb.flatMap((c) => [...c, 255]))
const white = px([255, 255, 255], [255, 255, 255])
const black = px([0, 0, 0], [0, 0, 0])

// Histogram
const h = histogram(white)
assert.equal(h.r[255], 2)
assert.equal(h.pixels, 2)
assert.equal(h.meanLuma, 255)
assert.equal(histogram(black).minLuma, 0)

// Diff
const d = diffImages(white, black, 10)
assert.equal(d.changed, 2)
assert.equal(d.changedPct, 100)
assert.equal(d.out[0], 255); assert.equal(d.out[1], 40)
const same = diffImages(white, white, 0)
assert.equal(same.changed, 0)
assert.equal(same.rmsePct, 0)

// Dither output must only use the requested gray levels
const grad = Uint8ClampedArray.from({ length: 4 * 16 * 16 }, (_, k) => (k % 4 === 3 ? 255 : Math.floor(((k >> 2) % 256))))
const allowed = (levels) => new Set(Array.from({ length: levels }, (_, i) => Math.round((255 / (levels - 1)) * i)))
for (const levels of [2, 4, 8]) {
  for (const fn of [ditherFloydSteinberg, ditherBayer, quantizeGray]) {
    const out = fn === quantizeGray ? fn(grad, levels) : fn(grad, 16, 16, levels)
    const ok = allowed(levels)
    for (let i = 0; i < out.length; i += 4) assert.ok(ok.has(out[i]), `${fn.name} ${levels} levels produced ${out[i]}`)
  }
}

// OG wrap: 10px per char
const m = (s) => s.length * 10
assert.deepEqual(wrapText(m, "aaa bbb ccc", 70, 4), ["aaa bbb", "ccc"])
assert.deepEqual(wrapText(m, "one two three four five six", 70, 2), ["one two", "thre…"])
assert.deepEqual(wrapText(m, "abcdefghijklmnop", 50, 3), ["abcde", "fghij", "klmno"])
assert.deepEqual(wrapText(m, "   ", 50), [])

console.log("imaging checks OK")
