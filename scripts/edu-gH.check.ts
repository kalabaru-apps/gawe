/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import * as B from '../src/lib/education/beam.ts'
import * as O from '../src/lib/education/orbital.ts'
import * as S from '../src/lib/education/sky.ts'
import * as E from '../src/lib/education/epidemic.ts'
import * as C from '../src/lib/education/ecology.ts'

const near = (a, b, tol, msg) => assert(Math.abs(a - b) <= tol, `${msg}: got ${a}, want ${b} +-${tol}`)
const rel = (a, b, tol, msg) => near(a, b, Math.abs(b) * tol, msg)

// ---- beam
const EI = 2e4 // kN m^2
const L = 10
let r = B.analyzeBeam({ L, EI, supports: B.supportsFor('simple', L), loads: [{ id: 1, kind: 'udl', a: 0, b: L, w1: 10, w2: 10, p: 0 }] })
assert(r.ok)
rel(r.reactions[0].force, 50, 1e-6, 'SS R1'); rel(r.reactions[1].force, 50, 1e-6, 'SS R2')
rel(r.maxM.v, 125, 1e-6, 'SS Mmax'); near(r.maxM.x, 5, 0.02, 'SS Mmax x')
rel(Math.abs(r.maxY.v), (5 * 10 * L ** 4) / (384 * EI), 1e-4, 'SS deflection')
near(r.sumForce, 0, 1e-5, 'SS sum F')
const P = 20
r = B.analyzeBeam({ L, EI, supports: B.supportsFor('cantilever', L), loads: [{ id: 1, kind: 'point', a: L, b: 0, w1: 0, w2: 0, p: P }] })
rel(r.minM.v, -P * L, 1e-6, 'cantilever Mmax'); rel(Math.abs(r.maxY.v), (P * L ** 3) / (3 * EI), 1e-4, 'cantilever delta')
assert(r.maxY.v < 0, 'deflects downward')
rel(r.reactions[0].force, P, 1e-6, 'cantilever R'); rel(r.reactions[0].moment, P * L, 1e-6, 'cantilever fixed moment (ccw)')
near(r.sumForce, 0, 1e-5, 'cantilever sum F')
r = B.analyzeBeam({ L, EI, supports: B.supportsFor('fixedfixed', L), loads: [{ id: 1, kind: 'udl', a: 0, b: L, w1: 10, w2: 10, p: 0 }] })
rel(r.minM.v, -(10 * L * L) / 12, 1e-6, 'FF end moment'); rel(r.maxM.v, (10 * L * L) / 24, 1e-5, 'FF midspan moment')
rel(Math.abs(r.maxY.v), (10 * L ** 4) / (384 * EI), 1e-4, 'FF deflection')
r = B.analyzeBeam({ L, EI, supports: B.supportsFor('propped', L), loads: [{ id: 1, kind: 'udl', a: 0, b: L, w1: 10, w2: 10, p: 0 }] })
rel(r.reactions[1].force, (3 * 10 * L) / 8, 1e-6, 'propped prop'); rel(r.reactions[0].force, (5 * 10 * L) / 8, 1e-6, 'propped fixed')
near(r.sumForce, 0, 1e-5, 'propped sum F')
rel(r.minM.v, -(10 * L * L) / 8, 1e-6, 'propped fixed moment')
// triangular load on simply supported: 0 -> w, reactions wL/6 and wL/3, equilibrium
r = B.analyzeBeam({ L: 6, EI, supports: B.supportsFor('simple', 6), loads: [{ id: 1, kind: 'lin', a: 0, b: 6, w1: 0, w2: 12, p: 0 }] })
rel(r.reactions[0].force, 12, 1e-6, 'tri R1'); rel(r.reactions[1].force, 24, 1e-6, 'tri R2')
rel(r.maxM.v, (12 * 36) / (9 * Math.sqrt(3)), 1e-4, 'tri Mmax')
// point load + applied moment on SS
r = B.analyzeBeam({ L: 4, EI, supports: B.supportsFor('simple', 4), loads: [{ id: 1, kind: 'point', a: 1, b: 0, w1: 0, w2: 0, p: 8 }, { id: 2, kind: 'moment', a: 2, b: 0, w1: 0, w2: 0, p: 4 }] })
near(r.sumForce, 0, 1e-5, 'combo sum F')
rel(r.reactions[1].force, (8 * 1 + 4) / 4, 1e-6, 'combo R2') // clockwise moment M adds M/L at right support
assert(!B.analyzeBeam({ L, EI, supports: [{ x: 0, type: 'pin' }], loads: [] }).ok, 'mechanism rejected')
assert(!B.analyzeBeam({ L: 0, EI, supports: B.supportsFor('simple', 1), loads: [] }).ok)

