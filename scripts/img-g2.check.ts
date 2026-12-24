/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import { splitLengths, cropToRatio, gridRects, postOrder } from '../src/lib/image/split.ts'
import { mmToPx, placement, clampCenter, packSheet, ID_PRESETS } from '../src/lib/image/idphoto.ts'
import { searchTarget } from '../src/lib/image/targetsize.ts'

// split
assert.deepStrictEqual(splitLengths(10, 3), [4, 3, 3])
for (const [w, c, gap, trim] of [[1000, 3, 0, 0], [1001, 3, 10, 5], [1080, 7, 3, 0], [97, 4, 0, 1]]) {
  const t = gridRects({ x: 0, y: 0, w, h: 50 }, c, 1, gap, trim)
  assert.strictEqual(t.length, c)
  assert.strictEqual(t.reduce((n, r) => n + r.w, 0), w - 2 * trim - gap * (c - 1))
  for (let i = 1; i < t.length; i++) assert.strictEqual(t[i].x, t[i - 1].x + t[i - 1].w + gap)
}
assert.strictEqual(gridRects({ x: 0, y: 0, w: 2, h: 2 }, 3, 3).length, 0)
const r45 = cropToRatio(1000, 1000, 4 / 5)
assert.deepStrictEqual(r45, { x: 100, y: 0, w: 800, h: 1000 })
const wide = cropToRatio(3000, 1000, 1)
assert.deepStrictEqual(wide, { x: 1000, y: 0, w: 1000, h: 1000 })
assert.deepStrictEqual(postOrder(3, true), [3, 2, 1])

// idphoto
assert.strictEqual(mmToPx(35, 300), 413)
assert.strictEqual(mmToPx(45, 300), 531)
assert.strictEqual(mmToPx(50.8, 300), 600)
assert.strictEqual(ID_PRESETS.length, 9)
const p = placement(2000, 1000, 400, 400, 1, 1000, 500)
assert.strictEqual(p.scale, 0.4)
assert.strictEqual(p.dx, 200 - 400)
let c = clampCenter(2000, 1000, 400, 400, 1, 0, 0)
assert.deepStrictEqual(c, { cx: 500, cy: 500 })
c = clampCenter(2000, 1000, 400, 400, 0.5, 0, 0)
assert.deepStrictEqual(c, { cx: 1000, cy: 500 })
for (const [pw, ph, mg, gp, n] of [[413, 531, 50, 20, 0], [600, 600, 30, 0, 0], [354, 472, 60, 10, 5], [236, 354, 40, 10, 0]]) {
  const paperW = 1200, paperH = 1800
  const s = packSheet(paperW, paperH, pw, ph, mg, gp, n)
  assert.strictEqual(s.positions.length, s.count)
  if (n) assert.ok(s.count <= n)
  for (const a of s.positions) {
    assert.ok(a.x >= mg - 0.01 && a.y >= mg - 0.01 && a.x + a.w <= paperW - mg + 0.01 && a.y + a.h <= paperH - mg + 0.01)
  }
  for (let i = 0; i < s.count; i++) for (let j = i + 1; j < s.count; j++) {
    const a = s.positions[i], b = s.positions[j]
    assert.ok(a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01)
  }
}
assert.strictEqual(packSheet(1200, 1800, 1300, 1900, 0, 0).count, 0)

// targetsize: fake monotonic encoder, size = 1e6 * scale^2 * (0.1 + q)
const enc = async (q, s) => Math.round(1e6 * s * s * (0.1 + q))
let r = await searchTarget(enc, { targetBytes: 2e6, minQuality: 0.3, minScale: 1 })
assert.ok(r.ok && r.quality === 0.95 && r.scale === 1)
r = await searchTarget(enc, { targetBytes: 600000, minQuality: 0.3, minScale: 1 })
assert.ok(r.ok && r.scale === 1 && r.size <= 600000 && r.quality > 0.49 && r.quality <= 0.5)
r = await searchTarget(enc, { targetBytes: 300000, minQuality: 0.3, minScale: 1 })
assert.ok(!r.ok && r.reason && r.quality === 0.3)
r = await searchTarget(enc, { targetBytes: 300000, minQuality: 0.3, minScale: 0.4 })
assert.ok(r.ok && r.quality === 0.3 && r.scale < 1 && r.scale >= 0.4 && r.size <= 300000 && (await enc(0.3, r.scale + 0.02)) > 300000 * 0.9)
r = await searchTarget(enc, { targetBytes: 10000, minQuality: 0.3, minScale: 0.4 })
assert.ok(!r.ok && r.scale === 0.4 && r.reason)

console.log('OK')
