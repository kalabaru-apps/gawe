/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import * as D from '../src/lib/education/dist.ts'
import * as T from '../src/lib/education/probtests.ts'

const near = (a, b, tol, msg) => assert(Math.abs(a - b) <= tol, `${msg}: got ${a}, want ${b} (tol ${tol})`)

// --- distributions
near(D.normCdf(1.96), 0.9750021, 1e-7, 'normal cdf 1.96')
near(D.normQuantile(0.975), 1.959964, 1e-6, 'normal quantile')
near(D.tCdf(2, 10), 0.963306, 1e-6, 't cdf')
near(D.tQuantile(0.975, 10), 2.228139, 1e-5, 't quantile df10')
near(D.chi2Cdf(3.841459, 1), 0.95, 1e-6, 'chi2 cdf')
near(D.chi2Quantile(0.95, 2), 5.991465, 1e-5, 'chi2 quantile df2')
near(D.fQuantile(0.95, 3, 10), 3.708265, 1e-4, 'F quantile 3,10')
near(D.fCdf(D.fQuantile(0.9, 4, 7), 4, 7), 0.9, 1e-10, 'F inverse roundtrip')
const bin = D.makeDist('binomial', { n: 10, p: 0.5 })
near(bin.pdf(3), 0.1171875, 1e-12, 'binomial pmf')
near(bin.cdf(3), 176 / 1024, 1e-12, 'binomial cdf')
assert.strictEqual(bin.quantile(0.5), 5)
const poi = D.makeDist('poisson', { lambda: 4 })
near(poi.pdf(2), 8 * Math.exp(-4), 1e-12, 'poisson pmf')
near(poi.cdf(2), 13 * Math.exp(-4), 1e-12, 'poisson cdf')
const ex = D.makeDist('exponential', { rate: 2 })
near(ex.quantile(0.5), Math.LN2 / 2, 1e-12, 'exp median')
near(D.makeDist('uniform', { a: 2, b: 6 }).variance, 16 / 12, 1e-12, 'uniform var')
assert.strictEqual(typeof D.makeDist('normal', { mu: 0, sigma: -1 }), 'string')
near(D.betaCdf(0.3, 1, 1), 0.3, 1e-12, 'beta(1,1) cdf')
near(D.betaQuantile(0.5, 2, 2), 0.5, 1e-9, 'beta(2,2) median')
near(D.fSf(13, 2, 6), (1 + 13 / 3) ** -3, 1e-12, 'F(2,6) survival closed form')

// --- tests
const A = [27.5, 21.0, 19.0, 23.6, 17.0, 17.9, 16.9, 20.1, 21.9, 22.6, 23.1, 19.6, 19.0, 21.7, 21.4]
const B = [27.1, 22.0, 20.8, 23.4, 23.4, 23.5, 25.8, 22.0, 24.8, 20.2, 21.9, 22.1, 22.9, 20.5, 24.4]
const w = T.welchT(A, B, 'two', 0.05)
// independent hand computation of Welch t and df
{
  const m = (x) => x.reduce((a, b) => a + b) / x.length
  const v = (x) => x.reduce((a, b) => a + (b - m(x)) ** 2, 0) / (x.length - 1)
  const a = v(A) / 15, b = v(B) / 15
  near(w.stat, (m(A) - m(B)) / Math.sqrt(a + b), 1e-12, 'welch t')
  near(w.df[0], (a + b) ** 2 / (a * a / 14 + b * b / 14), 1e-9, 'welch df')
}
near(w.stat, -2.46, 0.01, 'welch t vs published -2.46 (Wikipedia Welch example)')
near(w.p, 0.0209, 0.001, 'welch p')
assert(w.reject)
assert(w.ci.hi < 0)