// ---- orbital
const earth = O.BODIES[0]
const leo = earth.radius + 400
const info = O.orbitInfo(earth.mu, leo, 0)
near(info.T / 60, 92.4, 0.2, 'LEO period'); near(info.vp, 7.67, 0.01, 'LEO speed')
near(O.geoRadius(earth), 42164, 3, 'GEO radius')
const h = O.hohmann(earth.mu, 6678, 42164)
near(h.total, 3.85, 0.06, 'Hohmann LEO-GEO'); near(h.dv1, 2.426, 0.01, 'dv1'); near(h.dv2, 1.467, 0.01, 'dv2')
near(O.escapeSpeed(earth.mu, earth.radius), 11.186, 0.01, 'Earth escape')
for (const e of [0, 0.1, 0.6, 0.95]) for (const M of [0.1, 1, 2.5, 4, 6]) {
  const Ek = O.keplerE(M, e); near(Ek - e * Math.sin(Ek), M, 1e-12, `Kepler e=${e} M=${M}`)
}
{ const a = 10000, e = 0.3; near(O.visViva(earth.mu, a * (1 - e), a), Math.sqrt((earth.mu * (1 + e)) / (a * (1 - e))), 1e-12, 'vis-viva perigee') }
near(O.period(earth.mu, O.semiMajorFromPeriod(earth.mu, 5400)), 5400, 1e-6, 'Kepler 3 round trip')
near(O.muFromAT(leo, info.T), earth.mu, 1e-6, 'mu from a,T')
{ const h1 = O.hohmann(1, 1, 20), be = O.biElliptic(1, 1, 20, 100); assert(be.total < h1.total, 'bi-elliptic wins at ratio 20')
  const h2 = O.hohmann(1, 1, 5), be2 = O.biElliptic(1, 1, 5, 20); assert(be2.total > h2.total, 'Hohmann wins at ratio 5')
  near(O.biElliptic(1, 1, 5, 5).total, h2.total, 1e-9, 'bi-elliptic rb=r2 equals Hohmann') }
near(O.planeChange(7.67, (28.5 * Math.PI) / 180), 3.775, 0.01, 'plane change')
near(O.combinedBurn(5, 5, 0.3), O.planeChange(5, 0.3), 1e-12, 'combined equal speeds')
near(O.positionAtM(100, 0.5, 0).x, 50, 1e-9, 'perigee position')

