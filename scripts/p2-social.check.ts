/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { fitRect } from '../src/lib/image/social.ts'
import { data } from '../src/data/social-sizes.ts'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `expected ${b}, got ${a}`)

// cover: 1600x900 into 1080x1080 -> scale 1.2, 1920 wide, x offset -420
const c = fitRect(1600, 900, 1080, 1080, 'cover')
near(c.scale, 1.2); near(c.dw, 1920); near(c.dh, 1080); near(c.dx, -420); near(c.dy, 0)
assert.equal(c.upscale, true)

// contain: same source -> scale 0.675, 1080x607.5, y offset 236.25
const t = fitRect(1600, 900, 1080, 1080, 'contain')
near(t.scale, 0.675); near(t.dw, 1080); near(t.dh, 607.5); near(t.dx, 0); near(t.dy, 236.25)
assert.equal(t.upscale, false)

// small source enlarged: 800x600 into 1080x1080 contain -> scale 1.35 (flagged)
const u = fitRect(800, 600, 1080, 1080, 'contain')
near(u.scale, 1.35); assert.equal(u.upscale, true)

// exact size -> identity
const id = fitRect(1080, 1080, 1080, 1080, 'cover')
near(id.scale, 1); near(id.dx, 0); assert.equal(id.upscale, false)

// invalid sizes -> null, never NaN
assert.equal(fitRect(0, 900, 1080, 1080, 'cover'), null)
assert.equal(fitRect(1600, 900, 0, 1080, 'contain'), null)

// data sanity
const presets = data.values.presets
const ids = presets.map((p) => p.id)
assert.equal(new Set(ids).size, ids.length, 'preset ids must be unique')
assert.equal(data.status, 'draft')
assert.ok(data.sources.length > 0)
for (const p of presets) {
  assert.ok(Number.isInteger(p.w) && p.w > 0 && Number.isInteger(p.h) && p.h > 0, `bad size ${p.id}`)
  assert.ok(p.safe.x >= 0 && p.safe.x < 0.5 && p.safe.y >= 0 && p.safe.y < 0.5, `bad safe ${p.id}`)
}
const ig = presets.find((p) => p.id === 'ig-post-square')
assert.equal(ig.w, 1080); assert.equal(ig.h, 1080)
const x = presets.find((p) => p.id === 'x-post')
assert.equal(x.w, 1600); assert.equal(x.h, 900)

console.log('OK')
