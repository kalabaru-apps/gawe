/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { parseLottie, validateLottie, extractColors, replaceColor, hexToLottie, lottieToHex, frameList, lottieInfo, SAMPLE_LOTTIE } from '../src/lib/visual/lottie.ts'
import { parseSliders, buildFragment, remapLog, PRESETS } from '../src/lib/visual/shader.ts'
import { mulberry32, quantize, traceLabel, simplifyLoop, polygonArea, processLoops, buildSvg, loopPath } from '../src/lib/visual/trace.ts'

// lottie
assert.equal(validateLottie({}).ok, false)
assert.equal(validateLottie([]).ok, false)
assert.equal(parseLottie('nope').ok, false)
assert.match(validateLottie({ v: '5', fr: 30, ip: 0, op: 10, w: 1 }).error, /h, layers/)
assert.equal(validateLottie({ v: '5', fr: 30, ip: 10, op: 10, w: 1, h: 1, layers: [] }).ok, false)
const ok = parseLottie(JSON.stringify(SAMPLE_LOTTIE))
assert.ok(ok.ok)
const info = lottieInfo(ok.data)
assert.equal(info.layers, 2); assert.equal(info.frames, 60); assert.equal(info.seconds, 2)
assert.equal(lottieToHex(hexToLottie('#6366f1')), '#6366f1')
assert.equal(lottieToHex(hexToLottie('#000000')), '#000000')
assert.deepEqual(hexToLottie('#ff0000', 0.5), [1, 0, 0, 0.5])
const cols = extractColors(SAMPLE_LOTTIE).map((c) => c.hex)
assert.deepEqual(cols.sort(), ['#111827', '#6366f1', '#edf2fe'].sort())
const rec = replaceColor(SAMPLE_LOTTIE, '#6366f1', '#ff8800')
assert.ok(extractColors(rec).some((c) => c.hex === '#ff8800'))
assert.ok(!extractColors(rec).some((c) => c.hex === '#6366f1'))
assert.ok(extractColors(SAMPLE_LOTTIE).some((c) => c.hex === '#6366f1'), 'input not mutated')
assert.equal(extractColors(rec).length, 3)
// keyframed colour
const kf = { v: '5', fr: 30, ip: 0, op: 30, w: 10, h: 10, layers: [{ ty: 4, shapes: [{ ty: 'fl', c: { a: 1, k: [{ t: 0, s: [1, 0, 0, 1], e: [0, 0, 1, 1] }, { t: 30, s: [0, 0, 1, 1] }] } }] }] }
assert.deepEqual(extractColors(kf).map((c) => c.hex).sort(), ['#0000ff', '#ff0000'])
assert.equal(extractColors(replaceColor(kf, '#0000ff', '#00ff00')).filter((c) => c.hex === '#00ff00').length, 1)
assert.equal(frameList(60, 30, 30).length, 60)
assert.equal(frameList(60, 30, 15).length, 30)
assert.equal(frameList(3000, 30, 30).length, 300)
assert.equal(frameList(60, 30, 30)[59], 59)

// shader
const s = parseSliders('// @slider speed 0 3 1\n//@slider a -1 1 0.5\n// @slider bad 5 1 2\n// @slider c 0 1 9\n// @slider d 0 1 0\n// @slider e 0 1 0\n// @slider f 0 1 0')
assert.deepEqual(s.map((x) => x.name), ['speed', 'a', 'c', 'd'])
assert.equal(s[2].def, 1)
const g2 = buildFragment('void mainImage(out vec4 f, in vec2 c){}', s, true)
assert.equal(g2.source.split('\n')[0], '#version 300 es')
assert.equal(g2.source.split('\n')[g2.lineOffset], 'void mainImage(out vec4 f, in vec2 c){}')
const g1 = buildFragment('uniform float speed;\nvoid mainImage(out vec4 f, in vec2 c){}', s.slice(0, 1), false)
assert.equal(g1.source.match(/uniform float speed/g).length, 1)
assert.equal(g1.source.split('\n')[g1.lineOffset], 'uniform float speed;')
assert.deepEqual(remapLog("ERROR: 0:15: 'x' : undeclared identifier\nERROR: 0:2: bad\n", 12), ["Line 3: 'x' : undeclared identifier", 'Wrapper: bad'])
assert.deepEqual(remapLog('0:20(5): error: syntax', 10), ['Line 10: error: syntax'])
assert.equal(PRESETS.length, 8)
for (const p of PRESETS) assert.ok(p.code.includes('mainImage') && parseSliders(p.code).length >= 1, p.id)

// trace
const a = mulberry32(5), b = mulberry32(5)
assert.deepEqual([a(), a(), a()], [b(), b(), b()])
const W = 24, H = 24
const img = new Uint8ClampedArray(W * H * 4)
for (let i = 0; i < W * H; i++) { img[i * 4] = (i * 37) % 256; img[i * 4 + 1] = (i * 91) % 256; img[i * 4 + 2] = (i * 13) % 256; img[i * 4 + 3] = 255 }
for (const n of [2, 5, 16]) {
  const q = quantize(img, W, H, n, 1, false)
  assert.ok(q.palette.length >= 1 && q.palette.length <= n)
  assert.deepEqual(quantize(img, W, H, n, 1, false).palette, q.palette, 'deterministic')
}
const clear = new Uint8ClampedArray(4 * 4); clear[3] = 255
assert.equal(quantize(clear, 2, 2, 4, 1, true).labels[1], 255)

const sq = new Uint8Array(20 * 20); for (let y = 5; y < 15; y++) for (let x = 5; x < 15; x++) sq[y * 20 + x] = 1
const sl = traceLabel(sq, 20, 20, 1)
assert.equal(sl.length, 1)
assert.equal(sl[0].length, 4)
assert.equal(simplifyLoop(sl[0], 1).length, 4)
assert.equal(polygonArea(sl[0]), 100)

const R = 40, ring = new Uint8Array(R * R)
let px = 0, discPx = 0
const disc = new Uint8Array(R * R)
for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
  const d = Math.hypot(x + 0.5 - 20, y + 0.5 - 20)
  if (d < 16 && d >= 8) { ring[y * R + x] = 1; px++ }
  if (d < 16) { disc[y * R + x] = 1; discPx++ }
}
const rl = traceLabel(ring, R, R, 1)
assert.equal(rl.length, 2)
assert.ok(rl.some((l) => polygonArea(l) < 0) && rl.some((l) => polygonArea(l) > 0))
assert.equal(rl.reduce((t, l) => t + polygonArea(l), 0), px, 'exact ring area')
const dl = traceLabel(disc, R, R, 1)
const raw = dl.reduce((t, l) => t + l.length, 0)
const simp = processLoops(dl, { tolerance: 1, minArea: 0 })
assert.ok(simp.reduce((t, l) => t + l.length, 0) < raw / 2, 'simplification reduces points')
const area = simp.reduce((t, l) => t + polygonArea(l), 0)
assert.ok(Math.abs(area - discPx) / discPx < 0.04, `disc area ${area} vs ${discPx}`)
assert.equal(processLoops(dl, { tolerance: 0, minArea: 1e6 }).length, 0)
assert.ok(loopPath(simp[0], 0.8).includes('C'))
assert.ok(!loopPath(simp[0], 0).includes('C'))
const out = buildSvg([{ color: '#000000', loops: simp, pixels: discPx }, { color: '#ffffff', loops: [], pixels: 5 }], R, R, { tolerance: 1, minArea: 0, smooth: 0.5, seams: true, bgRect: false })
assert.ok(out.svg.startsWith('<svg') && out.paths === 1 && out.nodes > 4)
console.log('OK')
