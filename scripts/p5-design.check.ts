/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
// Check for the design group (svgpath, icons, pattern). Run: node scripts/p5-design.check.ts
import assert from 'node:assert/strict'
import { parsePath, transformSegs, serialize, anchorsAndHandles, IDENTITY } from '../src/lib/design/svgpath.ts'
import { searchIcons, importLine } from '../src/lib/design/icons.ts'
import { LUCIDE_ICON_NAMES } from '../src/data/lucide-names.ts'
import { tileShapes, rotateQuarter, withWrapCopies, rectArea, tileSvg, PATTERN_KINDS } from '../src/lib/design/pattern.ts'

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `expected ${a} ~ ${b}`)
const str = (d, t = IDENTITY) => serialize(transformSegs(parsePath(d).segs, t))

// --- SVG path parser ---
// Absolute and relative M L C give the same points.
assert.equal(
  serialize(parsePath('M10 10 L20 20 C30 30 40 40 50 50').segs),
  serialize(parsePath('m10 10 l10 10 c10 10 20 20 30 30').segs),
)
assert.equal(serialize(parsePath('M10 10 L20 20 C30 30 40 40 50 50').segs), 'M10 10 L20 20 C30 30 40 40 50 50')

// Arc flags, with and without separators.
let p = parsePath('M0 0 A10 10 0 0110 10').segs[1]
assert.equal(p.op, 'A'); assert.equal(p.large, false); assert.equal(p.sweep, true); assert.equal(p.x, 10); assert.equal(p.y, 10)
p = parsePath('M0 0a5 5 0 1 0 10 0').segs[1]
assert.equal(p.large, true); assert.equal(p.sweep, false); assert.equal(p.x, 10)

// Implicit repeated lineto after M.
let r = parsePath('M0 0 10 10 20 0')
assert.equal(r.error, null); assert.equal(r.segs.length, 3); assert.equal(r.segs[1].op, 'L'); assert.equal(r.segs[2].x, 20)

// H and V.
assert.equal(str('M0 0 H10 V5'), 'M0 0 L10 0 L10 5')

// Z returns to subpath start; relative move after Z starts from there.
assert.equal(str('M0 0 L10 0 L10 10 Z l5 5'), 'M0 0 L10 0 L10 10 Z L5 5')

// S reflects the previous C second control point: (10,10) about (10,0) gives (10,-10).
r = parsePath('M0 0 C0 10 10 10 10 0 S 20 -10 20 0')
assert.equal(r.segs[2].op, 'C'); assert.equal(r.segs[2].x1, 10); assert.equal(r.segs[2].y1, -10)

// Errors are returned, not thrown.
assert.ok(parsePath('L10 10').error)
assert.ok(parsePath('M0 0 X').error)
assert.ok(parsePath('M0 0 Z 5 5').error)
assert.ok(parsePath('M0 0 L10').error)
assert.equal(parsePath('').error, null)
assert.equal(parsePath('').segs.length, 0)

// Anchors and handles for drawing.
const ah = anchorsAndHandles(parsePath('M0 0 C10 0 20 0 30 0').segs)
assert.equal(ah.anchors.length, 2); assert.equal(ah.handles.length, 2)

// --- transforms ---
assert.equal(str('M1 1', { ...IDENTITY, tx: 5, ty: 5, sx: 2, sy: 2 }), 'M7 7')
assert.equal(str('M10 0', { ...IDENTITY, flipX: true }), 'M-10 0')
assert.equal(str('M1 0', { ...IDENTITY, rotate: 90 }), 'M0 1')
assert.equal(str('M0 0', { ...IDENTITY, rotate: 90, tx: 0 }).includes('-0'), false)

// Circle radius 10 scaled (2,1): ellipse rx 20, ry 10, no rotation.
let arc = transformSegs(parsePath('M0 0 A10 10 0 0 1 10 0').segs, { ...IDENTITY, sx: 2, sy: 1 })[1]
near(arc.x, 20); near(arc.rx, 20); near(arc.ry, 10); near(arc.rot, 0)
assert.equal(arc.sweep, true)

// Same circle, scale (2,1) then rotate 90: endpoint (0,20), major axis 20 along y (rot 90).
arc = transformSegs(parsePath('M0 0 A10 10 0 0 1 10 0').segs, { ...IDENTITY, sx: 2, sy: 1, rotate: 90 })[1]
near(arc.x, 0); near(arc.y, 20); near(arc.rx, 20); near(arc.ry, 10); near(arc.rot, 90)

// Flip changes handedness, so sweep flips.
arc = transformSegs(parsePath('M0 0 A10 10 0 0 1 10 0').segs, { ...IDENTITY, flipX: true })[1]
assert.equal(arc.sweep, false)

// --- icons ---
assert.ok(LUCIDE_ICON_NAMES.length > 1000)
assert.ok(LUCIDE_ICON_NAMES.includes('Upload'))
assert.deepEqual(searchIcons(['ArrowLeft', 'ArrowRight', 'Arrow', 'ArrowLeftRight', 'Cloud'], 'arrow left'), ['ArrowLeft', 'ArrowLeftRight'])
assert.deepEqual(searchIcons(['Cloud', 'CloudRain', 'Sun'], 'cloud'), ['Cloud', 'CloudRain'])
assert.deepEqual(searchIcons(['Cloud', 'Sun'], 'missing'), [])
assert.equal(searchIcons(['A', 'B', 'C'], '', 2).length, 2)
assert.equal(importLine('PenTool'), "import { PenTool } from 'lucide-react'")

// --- seamless pattern ---
// Stripe tile 20 with one stripe 10 wide covers exactly half.
near(rectArea(tileShapes('stripes', 20, 10)) / (20 * 20), 0.5)
near(rectArea(tileShapes('checker', 20)) / (20 * 20), 0.5)
// A rect crossing the right edge gets a copy at x - size.
assert.equal(withWrapCopies([{ kind: 'rect', x: 15, y: 0, w: 10, h: 20 }], 20).length, 2)
// Shapes that stay inside get no copies.
assert.equal(withWrapCopies([{ kind: 'rect', x: 0, y: 0, w: 10, h: 20 }], 20).length, 1)
// 90 degree turn of a 10x20 stripe in a 20 tile gives a horizontal band 20 wide and 10 tall.
const turned = rotateQuarter([{ kind: 'rect', x: 0, y: 0, w: 10, h: 20 }], 20, 1)[0]
assert.equal(turned.kind, 'poly')
assert.deepEqual([Math.min(...turned.pts.map((q) => q[0])), Math.max(...turned.pts.map((q) => q[0]))], [0, 20])
assert.deepEqual([Math.min(...turned.pts.map((q) => q[1])), Math.max(...turned.pts.map((q) => q[1]))], [0, 10])
// Waves start and end at the same height, so the horizontal repeat is seamless.
const wave = tileShapes('waves', 40)[0]
near(wave.pts[0][1], wave.pts[wave.pts.length - 1][1], 1e-9)
for (const k of PATTERN_KINDS) {
  const svg = tileSvg(k.value, 32, '#112233', '#ffffff', 1)
  assert.ok(svg.startsWith('<svg'))
  assert.ok(!/NaN|undefined|Infinity/.test(svg), k.value)
}

console.log('OK')
