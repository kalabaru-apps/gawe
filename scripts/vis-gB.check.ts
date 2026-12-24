/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import * as L from '../src/lib/visual/csslayout.ts'
import * as K from '../src/lib/visual/keyframes.ts'
import * as M from '../src/lib/visual/mesh.ts'
import * as C from '../src/lib/visual/cvd.ts'
import * as T from '../src/lib/visual/typescale.ts'

// csslayout
for (const ok of ['1fr 200px', 'repeat(3, 1fr)', 'repeat(auto-fill, minmax(140px, 1fr))', 'auto minmax(100px, 2fr) 20%', 'fit-content(300px) 1fr']) assert.ok(L.parseTracks(ok).ok, ok)
for (const bad of ['', 'foo', '1fr 2', 'repeat(0, 1fr)', 'minmax(1fr)', 'repeat(2, 1fr', 'repeat(x, 1fr)', 'repeat(2, repeat(2, 1fr))']) assert.ok(!L.parseTracks(bad).ok, bad)
assert.strictEqual(L.countTracks('repeat(3, 1fr) 200px'), 4)
assert.strictEqual(L.countTracks('repeat(2, 1fr 2fr)'), 4)
assert.strictEqual(L.gridCss(L.GRID_PRESETS[2].state), '.container {\n  display: grid;\n  grid-template-columns: 220px 1fr;\n  grid-template-rows: auto;\n  gap: 12px;\n}\n\n.item-1 {\n  grid-column: 1;\n  grid-row: 1;\n}\n\n.item-2 {\n  grid-column: 2;\n  grid-row: 1;\n}')
assert.deepStrictEqual(L.gridItemDecls({ colStart: 2, colSpan: 3, rowStart: 0, rowSpan: 2 }), [['grid-column', '2 / span 3'], ['grid-row', 'span 2']])
assert.strictEqual(L.flexCss({ ...L.DEFAULT_FLEX, wrap: 'nowrap', items: [{ ...L.defaultFlexItem(), grow: 1 }] }), '.container {\n  display: flex;\n  gap: 12px;\n}\n\n.item-1 {\n  flex: 1 1 auto;\n}')
assert.strictEqual(L.layoutHtml(2), '<div class="container">\n  <div class="item-1">1</div>\n  <div class="item-2">2</div>\n</div>')

// keyframes
const f = (id, at, p) => K.mkFrame(id, at, p)
assert.deepStrictEqual(K.sortFrames([f(1, 100), f(2, 0), f(3, 50)]).map((x) => x.at), [0, 50, 100])
const merged = K.mergeFrames([f(1, 0), f(2, 50, { tx: 1 }), f(3, 50, { tx: 9 }), f(4, 100)])
assert.strictEqual(merged.length, 3); assert.strictEqual(merged[1].tx, 9)
assert.strictEqual(K.keyframesCss([f(1, 0), f(2, 100, { opacity: 0 })], 'x'), '@keyframes x {\n  0% {\n    opacity: 1;\n  }\n  100% {\n    opacity: 0;\n  }\n}')
assert.ok(K.keyframesCss([f(1, 0), f(2, 100, { tx: 5 })]).includes('translate(5px, 0px) scale(1) rotate(0deg)'))
assert.deepStrictEqual(K.parseBezier('cubic-bezier(0.1, -0.5, 0.9, 1.5)'), [0.1, -0.5, 0.9, 1.5])
assert.strictEqual(K.parseBezier('cubic-bezier(1.5, 0, 0.5, 1)'), null)
assert.strictEqual(K.parseBezier('cubic-bezier(1, 2, 3)'), null)
assert.deepStrictEqual(K.parseBezier('ease'), [0.25, 0.1, 0.25, 1])
assert.strictEqual(K.timingToString([0.42, 0, 0.58, 1]), 'ease-in-out')
assert.strictEqual(K.timingToString([0.1, 0.2, 0.3, 0.4]), 'cubic-bezier(0.1, 0.2, 0.3, 0.4)')
assert.deepStrictEqual(K.bezierPoint([0.25, 0.1, 0.25, 1], 1), [1, 1])
assert.strictEqual(K.animRule({ ...K.DEFAULT_ANIM }, 'a'), '.animated {\n  animation: a 1200ms ease infinite both;\n}')
for (const p of K.ANIM_PRESETS) assert.ok(K.keyframesCss(p.frames()).includes('@keyframes'))

