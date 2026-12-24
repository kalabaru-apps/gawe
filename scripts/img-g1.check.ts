/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { rotatedBounds, initialCrop, fitAspect, moveRect, resizeRect, applyAdjust, exportSize, aspectRatio } from '../src/lib/image/editor.ts'
import { dominantBorderColor, chromaAlpha, morph, feather, finalAlpha } from '../src/lib/image/bgremove.ts'
import { cellsFor, coverFit, panFocus, LAYOUTS } from '../src/lib/image/collage.ts'

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} !~ ${b}`)
const inside = (r, W, H) => assert.ok(r.x >= -1e-9 && r.y >= -1e-9 && r.x + r.w <= W + 1e-9 && r.y + r.h <= H + 1e-9, JSON.stringify(r))

// editor
const b90 = rotatedBounds(300, 200, 90); near(b90.w, 200); near(b90.h, 300)
const b45 = rotatedBounds(100, 100, 45); near(b45.w, 141.4213562, 1e-4)
near(aspectRatio('16:9', 1, 1), 16 / 9); assert.equal(aspectRatio('free', 1, 1), null)
const ic = initialCrop(1000, 500, 1); near(ic.w, 500); near(ic.x, 250)
inside(fitAspect({ x: 10, y: 10, w: 400, h: 300 }, 16 / 9, 1000, 500), 1000, 500)
assert.deepEqual(moveRect({ x: 0, y: 0, w: 100, h: 100 }, -50, 900, 500, 500), { x: 0, y: 400, w: 100, h: 100 })
const start = { x: 200, y: 100, w: 400, h: 200 }
for (const hd of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'])
  for (const [dx, dy] of [[50, 30], [-900, -900], [900, 900], [0, 0], [-40, 70]]) {
    for (const ratio of [null, 1, 16 / 9, 9 / 16]) {
      const r = resizeRect(start, hd, dx, dy, ratio, 1000, 600)
      inside(r, 1000, 600)
      assert.ok(r.w >= 8 - 1e-9 && r.h >= 8 - 1e-9, `min ${hd} ${JSON.stringify(r)}`)
      if (ratio) near(r.w / r.h, ratio, 1e-6)
    }
  }
assert.deepEqual(resizeRect(start, 'e', 100, 0, null, 1000, 600), { x: 200, y: 100, w: 500, h: 200 })
const se = resizeRect(start, 'se', 100, 0, 2, 1000, 600); near(se.x, 200); near(se.y, 100)
const px = new Uint8ClampedArray([100, 150, 200, 255]); applyAdjust(px, { brightness: 0, contrast: 0, saturation: 0, warmth: 0 })
assert.deepEqual([...px], [100, 150, 200, 255])
applyAdjust(px, { brightness: 20, contrast: 0, saturation: 0, warmth: 0 }); assert.ok(px[0] > 100 && px[3] === 255)
const gp = new Uint8ClampedArray([200, 50, 20, 255]); applyAdjust(gp, { brightness: 0, contrast: 0, saturation: -100, warmth: 0 })
assert.ok(gp[0] === gp[1] && gp[1] === gp[2])
assert.deepEqual(exportSize(2000, 1000, 'percent', 50), { w: 1000, h: 500 })
assert.deepEqual(exportSize(2000, 1000, 'max', 500), { w: 500, h: 250 })
assert.deepEqual(exportSize(2000, 1000, 'none', 0), { w: 2000, h: 1000 })

// bgremove: 10x10 white, centre 4x4 red, a white hole inside the red
const W = 10, H = 10, d = new Uint8ClampedArray(W * H * 4)
for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0; const red = x >= 3 && x < 7 && y >= 3 && y < 7; const hole = x === 5 && y === 5
  d.set(red && !hole ? [220, 20, 20, 255] : [250, 250, 250, 255], i * 4) }
assert.deepEqual(dominantBorderColor(d, W, H), [250, 250, 250])
const P = { method: 'auto', tol: 10, soft: 0, key: null, wand: [], feather: 0, grow: 0 }
const a = finalAlpha(d, W, H, P, null)
assert.equal(a[0], 0); assert.equal(a[4 * W + 4], 255); assert.equal(a[5 * W + 5], 255) // hole not connected to border
const wand = finalAlpha(d, W, H, { ...P, method: 'wand', wand: [[5, 5]] }, null)
assert.equal(wand[5 * W + 5], 0); assert.equal(wand[0], 255)
const key = chromaAlpha(d, W, H, [250, 250, 250], 10, 0); assert.equal(key[5 * W + 5], 0); assert.equal(key[4 * W + 4], 255)
const brush = new Uint8Array(W * H); brush[0] = 1; brush[4 * W + 4] = 2
const bm = finalAlpha(d, W, H, P, brush); assert.equal(bm[0], 255); assert.equal(bm[4 * W + 4], 0)
const sq = new Uint8Array(W * H); for (let y = 3; y < 7; y++) for (let x = 3; x < 7; x++) sq[y * W + x] = 255
const cnt = (m) => m.reduce((n, v) => n + (v > 0 ? 1 : 0), 0)
assert.ok(cnt(morph(sq, W, H, 1)) > 16); assert.ok(cnt(morph(sq, W, H, -1)) < 16); assert.equal(cnt(morph(sq, W, H, -1)), 4)
const fe = feather(sq, W, H, 2); assert.ok(fe[4 * W + 4] <= 255 && fe[3 * W + 2] > 0 && fe[0] < 255 && cnt(fe) > 16)
assert.ok(feather(new Uint8Array(100).fill(255), W, H, 3).every((v) => v === 255))

// collage
for (const l of LAYOUTS) for (const [gap, pad, bar] of [[0, 0, 0], [10, 20, 0], [24, 40, 100]]) {
  const cells = cellsFor(l.id, 1200, 900, gap, pad, bar)
  assert.equal(cells.length, l.cells.length)
  cells.forEach((c, i) => { inside(c, 1200, 900 - bar); assert.ok(c.w > 0 && c.h > 0)
    cells.slice(i + 1).forEach((o) => assert.ok(c.x + c.w <= o.x + 1e-6 || o.x + o.w <= c.x + 1e-6 || c.y + c.h <= o.y + 1e-6 || o.y + o.h <= c.y + 1e-6, `overlap ${l.id}`)) })
}
const two = cellsFor('cols2', 1000, 500, 20, 10); near(two[1].x - (two[0].x + two[0].w), 20)
const cv = coverFit(4000, 3000, { x: 0, y: 0, w: 500, h: 500 }, 'cover', 0, 1)
near(cv.sw / cv.sh, 1); assert.ok(cv.sx >= 0 && cv.sx + cv.sw <= 4000 + 1e-6 && cv.sy + cv.sh <= 3000 + 1e-6)
const ct = coverFit(400, 300, { x: 0, y: 0, w: 500, h: 500 }, 'contain'); assert.ok(ct.dw <= 500 && ct.dh <= 500)
assert.equal(panFocus(0.5, 10, 0), 0.5); assert.equal(panFocus(0.5, -9999, 100), 1); assert.equal(panFocus(0.5, 9999, 100), 0)
console.log('OK')