// ---- sky
near(S.julianDay(2000, 1, 1, 12), 2451545.0, 1e-9, 'J2000')
near(S.gmstHours(2451545), 18.697, 0.001, 'GMST J2000')
{ const d = S.dateFromJD(2451545); assert(d.y === 2000 && d.mo === 1 && d.d === 1 && d.h === 12) }
{ const ev = S.solarEvents(2024, 3, 20, 0, 0)
  near(ev.rise, 6 * 60 + 7, 3, 'equinox sunrise'); near(ev.set - ev.rise, 12 * 60 + 7, 3, 'equinox day length')
  near(ev.noon, 12 * 60 + 7.3, 3, 'solar noon (EoT -7.3 min, noon at 12:07)') }
{ const a = S.sunAltAz(S.julianDay(2024, 3, 20, 12 + 7.3 / 60), 0, 0); assert(a.alt > 89, 'sun near zenith at equator noon') }
for (const [m, d] of [[6, 21], [12, 21], [3, 20]]) for (const lat of [80, -80, 69.65, 0, 45]) {
  const ev = S.solarEvents(2024, m, d, lat, 10)
  assert(Number.isFinite(ev.noon) && Number.isFinite(ev.decl), 'finite')
  if (ev.polar) assert(ev.rise === null && ev.set === null); else assert(Number.isFinite(ev.rise) && Number.isFinite(ev.set))
}
assert(S.solarEvents(2024, 6, 21, 80, 0).polar === 'day'); assert(S.solarEvents(2024, 12, 21, 80, 0).polar === 'night')
{ const nm = S.julianDay(2000, 1, 6, 18, 14), fm = S.julianDay(2000, 1, 21, 4, 40)
  assert(S.moonPhase(nm).illum < 0.01, 'new moon illum ' + S.moonPhase(nm).illum)
  assert(S.moonPhase(fm).illum > 0.99, 'full moon illum ' + S.moonPhase(fm).illum)
  near(S.nextPhase(S.julianDay(2000, 1, 3), 0), nm, 2 / 24, 'next new moon')
  near(S.nextPhase(S.julianDay(2000, 1, 12), 180), fm, 2 / 24, 'next full moon')
  assert(S.moonPhase(S.julianDay(2000, 1, 14)).waxing) }
{ const jd0 = S.julianDay(2000, 1, 6) - 7 / 24 // Jakarta local day
  const ev = S.moonEvents(jd0, -6.2, 106.8); assert(ev.rise !== null || ev.set !== null, 'moon events found') }
assert(S.fmtClock(-30) === '23:30' && S.fmtClock(null) === 'none')

// ---- epidemic
const base = { model: 'SIR', R0: 2, infectiousDays: 10, incubationDays: 3, fatality: 0, immunityDays: 0, vaccRate: 0, coverage: 0, efficacy: 1, N: 1e6, I0: 1, interventions: [], days: 600 }
{ const s = E.simulate(base); const sm = E.summary(s, base)
  near(E.finalSize(2), 0.7968, 1e-3, 'finalSize R0=2'); near(sm.finalAttack, E.finalSize(2), 2e-3, 'SIR final attack')
  rel(sm.peakI, E.peakSIR(2, 1e6), 0.01, 'SIR peak'); near(sm.herd, 0.5, 1e-12, 'herd R0=2')
  for (let i = 0; i < s.t.length; i += 500) near(s.S[i] + s.E[i] + s.I[i] + s.R[i] + s.D[i], 1e6, 1e-3, 'pop conserved') }
near(1 - 1 / 4, 0.75, 1e-12, 'herd R0=4'); near(E.summary(E.simulate({ ...base, R0: 4, days: 5 }), { ...base, R0: 4 }).herd, 0.75, 1e-12, 'herd summary')
for (const model of ['SEIR', 'SEIRD', 'SIRS']) {
  const p = { ...base, model, fatality: 0.02, immunityDays: 120, vaccRate: 0.002, coverage: 0.1, days: 300 }
  const s = E.simulate(p)
  for (let i = 0; i < s.t.length; i += 37) near(s.S[i] + s.E[i] + s.I[i] + s.R[i] + s.D[i], p.N, 1e-6 * p.N, model + ' conserved')
  assert(s.S.every((v) => v > -1e-6) && s.I.every((v) => v > -1e-6), model + ' non-negative')
}
{ const none = E.summary(E.simulate({ ...base, days: 300 }), base), lock = E.summary(E.simulate({ ...base, days: 300, interventions: [{ start: 20, end: 100, strength: 0.6 }] }), base)
  assert(lock.peakI < none.peakI, 'lockdown lowers peak')
  const vac = E.summary(E.simulate({ ...base, days: 300, coverage: 0.6 }), base); assert(vac.finalAttack < 0.01, 'coverage above herd threshold stops outbreak') }
{ const g1 = E.newGrid(40, 40, 7, 4), g2 = E.newGrid(40, 40, 7, 4)
  for (let i = 0; i < 40; i++) { E.stepGrid(g1); E.stepGrid(g2) }
  assert.deepStrictEqual(Array.from(g1.cell), Array.from(g2.cell)); assert.deepStrictEqual(E.countGrid(g1), E.countGrid(g2))
  const g3 = E.newGrid(40, 40, 8, 4); for (let i = 0; i < 40; i++) E.stepGrid(g3)
  assert(Array.from(g3.cell).join() !== Array.from(g1.cell).join(), 'seed matters') }

