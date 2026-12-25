/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { build, toText, clampValue, polygon, smoothShadow, DEFAULTS, mixHex, declsToStyle } from '../src/lib/visual/css-extra.ts'
import { convert, rebase, parseRates, formatMoney, ratesToCsv } from '../src/lib/office/fx.ts'

// clamp: 16px@320 -> 32px@1280: slope 1.6667vw, intercept 0.6667rem
assert.equal(clampValue(16, 32, 320, 1280), 'clamp(1rem, 0.6667rem + 1.6667vw, 2rem)')
assert.equal(clampValue(16, 32, 1280, 320), null)
const v = clampValue(16, 32, 320, 1280).match(/([\d.]+)rem \+ ([\d.]+)vw/)
assert.ok(Math.abs(Number(v[1]) * 16 - (16 - (16 / 960) * 320)) < 1e-3)
assert.ok(Math.abs(Number(v[2]) - 100 * (16 / 960)) < 1e-3)
assert.equal(clampValue(32, 16, 320, 1280), 'clamp(1rem, 2.3333rem - 1.6667vw, 2rem)')
// negative intercept: 16px@640 -> 48px@1280 slope 5vw, inter = 16-32 = -16px = -1rem
assert.equal(clampValue(16, 48, 640, 1280), 'clamp(1rem, -1rem + 5vw, 3rem)')

// gradient text exact
assert.deepEqual(build('gtext', DEFAULTS.gtext).decls, [
  'background: linear-gradient(90deg, #6366f1, #ec4899)', '-webkit-background-clip: text', 'background-clip: text',
  '-webkit-text-fill-color: transparent', 'color: transparent'])
// smooth shadow exact
assert.equal(smoothShadow(3, 1, 0.1, '#000000'),
  '0px 1px 2px rgba(0, 0, 0, 0.10), 0px 2px 4px rgba(0, 0, 0, 0.10), 0px 4px 8px rgba(0, 0, 0, 0.10)')
// aspect + text block
assert.equal(toText(build('aspect', { w: 16, h: 9 })), '.box {\n  aspect-ratio: 16 / 9;\n  width: 100%;\n}')
assert.equal(polygon([{ x: 50, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]), 'polygon(50% 0%, 100% 100%, 0% 100%)')
assert.equal(mixHex('#000000', '#ffffff', 50), '#808080')
assert.equal(build('grid', { mode: 'fit', cols: 3, minw: 200, rows: 0, gap: 16 }).decls[1], 'grid-template-columns: repeat(auto-fit, minmax(200px, 1fr))')
assert.equal(declsToStyle(['-webkit-background-clip: text', 'border-radius: 4px']).WebkitBackgroundClip, 'text')

// fx
const rates = { USD: 1, IDR: 16000, EUR: 0.9 }
assert.ok(Math.abs(convert(100, 'EUR', 'IDR', rates) - (100 / 0.9) * 16000) < 1e-6)
assert.equal(convert(1, 'EUR', 'JPY', rates), null)
assert.equal(rebase(rates, 'IDR').IDR, 1)
assert.equal(rebase(rates, 'IDR').USD, 1 / 16000)
const p = parseRates('USD,1\nidr 16000\nEUR=0.9\nbad')
assert.deepEqual(p.rates, rates)
assert.equal(p.errors.length, 1)
assert.deepEqual(parseRates('{"USD":1,"IDR":16000}').rates, { USD: 1, IDR: 16000 })
assert.equal(formatMoney(1777777.6, 'IDR'), '1,777,778')
assert.equal(formatMoney(1.005, 'JPY'), '1')
assert.equal(ratesToCsv({ USD: 1 }), 'USD,1')
console.log('OK')
