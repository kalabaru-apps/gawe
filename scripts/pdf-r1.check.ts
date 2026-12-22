/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/pdf-r1.check.ts
import assert from 'node:assert/strict'
import { applyShortcut, clickSelect } from '../src/lib/pdf/pageselect.ts'
import { layoutImagePage, pixelSize, exceedsCanvas } from '../src/lib/pdf/imagepdf.ts'

const arr = (s) => [...s].sort((a, b) => a - b)
assert.deepEqual(arr(applyShortcut('odd', 5, new Set())), [0, 2, 4])
assert.deepEqual(arr(applyShortcut('even', 5, new Set())), [1, 3])
assert.deepEqual(arr(applyShortcut('invert', 4, new Set([0, 3]))), [1, 2])
assert.deepEqual(arr(applyShortcut('last', 4, new Set())), [3])
assert.deepEqual(arr(applyShortcut('first', 0, new Set())), [])
assert.equal(applyShortcut('all', 3, new Set()).size, 3)

let r = clickSelect(new Set(), 2, null, false)
assert.deepEqual(arr(r.next), [2]); assert.equal(r.anchor, 2)
r = clickSelect(r.next, 5, r.anchor, true)
assert.deepEqual(arr(r.next), [2, 3, 4, 5])
r = clickSelect(r.next, 0, r.anchor, true)
assert.deepEqual(arr(r.next), [0, 1, 2, 3, 4, 5])
r = clickSelect(r.next, 3, null, false)
assert.ok(!r.next.has(3))

let p = layoutImagePage(800, 600, 'fit', 'auto', 10)
assert.deepEqual([p.pageW, p.pageH, p.x, p.w], [820, 620, 10, 800])
p = layoutImagePage(1000, 500, 'a4', 'auto', 0)
assert.ok(p.pageW > p.pageH && Math.abs(p.w - 841.89) < 0.01 && p.x < 0.01)
p = layoutImagePage(1000, 500, 'letter', 'portrait', 36)
assert.equal(p.pageW, 612); assert.ok(Math.abs(p.w - 540) < 0.01)
assert.deepEqual(pixelSize(612, 792, 150), { w: 1275, h: 1650 })
assert.ok(exceedsCanvas(20000, 10)); assert.ok(!exceedsCanvas(1275, 1650))
console.log('pdf-r1 OK')