// mesh
const a = M.randomMesh(42, 5), b = M.randomMesh(42, 5), c = M.randomMesh(43, 5)
assert.deepStrictEqual(a, b); assert.notDeepStrictEqual(a, c)
assert.strictEqual(M.randomMesh(1, 8).points.length, 8)
const css = M.meshCss({ base: '#000000', blend: 'normal', grain: 0, seed: 1, points: [{ x: 0.3, y: 0.4, color: '#ff0000', radius: 0.6 }] })
assert.strictEqual(css, 'background-color: #000000;\nbackground-image:\n  radial-gradient(ellipse 60% 60% at 30% 40%, rgb(255 0 0) 0%, rgb(255 0 0 / 0) 100%);')
assert.ok(M.meshCss({ ...a, blend: 'screen' }).includes('background-blend-mode: soft-light, screen, screen'))
assert.ok(M.meshSvg(a).includes('<radialGradient id="p4"'))

// cvd
const BLACK = [0, 0, 0], WHITE = [255, 255, 255]
assert.ok(Math.abs(C.contrast(BLACK, WHITE) - 21) < 1e-9)
assert.deepStrictEqual(C.badges(4.6), { aaLarge: true, aa: true, aaa: false })
for (const v of ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia']) for (const g of [[128, 128, 128], [40, 40, 40], [220, 220, 220]]) {
  const s = C.simulate(g, v)
  assert.ok(s.every((x) => Math.abs(x - g[0]) < 1.5), `${v} grey ${s}`)
}
const rd = C.simulate([255, 0, 0], 'protanopia'); assert.ok(rd[0] < 120)
assert.deepStrictEqual(C.parsePalette('#FF0000, 0f0 and #0000ff #ff0000'), ['#ff0000', '#00ff00', '#0000ff'])
assert.ok(C.deltaE76(BLACK, WHITE) > 99)
const pairs = C.confusablePairs([[200, 60, 40], [90, 140, 40]], 12)
assert.ok(pairs.some((p) => p.vision === 'deuteranopia' || p.vision === 'protanopia'))
const px = new Uint8ClampedArray([255, 0, 0, 255]); C.simulateImageData(px, 'achromatopsia'); assert.ok(px[0] === px[1] && px[1] === px[2] && px[3] === 255)
assert.ok(Math.abs(C.fluidAt(16, 24, 320, 1200, 320) - 16) < 1e-9)
assert.ok(Math.abs(C.fluidAt(16, 24, 320, 1200, 1200) - 24) < 1e-9)
assert.ok(Math.abs(C.fluidAt(16, 24, 320, 1200, 5000) - 24) < 1e-9)
assert.strictEqual(C.fluidClamp(16, 16, 320, 1200), 'clamp(1rem, 1rem + 0vw, 1rem)')
assert.ok(C.fluidCss({ minVw: 320, maxVw: 1200, baseMin: 16, baseMax: 20, ratioMin: 1.2, ratioMax: 1.25, from: -1, to: 1 }).includes('--step-m1:'))

// typescale
const sc = T.modularScale(16, 1.25, -2, 2)
assert.deepStrictEqual(sc.map((s) => s.px), [10.24, 12.8, 16, 20, 25])
assert.strictEqual(sc[2].rem, 1); assert.strictEqual(T.roundTo(1.23456, 2), 1.23)
assert.strictEqual(T.modularScale(10, 1.618, 3, 3)[0].px, 42.36)
assert.ok(T.cssVars(sc, 'rem', T.PAIRINGS[0], 1.5, 0).includes('--step-m2: 0.64rem;'))
assert.ok(T.tailwindTheme(sc, 'px', T.PAIRINGS[0]).startsWith('@theme {\n  --text-step-m2: 10.24px;'))
assert.strictEqual(JSON.parse(T.scaleJson(sc, 'rem', T.PAIRINGS[1], 1.4, 0.01)).fontSize['step-2'], '1.563rem')
console.log('OK')
