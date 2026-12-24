/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { mulberry32, makeNoise, curlAt, makeField, traceLine, toSvg as flowSvg, PIECES, pieceRanges } from '../src/lib/visual/flowfield.ts'
import { nailPositions, linePixels, Solver, toDarkness } from '../src/lib/visual/stringart.ts'
import { circlePoly, polyArea, addDrop, addComb, refine, applyAdaptive, dropXform } from '../src/lib/visual/marbling.ts'
import { PALETTE, nearestIndex, lzwEncode, lzwDecode, encodeGif, quantize } from '../src/lib/visual/gif.ts'

// --- flow field
{
  const a = mulberry32(5), b = mulberry32(5)
  for (let i = 0; i < 20; i++) assert.equal(a(), b())
  const n1 = makeNoise(7), n2 = makeNoise(7), n3 = makeNoise(8)
  let min = 9, max = -9, diff = 0
  for (let i = 0; i < 4000; i++) {
    const x = (i * 0.37) % 53, y = (i * 0.91) % 47
    const v = n1(x, y)
    assert.equal(v, n2(x, y))
    if (v !== n3(x, y)) diff++
    min = Math.min(min, v); max = Math.max(max, v)
  }
  assert.ok(min >= -1 && max <= 1 && max - min > 0.8 && diff > 3000, 'noise range')
  const n = makeNoise(3)
  const h = 1e-3
  let worst = 0, mag = 0
  for (let i = 0; i < 200; i++) {
    const x = 0.13 + i * 0.173, y = 0.07 + i * 0.311
    const c = curlAt(n, x, y)
    assert.ok(Number.isFinite(c[0]) && Number.isFinite(c[1]))
    const div = (curlAt(n, x + h, y)[0] - curlAt(n, x - h, y)[0]) / (2 * h) + (curlAt(n, x, y + h)[1] - curlAt(n, x, y - h)[1]) / (2 * h)
    worst = Math.max(worst, Math.abs(div))
    mag += Math.hypot(c[0], c[1]) / 200
  }
  assert.ok(worst < 0.01 * mag, `divergence ${worst} vs ${mag}`)
  const P = { seed: 11, count: 50, length: 300, step: 3, scale: 4, curl: 0.9, width: 1, opacity: 1, palette: 0, W: 400, H: 300 }
  const field = makeField(P, [{ x: 200, y: 150, dx: 1, dy: 0, r: 60 }])
  for (let i = 0; i < 50; i++) {
    const { pts } = traceLine(i, P, field)
    assert.ok(pts.length >= 2)
    for (let k = 0; k < pts.length; k += 2) assert.ok(pts[k] >= 0 && pts[k] <= 400 && pts[k + 1] >= 0 && pts[k + 1] <= 300)
  }
  assert.deepEqual(traceLine(3, P, field), traceLine(3, P, field))
  assert.equal(pieceRanges(41).length, PIECES)
  assert.ok(flowSvg(P, []).svg.startsWith('<svg'))
}

// --- string art
{
  const pos = nailPositions(36, 'circle', 100)
  for (const p of pos) assert.ok(Math.abs(Math.hypot(p.x - 50, p.y - 50) - 49) < 1e-9)
  const sq = nailPositions(40, 'square', 100)
  assert.equal(sq.length, 40)
  assert.deepEqual(linePixels(2, 3, 9, 7, 20, 20).slice(0, 1), [3 * 20 + 2])
  const px = linePixels(2, 3, 9, 7, 20, 20)
  assert.equal(px[px.length - 1], 7 * 20 + 9)
  assert.equal(px.length, 8)
  assert.equal(linePixels(5, 5, 5, 5, 20, 20).length, 1)
  const size = 100
  const rgba = new Uint8ClampedArray(size * size * 4).fill(255)
  const a = pos[0], b = pos[18]
  for (const i of linePixels(a.x, a.y, b.x, b.y, size, size)) rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = 0
  const target = toDarkness(rgba, size, { invert: false, contrast: 1, shape: 'circle' })
  const s = new Solver(target, size, 36, 'circle', 0.5)
  assert.ok(s.step())
  assert.equal(s.sequence[1], 18, 'greedy picks the dark diagonal')
}

