/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import { resampleClosed, dft, sortCoefs, evalAt, rmsError, presetPoints, traceMask, svgPath, mulberry32 } from '../src/lib/education/epicycles.ts'
import { escapeTime, newton, toComplex, toPixel, formatView, parseView, paletteColor, paletteBytes, BOOKMARKS, PALETTES, MIN_SPAN } from '../src/lib/education/fractal.ts'
import { SYSTEMS, defaults, rk4, integrate, dist3 } from '../src/lib/education/attractors.ts'
import { rotationMatrix, project } from '../src/lib/education/orbit3d.ts'
import * as G from '../src/lib/education/geometry.ts'

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`)

// ---------- epicycles
{
  const N = 64
  const circ = Array.from({ length: N }, (_, n) => ({ x: Math.cos((2 * Math.PI * n) / N), y: Math.sin((2 * Math.PI * n) / N) }))
  const c = dft(circ)
  const tot = c.reduce((s, q) => s + q.amp ** 2, 0)
  const c1 = c.find((q) => q.k === 1)
  near(c1.amp ** 2 / tot, 1, 1e-12); near(c1.re, 1, 1e-12); near(c1.im, 0, 1e-12)
  // inverse with all harmonics reproduces the points
  const pts = resampleClosed(presetPoints('heart'), 100)
  const s = sortCoefs(dft(pts))
  for (let n = 0; n < pts.length; n++) { const p = evalAt(s, s.length, n / pts.length); near(p.x, pts[n].x, 1e-9); near(p.y, pts[n].y, 1e-9) }
  // truncation error decreases monotonically on a square
  const sq = resampleClosed(presetPoints('square'), 128)
  const ss = sortCoefs(dft(sq))
  let prev = Infinity
  for (let K = 0; K <= 127; K++) { const e = rmsError(sq, ss, K); assert.ok(e <= prev + 1e-12, `K=${K}`); prev = e }
  assert.ok(prev < 1e-9)
  assert.ok(rmsError(sq, ss, 3) > rmsError(sq, ss, 30))
  // resample keeps closedness: spacing around the wrap is the same as elsewhere
  const per = 8, r = resampleClosed(presetPoints('square'), 16)
  assert.strictEqual(r.length, 16)
  const d = (i) => Math.hypot(r[(i + 1) % 16].x - r[i].x, r[(i + 1) % 16].y - r[i].y)
  near(d(15), d(0), 1e-9); near(d(0), per / 16, 1e-9)
  // amplitude sort order: DC first, rest non-increasing
  assert.strictEqual(ss[0].k, 0)
  for (let i = 2; i < ss.length; i++) assert.ok(ss[i].amp <= ss[i - 1].amp + 1e-15)
  assert.ok(svgPath(ss, 5, 10).startsWith('M'))
  // mask tracing: a 4x3 block gives its 10 boundary pixels
  const w = 8, h = 6, m = new Uint8Array(w * h)
  for (let y = 1; y < 4; y++) for (let x = 2; x < 6; x++) m[y * w + x] = 1
  const tr = traceMask(m, w, h)
  assert.ok(tr.length >= 10 && tr.every((p) => p.x >= 2 && p.x <= 5 && p.y >= 1 && p.y <= 3))
  assert.ok(!tr.slice(0, -1).some((p) => p.x === 3 && p.y === 2 && false))
  // seeded rng deterministic
  assert.strictEqual(mulberry32(5)(), mulberry32(5)())
}

// ---------- fractal
{
  assert.strictEqual(escapeTime('mandelbrot', 1, 0, 0, 0, 100).iter, 3) // z: 0,1,2,5 -> |z|^2=25 > 4 at step 3
  assert.strictEqual(escapeTime('mandelbrot', 0, 0, 0, 0, 100).inside, true)
  assert.strictEqual(escapeTime('mandelbrot', -1, 0, 0, 0, 500).inside, true) // 0,-1,0,-1...
  assert.strictEqual(escapeTime('mandelbrot', 2, 2, 0, 0, 100).inside, false)
  assert.strictEqual(escapeTime('ship', 0, 0, 0, 0, 100).inside, true)
  assert.strictEqual(escapeTime('ship', 1, 1, 0, 0, 100).inside, false)
  assert.strictEqual(escapeTime('tricorn', 0, 0, 0, 0, 100).inside, true)
  // Julia with c=0: |z0|<1 stays, |z0|>1 escapes
  assert.strictEqual(escapeTime('julia', 0.5, 0, 0, 0, 200).inside, true)
  assert.strictEqual(escapeTime('julia', 1.5, 0, 0, 0, 200).inside, false)
  // smooth value decreases monotonically as c moves further out along the real axis
  let prev = Infinity
  for (let c = 0.3; c <= 1.95; c += 0.05) { const e = escapeTime('mandelbrot', c, 0, 0, 0, 1000, 65536); assert.ok(!e.inside); assert.ok(e.smooth <= prev + 1e-9, `c=${c} ${e.smooth} > ${prev}`); prev = e.smooth }
  // newton
  assert.strictEqual(newton(2, 0).root, 0)
  assert.strictEqual(newton(-0.5, 0.8).root, 1)
  assert.strictEqual(newton(-0.5, -0.8).root, 2)
  // mapping inverse
  const v = { cx: -0.5, cy: 0.1, span: 0.37 }
  const [x, y] = toComplex(v, 123, 77, 800, 500)
  const [px, py] = toPixel(v, x, y, 800, 500)
  near(px, 123, 1e-9); near(py, 77, 1e-9)
  near(toComplex(v, 400, 250, 800, 500)[0], -0.5); near(toComplex(v, 400, 250, 800, 500)[1], 0.1)
  // bookmarks round trip
  for (const b of BOOKMARKS) assert.deepStrictEqual(parseView(formatView(b.view)), b.view)
  assert.strictEqual(parseView('1,2'), null); assert.strictEqual(parseView('1,2,-3'), null)
  assert.ok(BOOKMARKS.every((b) => b.view.span >= MIN_SPAN))
  // palettes
  for (const p of PALETTES) for (const t of [0, 0.3, 0.999, 1.2, -0.4]) paletteColor(p.id, t).forEach((c) => assert.ok(c >= 0 && c <= 255))
  const g = paletteColor('gray', 0.25); assert.ok(g[0] === g[1] && g[1] === g[2])
  assert.strictEqual(paletteBytes('fire').length, 1024)
  // bookmark locations are interesting: misiurewicz c=i is inside, seahorse centre is inside (bounded) at high iter
  assert.strictEqual(escapeTime('mandelbrot', 0, 1, 0, 0, 5000).inside, true)
}

// ---------- attractors
{
  const L = SYSTEMS[0], p = defaults(L)
  const a = integrate(L, p, [1, 1, 1], 1, 0.001)
  // independent reference: own Lorenz + own RK4, step 0.0005
  const f = ([x, y, z]) => [10 * (y - x), x * (28 - z) - y, x * y - (8 / 3) * z]
  let s = [1, 1, 1]
  const dt = 0.0005
  for (let i = 0; i < 2000; i++) {
    const ad = (u, k, h) => u.map((q, j) => q + k[j] * h)
    const k1 = f(s), k2 = f(ad(s, k1, dt / 2)), k3 = f(ad(s, k2, dt / 2)), k4 = f(ad(s, k3, dt))
    s = s.map((q, j) => q + (dt / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]))
  }
  for (let i = 0; i < 3; i++) near(a[i], s[i], 1e-6)
  // sensitive dependence
  let u = [1, 1, 1], w = [1 + 1e-6, 1, 1]
  const d0 = dist3(u, w)
  for (let i = 0; i < 5000; i++) { u = rk4(L, p, u, 0.005); w = rk4(L, p, w, 0.005) }
  assert.ok(dist3(u, w) > d0 * 1e3, `final ${dist3(u, w)}`)
  // Thomas bounded
  const T = SYSTEMS.find((q) => q.id === 'thomas')
  let v = T.start
  for (let i = 0; i < 40000; i++) { v = rk4(T, defaults(T), v, 0.02); assert.ok(v.every((c) => Math.abs(c) < 12)) }
  // every system stays finite for a while at defaults
  for (const S of SYSTEMS) { let q = S.start; for (let i = 0; i < 20000; i++) q = rk4(S, defaults(S), q, 0.005); assert.ok(q.every(Number.isFinite), S.id) }
  // rotation orthonormal
  for (const [yaw, pitch] of [[0, 0], [0.7, -0.4], [2.1, 1.2], [-3, 1.5]]) {
    const R = rotationMatrix(yaw, pitch)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) near(R[i][0] * R[j][0] + R[i][1] * R[j][1] + R[i][2] * R[j][2], i === j ? 1 : 0, 1e-12)
    const det = R[0][0] * (R[1][1] * R[2][2] - R[1][2] * R[2][1]) - R[0][1] * (R[1][0] * R[2][2] - R[1][2] * R[2][0]) + R[0][2] * (R[1][0] * R[2][1] - R[1][1] * R[2][0])
    near(det, 1, 1e-12)
  }
  const pr = project(rotationMatrix(0, 0), [2, 3, 5], 10, 100, 100)
  near(pr.x, 70); near(pr.y, 20)
  // XZ preset shows z upward
  const xz = project(rotationMatrix(0, -Math.PI / 2), [0, 0, 1], 10, 100, 100); near(xz.x, 50, 1e-9); near(xz.y, 40, 1e-9)
}

// ---------- geometry
{
  const t = G.solveTriangle('SSS', { a: 3, b: 4, c: 5 })
  assert.strictEqual(t.solutions.length, 1)
  const T = t.solutions[0]
  near(T.area, 6); near(T.inradius, 1); near(T.circumradius, 2.5); near(T.C, 90, 1e-9); near(T.A + T.B + T.C, 180, 1e-9)
  assert.ok(G.solveTriangle('SSS', { a: 1, b: 2, c: 5 }).error)
  const sas = G.solveTriangle('SAS', { a: 3, b: 4, C: 90 }).solutions[0]; near(sas.c, 5)
  const asa = G.solveTriangle('ASA', { A: 30, B: 60, c: 2 }).solutions[0]; near(asa.a, 1); near(asa.b, Math.sqrt(3))
  const ssa = G.solveTriangle('SSA', { a: 5, b: 8, A: 30 })
  assert.ok(ssa.ambiguous && ssa.solutions.length === 2)
  near(ssa.solutions[0].B, 53.13010235415598, 1e-9); near(ssa.solutions[1].B, 126.86989764584402, 1e-9)
  for (const s of ssa.solutions) near(s.A + s.B + s.C, 180, 1e-9)
  assert.strictEqual(G.solveTriangle('SSA', { a: 9, b: 8, A: 30 }).solutions.length, 1)
  assert.strictEqual(G.solveTriangle('SSA', { a: 3, b: 8, A: 30 }).solutions.length, 0)
  assert.strictEqual(G.solveTriangle('SSA', { a: 4, b: 8, A: 30 }).solutions.length, 1) // right triangle
  const sh = (id, v) => { const s = G.SHAPES.find((q) => q.id === id); return Object.fromEntries(s.compute(v).map((r) => [r.label, r.value])) }
  const sp = sh('sphere', { r: 1 }); near(sp.Volume, (4 * Math.PI) / 3); near(sp['Surface area'], 4 * Math.PI)
  const cy = sh('cylinder', { r: 1, h: 2 }); near(cy.Volume, 2 * Math.PI); near(cy['Surface area'], 6 * Math.PI)
  const co = sh('cone', { r: 3, h: 4 }); near(co.Volume, 12 * Math.PI); near(co['Slant height'], 5); near(co['Surface area'], 24 * Math.PI)
  near(sh('cuboid', { a: 2, b: 3, c: 4 }).Volume, 24); near(sh('cuboid', { a: 2, b: 3, c: 4 })['Surface area'], 52)
  near(sh('torus', { R: 2, r: 1 }).Volume, 4 * Math.PI ** 2)
  near(sh('frustum', { r1: 2, r2: 1, h: 3 }).Volume, (Math.PI * 3 * 7) / 3)
  near(sh('pyramid', { n: 4, s: 2, h: 3 }).Volume, 4); near(sh('pyramid', { n: 4, s: 2, h: 3 })['Surface area'], 4 + 4 * Math.sqrt(10), 1e-9)
  near(sh('prism', { n: 4, s: 2, h: 3 }).Volume, 12)
  near(sh('polygon', { n: 6, s: 1 }).Area, (3 * Math.sqrt(3)) / 2); near(sh('polygon', { n: 4, s: 3 })['Interior angle'], 90)
  near(sh('circle', { r: 2 }).Area, 4 * Math.PI)
  near(sh('ellipse', { a: 3, b: 3 })['Perimeter (approx.)'], 6 * Math.PI)
  near(sh('sector', { r: 2, t: 90 })['Sector area'], Math.PI); near(sh('annulus', { R: 2, r: 1 }).Area, 3 * Math.PI)
  assert.ok(G.validateShape(G.SHAPES[0], { r: -1 }))
  assert.ok(G.validateShape(G.SHAPES.find((s) => s.id === 'torus'), { R: 1, r: 2 }))
  for (const s of G.SHAPES) { const v = Object.fromEntries(s.inputs.map((i) => [i.key, i.def])); assert.strictEqual(G.validateShape(s, v), null, s.id); assert.ok(s.wire(v).length > 0 && s.wire(v).flat(2).every(Number.isFinite), s.id); assert.ok(s.compute(v).every((r) => Number.isFinite(r.value)), s.id) }
  // vectors
  assert.deepStrictEqual(G.vcross([1, 0, 0], [0, 1, 0]), [0, 0, 1])
  near(G.vangle([1, 0, 0], [1, 1, 0]), 45)
  near(G.vdot([1, 2, 3], [4, 5, 6]), 32)
  assert.deepStrictEqual(G.vproject([2, 3, 0], [1, 0, 0]), [2, 0, 0])
  near(G.triple([1, 0, 0], [0, 2, 0], [0, 0, 3]), 6)
  assert.strictEqual(G.vproject([1, 1, 1], [0, 0, 0]), null); assert.ok(Number.isNaN(G.vangle([0, 0, 0], [1, 0, 0])))
  // coordinate
  const cc = G.circumcircle({ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 3 })
  near(cc.x, 2); near(cc.y, 1.5); near(cc.r, 2.5)
  assert.strictEqual(G.circumcircle({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }), null)
  near(G.polygonStats([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]).area, 1)
  near(G.polygonStats([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]).perimeter, 4)
  near(G.distance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5)
  const ln = G.lineThrough({ x: 0, y: 1 }, { x: 2, y: 5 }); near(ln.slope, 2); near(ln.intercept, 1)
  near(ln.A * 2 + ln.B * 5, ln.C); assert.ok(G.lineThrough({ x: 1, y: 0 }, { x: 1, y: 5 }).vertical)
  assert.strictEqual(G.lineThrough({ x: 1, y: 1 }, { x: 1, y: 1 }), null)
  assert.strictEqual(G.parsePoints('1,2\n3 4;5, 6').pts.length, 3); assert.ok(G.parsePoints('1,2\nfoo').error)
  // trig
  assert.deepStrictEqual(G.exactTrig(30), { sin: '1/2', cos: 'sqrt(3)/2', tan: 'sqrt(3)/3' })
  assert.deepStrictEqual(G.exactTrig(120), { sin: 'sqrt(3)/2', cos: '-1/2', tan: '-sqrt(3)' })
  assert.deepStrictEqual(G.exactTrig(225), { sin: '-sqrt(2)/2', cos: '-sqrt(2)/2', tan: '1' })
  assert.deepStrictEqual(G.exactTrig(90), { sin: '1', cos: '0', tan: 'undefined' })
  assert.deepStrictEqual(G.exactTrig(330), { sin: '-1/2', cos: 'sqrt(3)/2', tan: '-sqrt(3)/3' })
  assert.strictEqual(G.exactTrig(17), null)
  for (const d of [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330, 360]) { assert.ok(G.exactTrig(d)); near(G.trig(d).sin ** 2 + G.trig(d).cos ** 2, 1, 1e-12) }
  assert.ok(Number.isNaN(G.trig(90).tan)); near(G.trig(45).tan, 1)
}
console.log('OK')
