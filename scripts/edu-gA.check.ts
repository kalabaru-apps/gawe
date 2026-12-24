/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import * as G from '../src/lib/education/grapher.ts'
import * as C from '../src/lib/education/calculus.ts'
import * as O from '../src/lib/education/ode.ts'
import * as S from '../src/lib/education/simplex.ts'

const close = (a, b, t, m) => assert(Math.abs(a - b) <= t, `${m || ''} got ${a} want ${b}`)

// ---- grapher
{
  const c = G.compileExpr('x^2-2')
  assert(c.ok)
  const r = G.findRoots(c.f, 0, 3)
  assert.equal(r.length, 1)
  close(r[0], Math.SQRT2, 1e-9, 'sqrt2')
  const i = G.findIntersections(G.compileExpr('x').f, G.compileExpr('x^2').f, -2, 3)
  assert.equal(i.length, 2)
  close(i[0], 0, 1e-9); close(i[1], 1, 1e-9)
  const segs = G.sampleSegments(G.compileExpr('tan(x)').f, -2, 2, 400, 10)
  assert.equal(segs.length, 3, 'tan breaks at both poles')
  const rose = G.compileExpr('cos(2*t)', ['t'])
  const pts = G.samplePolar(rose.f, 0, Math.PI, 4)[0]
  close(pts[0][0], 1, 1e-12); close(pts[0][1], 0, 1e-12)
  close(pts[1][0], 0, 1e-12) // r=0 at pi/4
  close(pts[2][1], -1, 1e-12) // theta=pi/2, r=-1
  for (const bad of ['f(x)=x', 'import("x")', 'evaluate("1")', 'x; y', 'createUnit("a")', 'sin(x)=2', 'x.y', '[1,2]', 'y', '3!', 'sin x ^'])
    assert(!G.compileExpr(bad).ok, 'rejects ' + bad)
  close(G.compileExpr('2x+pi').f(1), 2 + Math.PI, 1e-12)
  close(G.compileExpr('-x^2').f(3), -9, 1e-12)
  close(G.compileExpr('abs(x) + sqrt(4) + e^0').f(-3), 6, 1e-12)
  const ex = G.findExtrema(G.compileExpr('x^2-4x').f, -5, 5)
  assert.equal(ex.length, 1); close(ex[0].x, 2, 1e-5); close(ex[0].y, -4, 1e-8); assert.equal(ex[0].kind, 'min')
  const pole = G.findRoots(G.compileExpr('1/x').f, -1, 1)
  assert.equal(pole.length, 0, '1/x pole is not a root')
}
// ---- calculus
{
  const d = C.derivativeOf('x^3'); assert(d.ok); close(d.f(2), 12, 1e-12, 'd x^3')
  const d2 = C.derivativeOf('x^3', 2); close(d2.f(2), 12, 1e-12, 'd2 x^3 = 6x')
  const ds = C.derivativeOf('sin(x)*e^x'); assert(ds.ok); close(ds.f(0), 1, 1e-12)
  assert(!C.derivativeOf('x +').ok)
  const s1 = C.adaptiveSimpson(G.compileExpr('sin(x)').f, 0, Math.PI); close(s1.value, 2, 1e-8, 'int sin'); assert(s1.ok)
  close(C.adaptiveSimpson(G.compileExpr('x^2').f, 0, 3).value, 9, 1e-9, 'int x^2')
  const q = C.quadTable(G.compileExpr('x^2').f, 0, 3, [4, 8])
  close(q[1].simpson, 9, 1e-12); assert(Math.abs(q[1].trap - 9) < Math.abs(q[0].trap - 9)); assert(q[0].mid < 9 && q[0].trap > 9)
  const cum = C.cumulative(G.compileExpr('x^2').f, 0, 3, 100); close(cum[cum.length - 1][1], 9, 1e-9)
  const f2 = G.compileExpr('x^2-2').f
  const nr = C.newton(f2, C.derivativeOf('x^2-2').f, 1); assert(nr.converged); close(nr.root, 1.41421356, 1e-8)
  const bi = C.bisection(f2, 1, 2); assert(bi.converged); close(bi.root, Math.SQRT2, 1e-11)
  const se = C.secant(f2, 1, 2); assert(se.converged); close(se.root, Math.SQRT2, 1e-10)
  assert(!C.newton(G.compileExpr('x^2+1').f, C.derivativeOf('x^2+1').f, 0).converged, 'derivative zero')
  assert(!C.bisection(f2, 2, 3).converged)
  const t = C.taylor('exp(x)', 0, 4); assert(t.ok); close(t.t.poly(1), 2.7083333333, 1e-9, 'maclaurin e^x'); close(t.t.coeffs[3], 1 / 6, 1e-12)
  const ts = C.taylor('sin(x)', 0, 5); close(ts.t.poly(0.5), 0.5 - 0.5 ** 3 / 6 + 0.5 ** 5 / 120, 1e-12)
  const lim = C.numericLimit(G.compileExpr('sin(x)/x').f, 0); assert(lim.exists); close(lim.value, 1, 1e-6)
  assert(!C.numericLimit(G.compileExpr('abs(x)/x').f, 0).exists, 'jump limit')
  assert(!C.numericLimit(G.compileExpr('1/x^2').f, 0).exists, 'diverging')
  close(C.numericLimit(G.compileExpr('(x^2-1)/(x-1)').f, 1).value, 2, 1e-6)
  const tg = C.tangentAt(G.compileExpr('x^2').f, G.compileExpr('2x').f, 3); close(tg.slope, 6, 1e-12); close(tg.value, 9, 1e-12)
}
// ---- ode
{
  const F = O.scalarRhs('y').v
  const r = O.integrate(F, 0, [1], 1, 0.01, 'rk4'); close(r.ys[r.ys.length - 1][0], Math.E, 1e-6, 'rk4 e')
  const err = (m) => Math.abs(O.integrate(F, 0, [1], 1, 0.05, m).ys.at(-1)[0] - Math.E)
  assert(err('euler') > err('heun') && err('heun') > err('rk4'), 'order of accuracy')
  // backwards: y(-1) = 1/e
  close(O.integrate(F, 0, [1], -1, 0.01, 'rk4').ys.at(-1)[0], 1 / Math.E, 1e-6)
  // harmonic oscillator
  const H = O.systemRhs('y', '-x').v
  const h = O.integrate(H, 0, [1, 0], 20, 0.01, 'rk4')
  assert(O.maxDrift(h.ys, (y) => (y[0] ** 2 + y[1] ** 2) / 2) < 1e-8, 'energy drift')
  close(h.ys.at(-1)[0], Math.cos(20), 1e-7)
  // logistic: y' = y(1-y), y(0)=0.1 -> 1/(1+9e^-t)
  const L = O.scalarRhs('y*(1-y)').v
  const lg = O.integrate(L, 0, [0.1], 20, 0.01, 'rk4'); close(lg.ys.at(-1)[0], 1 / (1 + 9 * Math.exp(-20)), 1e-6); close(lg.ys.at(-1)[0], 1, 1e-6)
  close(L(0, [1])[0], 0, 0); close(L(0, [0])[0], 0, 0)
  // blow-up y' = y^2, y(0)=1 blows at t=1
  const b = O.integrate(O.scalarRhs('y^2').v, 0, [1], 2, 0.001, 'rk4'); assert.equal(b.stopped, 'blowup'); assert(b.stopT < 1.1 && b.stopT > 0.9)
  assert(!O.scalarRhs('y +').ok && !O.systemRhs('x', 'q').ok)
  // contour of circle
  const seg = O.zeroContour((x, y) => x * x + y * y - 1, -2, 2, -2, 2, 40, 40)
  assert(seg.length > 40); for (const s of seg) { close(Math.hypot(s[0], s[1]), 1, 0.01); close(Math.hypot(s[2], s[3]), 1, 0.01) }
  const a = O.mulberry32(7), b2 = O.mulberry32(7); assert.equal(a(), b2())
}
// ---- simplex
{
  const prob = { sense: 'max', c: [3, 2], rows: [{ a: [1, 1], op: '<=', b: 4 }, { a: [1, 3], op: '<=', b: 6 }, { a: [1, 0], op: '<=', b: 3 }] }
  for (const exact of [false, true]) {
    const r = S.solveLP(prob, { exact })
    assert.equal(r.status, 'optimal'); close(r.x[0], 3, 1e-9); close(r.x[1], 1, 1e-9); close(r.objective, 11, 1e-9)
    const yb = r.duals[0] * 4 + r.duals[1] * 6 + r.duals[2] * 3; close(yb, 11, 1e-9, 'strong duality (degenerate vertex: duals not unique)')
    close(r.duals[0] + r.duals[1] + r.duals[2], 3, 1e-9); close(r.duals[0] + 3 * r.duals[1], 2, 1e-9)
    close(r.slack[0], 0, 1e-9); close(r.slack[1], 0, 1e-9); assert(r.snapshots.length >= 2)
    const nd = S.solveLP({ ...prob, rows: [prob.rows[0], { a: [1, 3], op: '<=', b: 9 }, prob.rows[2]] }, { exact })
    close(nd.duals[0], 2, 1e-9, 'dual1'); close(nd.duals[1], 0, 1e-9); close(nd.duals[2], 1, 1e-9, 'dual3'); close(nd.slack[1], 3, 1e-9)
  }
  assert.equal(S.solveLP(prob, { exact: true }).objectiveText, '11')
  // unbounded: max x+y, x - y <= 1
  assert.equal(S.solveLP({ sense: 'max', c: [1, 1], rows: [{ a: [1, -1], op: '<=', b: 1 }] }).status, 'unbounded')
  // infeasible: x+y<=1, x+y>=3
  assert.equal(S.solveLP({ sense: 'max', c: [1, 1], rows: [{ a: [1, 1], op: '<=', b: 1 }, { a: [1, 1], op: '>=', b: 3 }] }).status, 'infeasible')
  // min with >= rows (diet): min 2x+3y s.t. x+y>=4, x+3y>=6 -> x=3,y=1 obj 9; duals 1.5, 0.5
  const dt = S.solveLP({ sense: 'min', c: [2, 3], rows: [{ a: [1, 1], op: '>=', b: 4 }, { a: [1, 3], op: '>=', b: 6 }] })
  assert.equal(dt.status, 'optimal'); close(dt.objective, 9, 1e-9); close(dt.x[0], 3, 1e-9); close(dt.x[1], 1, 1e-9)
  close(dt.duals[0], 1.5, 1e-9, 'min dual1'); close(dt.duals[1], 0.5, 1e-9, 'min dual2')
  // equality + negative rhs: max x+y s.t. x+y=5, -x <= -1 (x>=1), y<=3 -> obj 5
  const eq = S.solveLP({ sense: 'max', c: [1, 1], rows: [{ a: [1, 1], op: '=', b: 5 }, { a: [-1, 0], op: '<=', b: -1 }, { a: [0, 1], op: '<=', b: 3 }] })
  assert.equal(eq.status, 'optimal'); close(eq.objective, 5, 1e-9); assert(eq.x[0] >= 1 - 1e-9 && eq.x[1] <= 3 + 1e-9)
  close(eq.duals[0], 1, 1e-9, 'equality dual')
  // Beale cycling example: min -3/4 x4 + 20 x5 - 1/2 x6 + 6 x7
  const beale = { sense: 'min', c: ['-3/4', 20, '-1/2', 6], rows: [{ a: ['1/4', -8, -1, 9], op: '<=', b: 0 }, { a: ['1/2', -12, '-1/2', 3], op: '<=', b: 0 }, { a: [0, 0, 1, 0], op: '<=', b: 1 }] }
  for (const exact of [false, true]) { const r = S.solveLP(beale, { exact }); assert.equal(r.status, 'optimal'); close(r.objective, -1.25, 1e-9, 'beale') }
  assert.equal(S.solveLP(beale, { exact: true }).objectiveText, '-5/4')
  // fractions exact: max x s.t. 3x <= 1 -> 1/3
  assert.equal(S.solveLP({ sense: 'max', c: [1], rows: [{ a: [3], op: '<=', b: 1 }] }, { exact: true }).xText[0], '1/3')
  assert(S.validate({ sense: 'max', c: [1, ''], rows: [{ a: [1, 1], op: '<=', b: 1 }] }))
  const tp = S.solveLP({ sense: 'max', c: [5, 4, 3], rows: [{ a: [2, 3, 1], op: '<=', b: 5 }, { a: [4, 1, 2], op: '<=', b: 11 }, { a: [3, 4, 2], op: '<=', b: 8 }] })
  close(tp.objective, 13, 1e-9, 'three products'); close(tp.x[0], 2, 1e-9); close(tp.x[1], 0, 1e-9); close(tp.x[2], 1, 1e-9)
  const pm = S.solveLP({ sense: 'max', c: [40, 30], rows: [{ a: [2, 1], op: '<=', b: 100 }, { a: [1, 1], op: '<=', b: 80 }, { a: [1, 0], op: '<=', b: 40 }] }); close(pm.objective, 2600, 1e-9)
  // region
  const reg = S.region2D(prob, { x0: 0, x1: 10, y0: 0, y1: 10 }); close(S.polyArea(reg), 4.5, 1e-9); assert.equal(reg.length, 4); assert(reg.every((v) => !v.onBox))
  const open = S.region2D({ sense: 'max', c: [1, 1], rows: [{ a: [1, -1], op: '<=', b: 1 }] }, { x0: 0, x1: 10, y0: 0, y1: 10 }); assert(open.some((v) => v.onBox))
}
console.log('OK')