// --- marbling
{
  const base = [circlePoly(100, 100, 40, '#f00', 256)]
  const A0 = polyArea(base[0].pts)
  const d = addDrop(base, 165, 100, 20, '#00f')
  assert.ok(Math.abs(polyArea(d.polys[0].pts) - A0) / A0 < 0.01, 'drop area')
  const di = addDrop(base, 100, 100, 20, '#00f')
  const want = A0 + polyArea(di.polys[1].pts)
  assert.ok(Math.abs(polyArea(di.polys[0].pts) - want) / want < 0.01, 'drop inside keeps outline + hole area')
  const c = addComb(base, 40, 90, 180, 100, 3, 12)
  assert.ok(Math.abs(polyArea(c.polys[0].pts) - A0) / A0 < 0.01, 'tine area')
  const sparse = [0, 0, 100, 0, 100, 100, 0, 100]
  assert.ok(refine(sparse, 10).length > sparse.length * 5)
  const r = applyAdaptive(circlePoly(100, 100, 30, '#000', 12).pts, dropXform(110, 100, 25), 0.2, 1000)
  assert.ok(r.added > 0, 'adaptive refinement adds points')
}

// --- gif
{
  const rnd = mulberry32(42)
  for (const n of [1, 10, 5000, 60000]) {
    const idx = new Uint8Array(n)
    for (let i = 0; i < n; i++) idx[i] = i % 7 === 0 ? 0 : Math.floor(rnd() * (n > 100 ? 256 : 4))
    assert.deepEqual(lzwDecode(lzwEncode(idx), n), idx, `lzw ${n}`)
  }
  const flat = new Uint8Array(30000).fill(9)
  assert.deepEqual(lzwDecode(lzwEncode(flat), flat.length), flat)
  for (let i = 0; i < 256; i++) assert.equal(nearestIndex(PALETTE[i * 3], PALETTE[i * 3 + 1], PALETTE[i * 3 + 2]), i, `palette ${i}`)
  assert.equal(new Set(Array.from({ length: 256 }, (_, i) => `${PALETTE[i * 3]},${PALETTE[i * 3 + 1]},${PALETTE[i * 3 + 2]}`)).size, 256)
  const W = 8, H = 6, frames = []
  for (let f = 0; f < 3; f++) {
    const rgba = new Uint8ClampedArray(W * H * 4)
    for (let i = 0; i < W * H; i++) { const k = (i * 5 + f * 13) % 256; rgba.set([PALETTE[k * 3], PALETTE[k * 3 + 1], PALETTE[k * 3 + 2], 255], i * 4) }
    frames.push({ indices: quantize(rgba, W * H), delayCs: 5 + f * 5 })
  }
  const g = encodeGif(W, H, frames, 0)
  assert.equal(Buffer.from(g.slice(0, 6)).toString('latin1'), 'GIF89a')
  assert.equal(g[g.length - 1], 0x3b)
  let p = 13 + 768, count = 0
  const delays = [], got = []
  while (g[p] !== 0x3b) {
    if (g[p] === 0x21) {
      if (g[p + 1] === 0xf9) delays.push(g[p + 4] | (g[p + 5] << 8))
      p += 2
      while (g[p] !== 0) p += g[p] + 1
      p++
    } else if (g[p] === 0x2c) {
      count++
      p += 10
      const min = g[p++]
      const data = []
      while (g[p] !== 0) { for (let k = 1; k <= g[p]; k++) data.push(g[p + k]); p += g[p] + 1 }
      p++
      got.push(lzwDecode(Uint8Array.from(data), W * H, min))
    } else throw new Error('bad block ' + g[p])
  }
  assert.equal(count, 3)
  assert.deepEqual(delays, [5, 10, 15])
  frames.forEach((f, i) => assert.deepEqual(got[i], f.indices))
}
console.log('OK')
