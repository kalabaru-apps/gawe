/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import { buildIco, buildManifest, buildSnippet, contentBox } from '../src/lib/image/favicon.ts'

const a = new Uint8Array([1, 2, 3]), b = new Uint8Array([4, 5, 6, 7, 8])
const ico = buildIco([{ size: 16, data: a }, { size: 256, data: b }])
const dv = new DataView(ico.buffer)
assert.equal(dv.getUint16(0, true), 0)
assert.equal(dv.getUint16(2, true), 1)
assert.equal(dv.getUint16(4, true), 2)
assert.equal(ico[6], 16); assert.equal(ico[22], 0)
assert.equal(dv.getUint32(6 + 8, true), 3)
assert.equal(dv.getUint32(6 + 12, true), 38)
assert.equal(dv.getUint32(22 + 12, true), 41)
assert.equal(ico.length, 38 + 3 + 5)
assert.deepEqual([...ico.slice(38, 41)], [1, 2, 3])

const m = JSON.parse(buildManifest({ name: 'My "App"', shortName: 'App', themeColor: '#fff000', backgroundColor: '#000000' }))
assert.equal(m.name, 'My "App"'); assert.equal(m.display, 'standalone'); assert.equal(m.icons.length, 3)
const s = buildSnippet('#fff000')
for (const f of ['favicon.ico', 'favicon-16x16.png', 'favicon-32x32.png', 'apple-touch-icon.png', 'site.webmanifest', '#fff000']) assert.ok(s.includes(f), f)
assert.ok(contentBox(10, true) < contentBox(10, false))
assert.ok(Math.abs(contentBox(100, false) - 0.2) < 1e-9)
console.log('OK')