// ---- ecology
{ for (const t of [0, 1, 5, 20]) {
    const f = (_t, v) => [0.5 * v[0] * (1 - v[0] / 100)]
    let v = [3]; const h = 0.001
    for (let i = 0; i < t / h; i++) v = C.rk4(f, v, i * h, h)
    near(v[0], C.logisticAt(3, 0.5, 100, t), 1e-6, 'logistic vs RK4 t=' + t) }
  near(C.doublingTime(0.1), Math.LN2 / 0.1, 1e-12, 'doubling'); near(C.expAt(2, Math.LN2, 1), 4, 1e-12, 'exp')
  near(C.logisticAt(10, 0.4, 100, C.timeToLogistic(10, 0.4, 100, 50)), 50, 1e-9, 'time to target')
  assert(Number.isNaN(C.timeToLogistic(10, 0.4, 100, 120))) }
{ const p = { alpha: 1.0, beta: 0.1, delta: 0.075, gamma: 1.5 }
  const eq = C.lvEquilibrium(p); near(eq.x, 20, 1e-12, 'LV x*'); near(eq.y, 10, 1e-12, 'LV y*')
  const s = C.lvSimulate(p, 10, 5, 10 * C.lvPeriod(p) * 1.5, 0.001, 50)
  const v0 = C.lvInvariant(p, 10, 5)
  let worst = 0; for (let i = 0; i < s.t.length; i++) worst = Math.max(worst, Math.abs(C.lvInvariant(p, s.x[i], s.y[i]) - v0))
  assert(worst < 1e-4, 'LV invariant drift ' + worst)
  const e2 = C.lvSimulate(p, eq.x, eq.y, 5, 0.01); near(e2.x[e2.x.length - 1], eq.x, 1e-9, 'equilibrium stays') }
assert.strictEqual(C.classifyCompetition({ r1: 1, r2: 1, K1: 100, K2: 100, a12: 0.5, a21: 0.5 }), 'coexist')
assert.strictEqual(C.classifyCompetition({ r1: 1, r2: 1, K1: 100, K2: 50, a12: 0.5, a21: 1.5 }), 'species1')
assert.strictEqual(C.classifyCompetition({ r1: 1, r2: 1, K1: 100, K2: 100, a12: 1.5, a21: 1.5 }), 'bistable')
{ const p = { r1: 1, r2: 0.8, K1: 100, K2: 80, a12: 0.5, a21: 0.4 }; const eq = C.compEquilibrium(p)
  const s = C.compSimulate(p, 10, 10, 200); near(s.n1[s.n1.length - 1], eq.n1, 1e-4, 'coexist N1'); near(s.n2[s.n2.length - 1], eq.n2, 1e-4, 'coexist N2')
  const q = { r1: 1, r2: 1, K1: 100, K2: 100, a12: 1.5, a21: 1.5 }
  const w1 = C.compSimulate(q, 60, 40, 200), w2 = C.compSimulate(q, 40, 60, 200)
  assert(w1.n1.at(-1) > 99 && w1.n2.at(-1) < 1 && w2.n2.at(-1) > 99 && w2.n1.at(-1) < 1, 'bistable winners') }
{ const a = C.newMeadow(30, 30, 3), b = C.newMeadow(30, 30, 3)
  for (let i = 0; i < 60; i++) { C.stepMeadow(a); C.stepMeadow(b) }
  assert.deepStrictEqual(C.countMeadow(a), C.countMeadow(b)); assert.deepStrictEqual(Array.from(a.animal), Array.from(b.animal))
  const c = C.newMeadow(30, 30, 4); for (let i = 0; i < 60; i++) C.stepMeadow(c)
  assert(Array.from(c.animal).join() !== Array.from(a.animal).join(), 'seed matters')
  const n = C.countMeadow(a); assert(n.grass > 0 && n.grass <= 900); C.fireMeadow(a); C.rainMeadow(a) }
console.log('OK')