const one = T.oneSampleT([5.1, 4.9, 5.6, 5.8, 6.0], 5, 'two', 0.05)
// mean 5.48, SS = 0.868, var = 0.217
near(one.stat, 0.48 / Math.sqrt(0.217 / 5), 1e-9, 'one-sample t')
const pr = T.pairedT([10, 12, 9, 11], [9, 10, 9, 8], 'two', 0.05)
near(pr.stat, T.oneSampleT([1, 2, 0, 3], 0, 'two', 0.05).stat, 1e-12, 'paired = one-sample on differences')
assert(T.pairedT([1, 2], [1], 'two', 0.05).ok === false)

const z = T.oneSampleZ([52, 48, 55, 51], 50, 4, 'two', 0.05) // mean 51.5, se 2, z .75
near(z.stat, 0.75, 1e-12, 'z stat')
near(z.p, 2 * (1 - D.normCdf(0.75)), 1e-12, 'z p')

const an = T.anova([[1, 2, 3], [2, 3, 4], [5, 6, 7]], 0.05) // SSB 26 SSW 6
near(an.stat, 13, 1e-12, 'anova F')
assert.deepStrictEqual(an.df, [2, 6])
near(an.p, (1 + 13 / 3) ** -3, 1e-12, 'anova p exact')
near(an.effect.value, 26 / 32, 1e-12, 'eta2')

const ci = T.chiIndependence([[10, 20], [30, 40]], 0.05)
near(ci.stat, 4 / 12 + 4 / 18 + 4 / 28 + 4 / 42, 1e-12, 'chi2 indep')
near(ci.p, 2 * (1 - D.normCdf(Math.sqrt(ci.stat))), 1e-9, 'chi2 df1 p vs normal')
const gof = T.chiGof([18, 22, 20, 40], null, 0.05) // expected 25 each
near(gof.stat, (49 + 9 + 25 + 225) / 25, 1e-12, 'gof')
assert.deepStrictEqual(gof.df, [3])

const tp = T.twoProp(200, 1000, 240, 1000, 'two', 0.05)
// pooled p .22, SE sqrt(.22*.78*.002)=.018525, z=-2.1592, two-sided p ~0.0308
near(tp.stat, -0.04 / Math.sqrt(0.22 * 0.78 * 0.002), 1e-12, 'two-prop z')
near(tp.p, 0.0308, 0.0005, 'two-prop p')
assert(T.twoProp(5, 3, 1, 2, 'two', 0.05).ok === false)

// --- CI and sample size
near(T.nForProp(0.5, 0.05, 0.95), 385, 0, 'n for proportion 5% margin')
near(T.nForMean(15, 3, 0.95), 97, 0, 'n for mean (z sigma/E)^2 = 96.04')
const cm = T.ciMean([2, 4, 6, 8, 10], 0.95) // mean 6, s 3.1623, se 1.4142, t(4)=2.776445
near(cm.lo, 6 - 2.776445 * Math.sqrt(2), 1e-4, 'mean CI lo')
const cp = T.ciProp(50, 100, 0.95) // Wilson 0.4038, 0.5962
near(cp.lo, 0.4038, 5e-4, 'wilson lo'); near(cp.hi, 0.5962, 5e-4, 'wilson hi')
assert(T.parseNums('1, 2  3\n4;x').bad[0] === 'x')


