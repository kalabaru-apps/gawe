/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import { lanczos, weightsFor, resample, unsharp, denoise, runUpscale, overCap } from '../src/lib/image/upscale.ts'
import { homography, applyH, invert3, quadSize, outputSize, warp, detectQuad, enhance } from '../src/lib/image/perspective.ts'
import { NEUTRAL, PRESETS, withPreset, makeGrade, writeCube, parseCube, lookupCube, applyToImage, vignetteGain } from '../src/lib/image/grade.ts'

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`)
const flat = (w, h, v) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(v) })

// ---- upscale
for (const f of [0, 0.25, 0.5, 0.8]) {
  let s = 0
  for (let k = -2; k <= 3; k++) s += lanczos(f - k)
  near(s, 1, 0.03)
}
for (const m of ['lanczos', 'bicubic', 'nearest']) {
  const w = weightsFor(7, 21, m)
  for (let i = 0; i < 21; i++) {
    let s = 0
    for (let t = w.off[i]; t < w.off[i + 1]; t++) s += w.w[t]
    near(s, 1, 1e-5)
  }
  const c = await resample(flat(5, 4, 137), 15, 12, m)
  assert.ok(c.data.every((v, i) => v === (i % 4 === 3 ? 137 : 137)))
}
const down = await resample(flat(40, 40, 90), 10, 10, 'lanczos')
assert.ok(down.data.every((v) => v === 90))
const grad = { width: 2, height: 2, data: new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255]) }
for (const m of ['lanczos', 'bicubic']) {
  const up = await resample(grad, 4, 4, m)
  assert.strictEqual(up.width, 4)
  for (let y = 0; y < 4; y++) for (let x = 1; x < 4; x++) assert.ok(up.data[(y * 4 + x) * 4] >= up.data[(y * 4 + x - 1) * 4], `${m} not monotonic`)
}
const nn = await resample(grad, 4, 4, 'nearest')
assert.deepStrictEqual([...nn.data.slice(0, 16).filter((_, i) => i % 4 === 0)], [0, 0, 255, 255])
const f = flat(16, 16, 100)
await unsharp(f, 150, 2)
assert.ok(f.data.every((v, i) => i % 4 === 3 || v === 100))
const edge = flat(16, 16, 0)
for (let y = 0; y < 16; y++) for (let x = 8; x < 16; x++) for (let c = 0; c < 3; c++) edge.data[(y * 16 + x) * 4 + c] = 100
const e2 = { ...edge, data: new Uint8ClampedArray(edge.data) }
await unsharp(e2, 150, 1.5)
assert.ok(e2.data[(8 * 16 + 9) * 4] > 100 && e2.data[(8 * 16 + 6) * 4] === 0, 'unsharp should overshoot at edge')
const dn = await denoise(flat(8, 8, 50), 80)
assert.ok(dn.data.every((v, i) => i % 4 === 3 || v === 50))
const noisy = flat(9, 9, 100); noisy.data[(4 * 9 + 4) * 4] = 255
assert.ok((await denoise(noisy, 100)).data[(4 * 9 + 4) * 4] === 100, 'median removes a single hot pixel')
const ru = await runUpscale(flat(6, 5, 77), { scale: 3, method: 'lanczos', sharpen: 100, radius: 1, denoise: 50 })
assert.strictEqual(ru.width, 18)
assert.ok(overCap(6000, 5000, 2) && !overCap(6000, 5000, 1.5))
assert.strictEqual(await resample(flat(1500, 1000, 1), 3000, 2000, 'lanczos', { cancelled: () => true, yieldFn: async () => {} }), null)

// ---- perspective
const Q = [[12, 20], [310, 5], [330, 240], [3, 255]]
const R = [[0, 0], [200, 0], [200, 100], [0, 100]]
const H = homography(R, Q)
for (let i = 0; i < 4; i++) { const p = applyH(H, ...R[i]); near(p[0], Q[i][0], 1e-6); near(p[1], Q[i][1], 1e-6) }
const Hi = invert3(H)
for (let i = 0; i < 4; i++) { const p = applyH(Hi, ...Q[i]); near(p[0], R[i][0], 1e-6); near(p[1], R[i][1], 1e-6) }
const mid = applyH(Hi, ...applyH(H, 77, 33)); near(mid[0], 77, 1e-6); near(mid[1], 33, 1e-6)
assert.strictEqual(homography([[0, 0], [1, 1], [2, 2], [3, 3]], R), null)
const rect = [[0, 0], [300, 0], [300, 400], [0, 400]]
assert.deepStrictEqual(quadSize(rect), { w: 300, h: 400 })
assert.deepStrictEqual(outputSize(rect, 'auto'), { w: 300, h: 400 })
assert.deepStrictEqual(outputSize([[0, 0], [6000, 0], [6000, 3000], [0, 3000]], 'auto'), { w: 3000, h: 1500 })
const a4 = outputSize(rect, 'a4'); near(a4.w / a4.h, 210 / 297, 0.005); assert.strictEqual(a4.h, 400)
const sq = outputSize(rect, 'square'); assert.deepStrictEqual(sq, { w: 400, h: 400 })
const px = { width: 4, height: 4, data: new Uint8ClampedArray(64) }
for (let i = 0; i < 16; i++) { px.data[i * 4] = i * 10; px.data[i * 4 + 3] = 255 }
const same = await warp(px, [[0, 0], [4, 0], [4, 4], [0, 4]], 4, 4)
assert.deepStrictEqual([...same.data], [...px.data])
const img = flat(120, 90, 20)
const quad = [[30, 15], [100, 25], [92, 75], [22, 68]]
const Hq = homography(quad.map(([x, y]) => [x, y]), R.map(([x, y]) => [x / 2, y]))
for (let y = 0; y < 90; y++) for (let x = 0; x < 120; x++) {
  const [u, v] = applyH(Hq, x + 0.5, y + 0.5)
  if (u >= 0 && u <= 100 && v >= 0 && v <= 100) for (let c = 0; c < 3; c++) img.data[(y * 120 + x) * 4 + c] = 220
}
const found = detectQuad(img)
assert.ok(found, 'quad detected')
found.forEach((p, i) => { assert.ok(Math.abs(p[0] * 120 - quad[i][0]) < 6 && Math.abs(p[1] * 90 - quad[i][1]) < 6, `corner ${i}`) })
assert.strictEqual(detectQuad(flat(50, 50, 128)), null)
const wb = flat(40, 30, 150); enhance(wb, 'whiteboard', 0, false)
assert.ok(wb.data[0] > 200)
const bw = flat(40, 30, 150); enhance(bw, 'bw', 0, false)
assert.ok(bw.data[0] === 255)

// ---- grade
const out = [0, 0, 0]
const idFn = makeGrade(NEUTRAL)
const cube = parseCube(writeCube(idFn, 17))
assert.strictEqual(cube.size, 17)
const n = 16
for (let b = 0; b < 17; b++) for (let g = 0; g < 17; g++) for (let r = 0; r < 17; r++) {
  const i = ((b * 17 + g) * 17 + r) * 3
  near(cube.data[i], r / n, 1e-6); near(cube.data[i + 1], g / n, 1e-6); near(cube.data[i + 2], b / n, 1e-6)
}
for (const [r, g, b] of [[0.13, 0.57, 0.91], [0, 0, 0], [1, 1, 1], [0.5, 0.2, 0.77]]) {
  lookupCube(cube, r, g, b, out); near(out[0], r, 1e-5); near(out[1], g, 1e-5); near(out[2], b, 1e-5)
}
for (const p of PRESETS) {
  const fn = makeGrade(withPreset(p.grade)), c2 = parseCube(writeCube(fn, 9, p.name))
  const t = [0, 0, 0]
  assert.strictEqual(c2.size, 9)
  fn(0.375, 0.5, 0.875, t); lookupCube(c2, 0.375, 0.5, 0.875, out)
  for (let k = 0; k < 3; k++) near(out[k], t[k], 2e-5)
}
let prev = -1
for (let ev = -3; ev <= 3; ev += 0.25) {
  makeGrade({ ...NEUTRAL, exposure: ev })(0.3, 0.3, 0.3, out)
  assert.ok(out[0] >= prev - 1e-12, 'exposure monotonic'); prev = out[0]
}
makeGrade({ ...NEUTRAL, exposure: 1 })(0.2, 0.2, 0.2, out); assert.ok(out[0] > 0.2)
const bwFn = makeGrade(withPreset(PRESETS[4].grade)); bwFn(0.8, 0.3, 0.1, out); near(out[0], out[1], 1e-9)
assert.throws(() => parseCube('LUT_3D_SIZE 2\n0 0 0\n1 1 1'), /rows/)
assert.throws(() => parseCube('0 0 0'), /LUT_3D_SIZE/)
assert.throws(() => parseCube('LUT_1D_SIZE 4'), /1D/)
assert.throws(() => parseCube('LUT_3D_SIZE 2\n' + 'a b c\n'.repeat(8)), /number/)
const ii = flat(3, 3, 128)
assert.ok(await applyToImage(ii, idFn, 0))
assert.ok(ii.data.every((v, i) => i % 4 === 3 || v === 128))
near(vignetteGain(5, 5, 11, 11, 50), 1, 0.05); assert.ok(vignetteGain(0, 0, 11, 11, 50) < 0.8)
console.log('OK')
