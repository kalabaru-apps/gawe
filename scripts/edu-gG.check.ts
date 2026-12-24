/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import * as el from '../src/lib/education/electronics.ts'
import * as pr from '../src/lib/education/projectile.ts'
import * as ef from '../src/lib/education/efield.ts'
import * as wv from '../src/lib/education/waves.ts'
import * as nb from '../src/lib/education/nbody.ts'
import { fitEqual, sig } from '../src/lib/education/plotfit.ts'

const near = (a, b, rel = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${msg} got ${a} want ${b}`)

// ---- electronics ----
let d = el.decodeBands(['yellow', 'violet', 'red', 'gold'])
near(d.ohms, 4700); near(d.tol, 5)
assert.deepEqual(el.encodeOhms(330, 4), ['orange', 'orange', 'brown', 'gold'])
assert.deepEqual(el.encodeOhms(4700, 4).slice(0, 3), ['yellow', 'violet', 'red'])
assert.deepEqual(el.encodeOhms(4.7, 4).slice(0, 3), ['yellow', 'violet', 'gold'])
assert.deepEqual(el.encodeOhms(4700, 5).slice(0, 4), ['yellow', 'violet', 'black', 'brown'])
assert.deepEqual(el.encodeOhms(1e6, 4).slice(0, 3), ['brown', 'black', 'green'])
near(el.decodeBands(['brown', 'black', 'black', 'orange', 'brown']).ohms, 100000)
d = el.decodeBands(['brown', 'black', 'black', 'black', 'brown', 'red'])
near(d.ohms, 100); near(d.ppm, 50)
assert.equal(el.decodeBands(['gold', 'violet', 'red', 'gold']), null)
assert.equal(el.nearestE(4600, 'E24'), 4700)
assert.equal(el.nearestE(4600, 'E12'), 4700)
assert.equal(el.nearestE(9.8e3, 'E24'), 1e4)
assert.equal(el.E_SERIES.E96.length, 96)
el.E_SERIES.E96.forEach((v, i) => assert.ok(Math.abs(v / 10 ** (i / 96) - 1) < 0.01, 'E96 ' + i))
assert.equal(el.E_SERIES.E24.length, 24)
near(el.parallel([100, 100]), 50)
near(el.parallel([100, 200, 300]), 1 / (1 / 100 + 1 / 200 + 1 / 300))
near(el.divider(10, 1000, 1000), 5)
near(el.divider(10, 1000, 1000, 1000), 10 / 3)
let o = el.solveOhm({ V: 12, I: 2 }); near(o.R, 6); near(o.P, 24)
o = el.solveOhm({ R: 100, P: 4 }); near(o.I, 0.2); near(o.V, 20)
o = el.solveOhm({ V: 9, P: 0.81 }); near(o.I, 0.09); near(o.R, 100)
assert.equal(el.solveOhm({ V: 1 }), null)
near(el.ledResistor(5, 2, 0.02).R, 150); assert.equal(el.ledResistor(5, 2, 0.02).nearestE24, 150)
assert.equal(el.ledResistor(1.5, 2, 0.02), null)
near(el.rcCutoff(1000, 159e-9), 1000.9, 2e-4)
near(el.rlcF0(10e-3, 10e-6), 503.29, 1e-4)
near(el.rcCharge(5, 1e-3, 1e-3), 5 * (1 - Math.exp(-1)))
let b = el.bodePoint('rc-low', 1000, 0, 159e-9, el.rcCutoff(1000, 159e-9))
near(b.db, -3.0103, 1e-3); near(b.deg, -45, 1e-6)
b = el.bodePoint('rc-high', 1000, 0, 159e-9, el.rcCutoff(1000, 159e-9)); near(b.deg, 45, 1e-6)
const res = el.rlcResonance('series', 10, 10e-3, 10e-6)
near(res.Q, Math.sqrt(1000) / 10, 1e-9)
b = el.bodePoint('rlc-c', 10, 10e-3, 10e-6, res.f0); near(b.db, 20 * Math.log10(res.Q), 1e-6); near(b.deg, -90, 1e-6)
const zs = el.rlcImpedance('series', 10, 10e-3, 10e-6, res.f0); near(zs.re, 10); assert.ok(Math.abs(zs.im) < 1e-6)
const zp = el.rlcImpedance('parallel', 1000, 10e-3, 10e-6, res.f0); near(zp.re, 1000, 1e-6); near(el.rlcResonance('parallel', 1000, 10e-3, 10e-6).Q, 1000 * Math.sqrt(1e-3), 1e-9)
near(el.xc(1000, 159.155e-9), 1000, 1e-4); near(el.xl(1000, 0.159155), 1000, 1e-4)
assert.equal(el.eng(4700, 'ohm'), '4.7 kohm'); assert.equal(el.eng(159e-9, 'F'), '159 nF')

near(el.parseSI('4.7k'), 4700); near(el.parseSI('159n'), 159e-9); near(el.parseSI('10 uF'), 1e-5); near(el.parseSI('2.2M'), 2.2e6); near(el.parseSI('5m'), 5e-3)
assert.ok(Number.isNaN(el.parseSI('abc'))); assert.equal(el.parseSIList('1k 2k, x').bad, 'x'); assert.equal(el.parseSIList('1k 2k').values.length, 2)

// ---- projectile ----
const id = pr.ideal(20, 45, 0, 9.81)
near(id.range, 40.775, 1e-4); near(id.apex, 10.194, 1e-3); near(id.time, 2.8831, 1e-3)
const sim0 = pr.simulate({ v0: 20, angle: 45, h0: 0, g: 9.81, cd: 0, area: 0, mass: 1, rho: 1.2, wind: 0 })
near(sim0.range, id.range, 1e-3); near(sim0.apex, id.apex, 1e-3); near(sim0.time, id.time, 1e-3); near(sim0.speed, 20, 1e-3)
const id2 = pr.ideal(10, 30, 5, 9.81), sim2 = pr.simulate({ v0: 10, angle: 30, h0: 5, g: 9.81, cd: 0, area: 0, mass: 1, rho: 1.2, wind: 0 })
near(sim2.range, id2.range, 1e-3); near(sim2.speed, id2.speed, 1e-3); near(sim2.angle, id2.angle, 1e-3)
const simD = pr.simulate({ v0: 20, angle: 45, h0: 0, g: 9.81, cd: 0.47, area: 0.01, mass: 0.15, rho: 1.2, wind: 0 })
assert.ok(simD.range < id.range * 0.95 && simD.apex < id.apex && simD.range > 0, 'drag shortens')
const simW = pr.simulate({ v0: 20, angle: 45, h0: 0, g: 9.81, cd: 0.47, area: 0.01, mass: 0.15, rho: 1.2, wind: 5 })
assert.ok(simW.range > simD.range, 'tailwind lengthens')
assert.equal(pr.simulate({ v0: 20, angle: 45, h0: -1, g: 9.81, cd: 0, area: 0, mass: 1, rho: 1, wind: 0 }), null)
let sv = pr.suvat({ u: 0, a: 9.81, t: 2 }).sols[0]; near(sv.s, 19.62); near(sv.v, 19.62)
sv = pr.suvat({ s: 20, u: 5, v: 15 }).sols[0]; near(sv.a, 5); near(sv.t, 2)
let q = pr.suvat({ s: 10, v: 5, a: -2 }); // 0.5*a t^2 - v t + s: -t^2 -5t... solve s = v t - a t^2/2 -> 10 = 5t + t^2 -> t = 1.5616 only positive root
assert.equal(q.sols.length, 1); near(q.sols[0].t, (-5 + Math.sqrt(65)) / 2, 1e-9)
q = pr.suvat({ s: 12, v: 8, a: 2 }) // 12 = 8t - t^2 -> t = 2 or 6, u = 4 or -4
assert.equal(q.sols.length, 2); near(q.sols[0].t, 2); near(q.sols[1].t, 6); near(q.sols[0].u, 4); near(q.sols[1].u, -4)
q = pr.suvat({ s: 10, u: 0, a: 2 }); assert.equal(q.sols.length, 1); near(q.sols[0].v, Math.sqrt(40)); near(q.sols[0].t, Math.sqrt(10))
assert.ok(pr.suvat({ s: 1, u: 2 }).error)
const ff0 = pr.freeFall(100, 9.81, 80, 0); near(ff0.time, Math.sqrt(200 / 9.81))
const ffk = pr.freeFall(100, 9.81, 80, 0.42); near(ffk.terminal, Math.sqrt(80 * 9.81 / 0.42), 1e-9); assert.ok(ffk.time > ff0.time)
const ffs = pr.simulate({ v0: 0, angle: 0, h0: 100, g: 9.81, cd: 1, area: 0.84, mass: 80, rho: 1, wind: 0 }); near(ffs.time, ffk.time, 1e-3)
near(pr.freeFall(100, 9.81, 80, 1e-12).time, ff0.time, 1e-6)
const inc = pr.incline(30, 0.2, 9.81, 5); near(inc.a, 9.81 * (0.5 - 0.2 * Math.cos(Math.PI / 6)), 1e-9); near(inc.time, Math.sqrt(10 / inc.a))
assert.equal(pr.incline(10, 0.5, 9.81, 5).slides, false)
const fe = fitEqual(0, 10, 0, 5, 400, 200, 0); near((fe.x1 - fe.x0) / 400, (fe.y1 - fe.y0) / 200, 1e-12)
assert.equal(sig(1234.56789, 5), '1234.6')

// ---- efield ----
const one = [{ x: 0, y: 0, q: 1e-9 }]
near(ef.fieldAt(one, 1, 0).ex, 8.98755, 1e-5); near(ef.potentialAt(one, 1, 0), 8.98755, 1e-5)
const dip = ef.PRESETS.dipole
for (const y of [0.5, 2, 7]) assert.ok(Math.abs(ef.potentialAt(dip, 0, y)) < 1e-9, 'bisector')
assert.ok(ef.fieldAt(dip, 0, 3).ey === 0 || Math.abs(ef.fieldAt(dip, 0, 3).ey) < 1e-9)
const rEl = ef.cyclotron(-ef.E_CHARGE / ef.M_ELECTRON, 1e6, 90, 1e-3)
near(rEl.radius, 5.6857e-3, 1e-4); near(rEl.period, 2 * Math.PI * ef.M_ELECTRON / (ef.E_CHARGE * 1e-3), 1e-9)
const qm = -ef.E_CHARGE / ef.M_ELECTRON
const T = rEl.period
const tr = ef.trackParticle({ qm, speed: 1e6, angleDeg: 90, B: 1e-3, Ex: 0, Ey: 0, Ez: 0 }, T, 400)
assert.ok(Math.hypot(tr.x[400], tr.y[400], tr.z[400]) < 0.01 * rEl.radius, 'orbit closes')
const ymin = Math.min(...tr.y), ymax = Math.max(...tr.y)
near((ymax - ymin) / 2, rEl.radius, 1e-3, 'circle radius')
const hel = ef.cyclotron(qm, 1e6, 60, 1e-3), th = ef.trackParticle({ qm, speed: 1e6, angleDeg: 60, B: 1e-3, Ex: 0, Ey: 0, Ez: 0 }, hel.period, 400)
near(th.z[400], hel.pitch, 1e-6); near(hel.radius, 1e6 * Math.sin(Math.PI / 3) / (Math.abs(qm) * 1e-3), 1e-9)
// E x B drift: crossed fields, average velocity = E/B
const ex = ef.trackParticle({ qm: ef.E_CHARGE / ef.M_PROTON, speed: 0, angleDeg: 90, B: 1, Ex: 0, Ey: 100, Ez: 0 }, 20 * 2 * Math.PI / (ef.E_CHARGE / ef.M_PROTON), 4000)
near(ex.x[4000] / ex.t[4000], 100, 1e-3, 'ExB drift speed E/B')
// field lines and contours
const ln = ef.traceLine(dip, -1.5 + 0.1, 0.0, 1, { x0: -8, x1: 8, y0: -6, y1: 6 }, 0.05)
const end = ln[ln.length - 1]; assert.ok(Math.hypot(end[0] - 1.5, end[1]) < 0.1, 'line ends on negative charge')
const segs = ef.contour((x, y) => ef.potentialAt(one, x, y), { x0: -4, x1: 4, y0: -4, y1: 4 }, 80, 80, ef.K * 1e-9 / 2)
assert.ok(segs.length > 40)
for (const s of segs) { near(Math.hypot(s[0], s[1]), 2, 0.02, 'contour radius'); near(Math.hypot(s[2], s[3]), 2, 0.02) }

// ---- waves ----
const wa = { A: 1, f: 5, phase: 0, dir: 1 }, wb = { A: 1, f: 5, phase: Math.PI, dir: 1 }
for (const x of [0, 0.3, 1.7]) for (const t of [0, 0.1, 0.77]) near(wv.superpose(wa, wb, 10, x, t), 0, 1e-12)
near(wv.fringeSpacing(600e-9, 0.5e-3, 2), 2.4e-3, 1e-9)
const fm = wv.firstMinimum(600e-9, 0.1e-3, 2); near(fm.theta, Math.asin(600e-9 / 0.1e-3), 1e-12)
near(wv.doubleSlit(0, 600e-9, 0.5e-3, 0.1e-3, 2), 1, 1e-12)
assert.ok(wv.doubleSlit(fm.y, 600e-9, 0.5e-3, 0.1e-3, 2) < 1e-9, 'single-slit zero')
near(wv.doubleSlit(2.4e-3, 600e-9, 0.5e-3, 1e-6, 2), 1, 1e-3, 'bright fringe at spacing')
assert.ok(wv.doubleSlit(1.2e-3, 600e-9, 0.5e-3, 1e-6, 2) < 1e-3, 'dark between')
near(wv.snell(30, 1, 1.5).theta2, 19.4712, 1e-5); near(wv.snell(0, 1, 1.5).theta2, 0, 1e-9)
near(wv.snell(10, 1.5, 1).critical, 41.8103, 1e-5)
assert.equal(wv.snell(45, 1.5, 1).tir, true); assert.equal(wv.snell(40, 1.5, 1).tir, false)
let lens = wv.thinLens(10, 30); near(lens.di, 15); near(lens.m, -0.5); assert.ok(lens.real && !lens.upright)
lens = wv.thinLens(10, 5); near(lens.di, -10); near(lens.m, 2); assert.ok(!lens.real && lens.upright)
assert.equal(wv.thinLens(10, 10), null)
assert.deepEqual(wv.wavelengthRGB(650).map((v) => v > 200), [true, false, false]); assert.equal(wv.wavelengthRGB(900)[0], 0)
const tank = wv.createTank(120, 80); wv.dropRipple(tank, 60, 40, 1, 3)
let peak = 0
for (let i = 0; i < 500; i++) { wv.stepTank(tank, 0.7, 0); for (let k = 0; k < tank.u.length; k += 7) peak = Math.max(peak, Math.abs(tank.u[k])) }
assert.ok(Number.isFinite(peak) && peak < 1.1, 'FD bounded ' + peak)
let tot = 0; for (const v of tank.u) tot += Math.abs(v); assert.ok(Number.isFinite(tot))
const t2 = wv.createTank(100, 60); wv.setBarrier(t2, 'double'); wv.dropRipple(t2, 10, 30, 1, 2)
for (let i = 0; i < 400; i++) wv.stepTank(t2, 5, 0.001) // asked above limit: clamped
assert.ok(t2.u.every((v) => Number.isFinite(v) && Math.abs(v) < 2), 'clamped CFL stays stable')
const open = []; for (let j = 0; j < 60; j++) if (!t2.wall[j * 100 + 30]) open.push(j); assert.ok(open.length >= 8)

// ---- nbody ----
const two = [{ x: -0.5, y: 0, vx: 0, vy: -Math.sqrt(2) / 2, m: 1 }, { x: 0.5, y: 0, vx: 0, vy: Math.sqrt(2) / 2, m: 1 }]
const Tp = 2 * Math.PI * Math.sqrt(1 / 2), n = 1000, dtp = Tp / n
let worst = 0
for (let i = 0; i < 10 * n; i++) { nb.leapfrog(two, dtp, 1, 0); worst = Math.max(worst, Math.abs(Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y) - 1)) }
assert.ok(worst < 1e-3, 'circular orbit radius ' + worst)
const f8 = nb.cloneBodies(nb.PRESETS.figure8.bodies), E0 = nb.energy(f8), L0 = nb.angularMomentum(f8)
let dE = 0
const steps8 = Math.round(nb.FIGURE8_PERIOD / 2e-4)
for (let i = 0; i < steps8; i++) { nb.leapfrog(f8, 2e-4, 1, 0); dE = Math.max(dE, Math.abs(nb.energy(f8, 1, 0) - E0)) }
assert.ok(dE < 1e-3 * Math.abs(E0), 'figure-8 energy ' + dE)
near(nb.energy(nb.PRESETS.figure8.bodies), -1.2871, 5e-3, 'figure-8 energy value')
assert.ok(Math.abs(nb.angularMomentum(f8) - L0) < 1e-9)
const home = nb.PRESETS.figure8.bodies
const dist0 = Math.hypot(f8[0].x - home[0].x, f8[0].y - home[0].y); assert.ok(dist0 < 5e-3, 'figure-8 returns after one period ' + dist0)
const rnd = [0, 1, 2, 3].map((i) => ({ x: Math.cos(i * 1.7) * 2, y: Math.sin(i * 2.3) * 2, vx: 0.1 * i, vy: -0.2 + 0.05 * i, m: 1 + i }))
const p0 = nb.momentum(rnd); for (let i = 0; i < 2000; i++) nb.leapfrog(rnd, 0.001, 1, 0.05)
const p1 = nb.momentum(rnd); assert.ok(Math.abs(p1[0] - p0[0]) < 1e-12 && Math.abs(p1[1] - p0[1]) < 1e-12, 'momentum')
const mg = nb.mergeCollisions([{ x: 0, y: 0, vx: 1, vy: 0, m: 1 }, { x: 0.001, y: 0, vx: -1, vy: 0, m: 3 }, { x: 5, y: 5, vx: 0, vy: 0, m: 1 }])
assert.equal(mg.length, 2); near(mg[0].m, 4); near(mg[0].vx, -0.5)
const dp = { th: [Math.PI / 2, Math.PI / 4], w: [0, 0], m: [1, 1], l: [1, 1], g: 9.81 }
const pe0 = nb.pendEnergy(dp); let pd = 0
for (let i = 0; i < 10000; i++) { nb.pendStep(dp, 1e-3); pd = Math.max(pd, Math.abs(nb.pendEnergy(dp) - pe0)) }
assert.ok(pd / Math.abs(pe0) < 1e-4 || pd < 1e-4, 'double pendulum energy ' + pd)
// textbook double pendulum alpha1 = [-g(2m1+m2)sin t1 - m2 g sin(t1-2t2)] / (l(2m1+m2-m2 cos 2d)); t1=90deg,t2=0: (-29.43-9.81)/4
const a = nb.pendAccel([Math.PI / 2, 0], [0, 0], [1, 1], [1, 1], 9.81)
near(a[0], -9.81, 1e-9, 'a1')
near(a[1], 0, 1e-9, 'a2')
const sp = { th: [0.01], w: [0], m: [1], l: [1], g: 9.81 }
let tt = 0; const crossings = []
for (let i = 0; i < 20000 && crossings.length < 2; i++) { const old = sp.th[0]; nb.pendStep(sp, 1e-3); tt += 1e-3; if (old > 0 && sp.th[0] <= 0) crossings.push(tt - 1e-3 * (sp.th[0] / (sp.th[0] - old))) }
near(crossings[1] - crossings[0], 2 * Math.PI * Math.sqrt(1 / 9.81), 2e-3, 'pendulum period')
// triple pendulum energy
const tp = { th: [1, 0.5, -0.5], w: [0, 0, 0], m: [1, 1, 1], l: [1, 1, 1], g: 9.81 }
const te0 = nb.pendEnergy(tp); for (let i = 0; i < 5000; i++) nb.pendStep(tp, 1e-3)
assert.ok(Math.abs(nb.pendEnergy(tp) - te0) < 1e-3, 'triple energy')
const ps = nb.pendPositions({ th: [0, 0], w: [0, 0], m: [1, 1], l: [1, 2], g: 9 }); near(ps[1][1], -3)

console.log('OK')