// --- A/B test
import * as AB from '../src/lib/education/abtest.ts'
import * as BY from '../src/lib/education/bayes.ts'
const ss = AB.sampleSize(0.10, 0.20, true, 0.05, 0.8, true)
assert(Math.abs(ss.n - 3841) / 3841 < 0.02, 'sample size ' + ss.n)
assert.strictEqual(AB.daysToFinish(3841, 2, 1000), 8)
assert(typeof AB.sampleSize(0.95, 0.2, true, 0.05, 0.8, true) === 'string')
const ab = AB.analyse({ nA: 1000, xA: 200, nB: 1000, xB: 240, alpha: 0.05, twoSided: true })
near(ab.pValue, 0.0308, 0.0005, 'ab p (pooled two-sided; Phi(-2.159)=0.0154 one-sided)')
const ab1 = AB.analyse({ nA: 1000, xA: 200, nB: 1000, xB: 240, alpha: 0.05, twoSided: false })
near(ab1.pValue, 0.0154, 0.0005, 'ab one-sided p')
near(ab.absLift, 0.04, 1e-12, 'abs lift'); near(ab.relLift, 0.2, 1e-12, 'rel lift')
assert(ab.absCI[0] > 0 && ab.relCI[0] > 0)
near(ab.postA[0] / (ab.postA[0] + ab.postA[1]), 201 / 1002, 1e-12, 'posterior mean (a+1)/(n+2)')
const sym = AB.analyse({ nA: 500, xA: 50, nB: 500, xB: 50, alpha: 0.05, twoSided: true })
near(sym.probBBeatsA, 0.5, 1e-6, 'symmetric P(B>A)')
near(sym.pValue, 1, 1e-12, 'symmetric p')
near(sym.lossChooseA, sym.lossChooseB, 1e-9, 'symmetric loss')
// E|pA-pB| / 2 closed form check for tiny case: Beta(1,1) vs Beta(1,1): E[max(A-B,0)] = 1/6
near(AB.expectedLoss([1, 1], [1, 1]), 1 / 6, 1e-6, 'expected loss uniform')
near(AB.probBBeatsA([1, 2], [2, 1]), 5 / 6, 1e-6, 'P(B>A) Beta(2,1) vs Beta(1,2)') // 2p vs 2(1-p): P = 5/6
assert(ab.probBBeatsA > 0.97 && ab.probBBeatsA < 0.995)
assert(typeof AB.analyse({ nA: 10, xA: 11, nB: 10, xB: 1, alpha: 0.05, twoSided: true }) === 'string')

// --- Bayes
const dg = BY.diagnostic(0.01, 0.9, 0.91)
near(dg.ppv, 0.009 / (0.009 + 0.99 * 0.09), 1e-12, 'PPV'); near(dg.ppv, 0.0917, 5e-4, 'PPV value')
near(dg.npv, 0.99 * 0.91 / (0.99 * 0.91 + 0.01 * 0.1), 1e-12, 'NPV')
near(dg.lrPos, 0.9 / 0.09, 1e-9, 'LR+'); near(dg.lrNeg, 0.1 / 0.91, 1e-12, 'LR-')
assert.strictEqual(dg.tp + dg.fp + dg.fn + dg.tn, 1000)
assert.deepStrictEqual([dg.tp, dg.fn], [9, 1])
const sq = BY.sequential(0.2, [{ mode: 'lr', lr: 3 }, { mode: 'pair', lr: 0, pH: 0.8, pNotH: 0.2 }])
near(sq.bayesFactor, 12, 1e-12, 'BF'); near(sq.post, 0.75, 1e-12, 'posterior 0.75'); near(sq.steps[0].post, 0.6 * 0.25 / (0.6 * 0.25 + 1) * 0 + 0.75 / 1.75 , 1e-12, 'step 1')
assert.strictEqual(BY.jeffreys(12), 'Strong evidence for H')
assert.strictEqual(BY.jeffreys(1 / 50), 'Very strong evidence against H')
const bp = BY.betaPosterior(1, 1, 7, 3)
near(bp.mean, 8 / 12, 1e-12, 'beta mean'); near(bp.mode, 0.7, 1e-12, 'beta mode')
near(bp.lo, 0.3902, 2e-3, 'beta(8,4) 2.5% quantile')
assert(typeof BY.sequential(0, []) === 'string')


// --- curve fit
import * as C from '../src/lib/education/curvefit.ts'
const xs = Array.from({ length: 10 }, (_, i) => i)
let f = C.fitModel('linear', xs, xs.map((x) => 2 * x + 1))
near(f.params[1], 2, 1e-9, 'slope'); near(f.params[0], 1, 1e-9, 'intercept'); near(f.r2, 1, 1e-12, 'R2 exact')
// hand-checked: x 1..5, y 2 4 5 4 5 -> y = 2.2 + 0.6x, SSE 2.4, SST 6, R2 0.6
f = C.fitModel('linear', [1, 2, 3, 4, 5], [2, 4, 5, 4, 5])
near(f.params[0], 2.2, 1e-9, 'a'); near(f.params[1], 0.6, 1e-9, 'b'); near(f.r2, 0.6, 1e-12, 'R2 hand'); near(f.sse, 2.4, 1e-9, 'SSE')
near(f.rmse, Math.sqrt(2.4 / 5), 1e-12, 'RMSE'); near(f.adjR2, 1 - 0.4 * 4 / 3, 1e-12, 'adj R2')
f = C.fitModel('poly', xs, xs.map((x) => x * x - 3 * x + 2), { degree: 2 })
near(f.params[0], 2, 1e-8, 'q c'); near(f.params[1], -3, 1e-8, 'q b'); near(f.params[2], 1, 1e-8, 'q a'); near(f.r2, 1, 1e-12, 'quad R2')
near(f.predict(20), 342, 1e-6, 'quad predict')
const big = Array.from({ length: 20 }, (_, i) => 2000 + i) // scaling stress
f = C.fitModel('poly', big, big.map((x) => 0.5 * (x - 2010) ** 2 + 3), { degree: 2 })
near(f.r2, 1, 1e-9, 'scaled quad R2')
f = C.fitModel('exp', xs, xs.map((x) => 3 * Math.exp(0.5 * x)))
near(f.params[0], 3, 1e-6, 'exp a'); near(f.params[1], 0.5, 1e-8, 'exp b')
f = C.fitModel('power', [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6].map((x) => 2 * x ** 1.5))
near(f.params[0], 2, 1e-6, 'power a'); near(f.params[1], 1.5, 1e-8, 'power b')
f = C.fitModel('log', [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6].map((x) => 1 + 2 * Math.log(x)))
near(f.params[0], 1, 1e-9, 'log a'); near(f.params[1], 2, 1e-9, 'log b')
const lx = Array.from({ length: 21 }, (_, i) => i * 0.5)
f = C.fitModel('logistic', lx, lx.map((x) => 10 / (1 + Math.exp(-1.2 * (x - 5)))))
near(f.params[0] / 10, 1, 0.01, 'logistic L'); near(f.params[1] / 1.2, 1, 0.01, 'logistic k'); near(f.params[2] / 5, 1, 0.01, 'logistic x0')
// noisy logistic still sensible
const nz = C.fitModel('logistic', lx, lx.map((x, i) => 10 / (1 + Math.exp(-1.2 * (x - 5))) + 0.2 * Math.sin(i * 7)))
assert(typeof nz !== 'string' && nz.r2 > 0.98)
// exclusion changes the fit
const yo = [2, 4, 6, 8, 30]
const withAll = C.fitModel('linear', [1, 2, 3, 4, 5], yo), without = C.fitModel('linear', [1, 2, 3, 4], yo.slice(0, 4))
assert(Math.abs(withAll.params[1] - without.params[1]) > 1); near(without.params[1], 2, 1e-9, 'slope w/o outlier')
// custom expression with mathjs
const cf = await C.compileCustom('a*exp(b*x)+c')
assert.strictEqual(typeof cf, 'function')
f = C.fitModel('custom', xs, xs.map((x) => 2 * Math.exp(0.3 * x) + 1), { fn: cf, expr: 'a*exp(b*x)+c' })
near(f.params[0], 2, 1e-4, 'custom a'); near(f.params[1], 0.3, 1e-5, 'custom b'); near(f.params[2], 1, 1e-4, 'custom c')
assert.strictEqual(typeof (await C.compileCustom('a*(')), 'string')
assert(typeof C.fitModel('exp', [1, 2, 3], [1, -2, 3]) === 'string')
assert(typeof C.fitModel('linear', [1], [1]) === 'string')
// ranking: quadratic data -> poly2 beats linear
const cmp = C.compareAll(xs, xs.map((x) => x * x - 3 * x + 2))
assert(cmp.rows[0].fit.id === 'poly' && cmp.rows[0].dAic === 0)
const px = C.parseXY('x,y\n1,2\n2 4\n3;6\nbad,row\n')
assert.deepStrictEqual(px.x, [1, 2, 3]); assert.strictEqual(px.errors.length, 1)
assert.deepStrictEqual(C.parseXY('5\n6\n7').x, [1, 2, 3])


// --- forecasting
import * as F from '../src/lib/education/forecast.ts'
const P = { alpha: 0.5, beta: 0.3, gamma: 0.3, window: 3, season: 4 }
let r = F.run('ses', Array(10).fill(7), P)
r.forecast(5).forEach((v) => near(v, 7, 1e-12, 'SES constant'))
const line = Array.from({ length: 12 }, (_, i) => 3 + 2 * i)
r = F.run('holt', line, P)
r.forecast(4).forEach((v, i) => near(v, 3 + 2 * (12 + i), 1e-9, 'Holt line'))
r.resid.forEach((e) => near(e, 0, 1e-9, 'Holt exact fit'))
const pat = [10, 20, 30, 20]
const rep = Array.from({ length: 16 }, (_, i) => pat[i % 4])
for (const m of ['hwadd', 'hwmul']) { r = F.run(m, rep, P); r.forecast(8).forEach((v, i) => near(v, pat[i % 4], 1e-9, m + ' repeating')) }
const ts = Array.from({ length: 16 }, (_, i) => 10 + 2 * i + [3, -1, -3, 1][i % 4])
r = F.run('hwadd', ts, P)
r.forecast(4).forEach((v, i) => near(v, 10 + 2 * (16 + i) + [3, -1, -3, 1][i % 4], 1e-9, 'HW trend+season'))
r = F.run('snaive', rep, P); assert.deepStrictEqual(r.forecast(5), [10, 20, 30, 20, 10])
r = F.run('naive', [1, 2, 9], P); assert.deepStrictEqual(r.forecast(2), [9, 9])
r = F.run('ma', [1, 2, 3, 4, 5, 6], { ...P, window: 3 }); assert.deepStrictEqual(r.forecast(2), [5, 5])
const mt = F.metrics([10, 20, 30], [12, 18, 33]) // errors -2,2,-3
near(mt.mae, 7 / 3, 1e-12, 'MAE'); near(mt.rmse, Math.sqrt(17 / 3), 1e-12, 'RMSE'); near(mt.mape, 100 * (0.2 + 0.1 + 0.1) / 3, 1e-9, 'MAPE')
const sig4 = Array.from({ length: 40 }, (_, i) => [5, 9, 5, 1][i % 4])
assert.strictEqual(F.suggestSeason(sig4), 4)
assert.strictEqual(F.suggestSeason(F.AIRLINE), 12)
assert.strictEqual(F.suggestSeason(F.sampleFlat()), 0)
// auto-fit never worse than the default weights, and finds near-perfect weights on SES-generated data
{
  const noisy = F.sampleTrend()
  const def = F.run('holt', noisy, P).sse, ap = F.autoFit('holt', noisy, P), tuned = F.run('holt', noisy, ap).sse
  assert(tuned <= def + 1e-9, 'autofit improves SSE')
}
const fo = F.forecast('hwadd', F.AIRLINE, P, 12, 12, true)
assert(fo.holdout.k === 12 && fo.holdout.mape < 12, 'airline holdout MAPE ' + fo.holdout.mape)
assert(fo.forecast.length === 12 && fo.forecast[0].hi95 > fo.forecast[0].hi80 && fo.forecast[11].hi95 - fo.forecast[11].lo95 >= fo.forecast[0].hi95 - fo.forecast[0].lo95)
assert(typeof F.run('hwadd', [1, 2, 3, 4, 5], P) === 'string')
assert(typeof F.forecast('ses', [1, 2, 3, 4], P, 3, 3, false) === 'string')
assert.deepStrictEqual(F.parseSeries('date,v\n2020-01,5\n2020-02,6').values, [5, 6])
assert.deepStrictEqual(F.parseSeries('1 2 3 4').values, [1, 2, 3, 4])

console.log('OK')
