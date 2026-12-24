/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import * as N from '../src/lib/education/numtheory.ts'
import * as M from '../src/lib/education/markov.ts'
import * as Q from '../src/lib/education/queueing.ts'
import * as L from '../src/lib/education/logic.ts'
import * as A from '../src/lib/education/automata.ts'

const big = (s) => BigInt(s)

// ---- number theory
{
  const f = N.factorize(big('600851475143'))
  assert.deepStrictEqual(f.factors.map((x) => x.p.toString()), ['71', '839', '1471', '6857'])
  assert(f.complete)
  assert.strictEqual(N.isPrime((big(1) << big(61)) - big(1)).prime, true)
  assert.strictEqual(N.isPrime((big(1) << big(61)) - big(1)).deterministic, true)
  assert.strictEqual(N.isPrime(big(561)).prime, false) // Carmichael
  assert.strictEqual(N.isPrime(big('3825123056546413051')).prime, false) // strong pseudoprime to bases 2..23
  // 2^127-1 is a Mersenne prime (above deterministic limit)
  const m127 = (big(1) << big(127)) - big(1)
  const v = N.isPrime(m127)
  assert(v.prime && !v.deterministic)
  assert.strictEqual(N.isPrime(m127 * big(3)).prime, false)
  // phi, sigma, tau, mobius
  const a36 = N.arithmetic(big(36), N.factorize(big(36)).factors)
  assert.strictEqual(a36.phi, big(12))
  assert.strictEqual(a36.divisorCount, big(9))
  assert.strictEqual(a36.sigma, big(91))
  assert.strictEqual(a36.mobius, 0)
  const a30 = N.arithmetic(big(30), N.factorize(big(30)).factors)
  assert.strictEqual(a30.mobius, -1)
  assert.strictEqual(a30.phi, big(8))
  const a28 = N.arithmetic(big(28), N.factorize(big(28)).factors)
  assert(N.isPerfect(big(28), a28))
  assert.strictEqual(N.factorString(N.factorize(big(72)).factors), '2^3 x 3^2')
  // semiprime of two 10-digit primes
  const sp = big('1000000007') * big('998244353')
  const fs = N.factorize(sp)
  assert.deepStrictEqual(fs.factors.map((x) => x.p.toString()), ['998244353', '1000000007'])
  // neighbours
  assert.strictEqual(N.nextPrime(big(100)), big(101))
  assert.strictEqual(N.prevPrime(big(100)), big(97))
  assert.strictEqual(N.nextPrime(big(1)), big(2))
  assert.strictEqual(N.prevPrime(big(3)), big(2))
  assert.strictEqual(N.prevPrime(big(2)), null)
  // parse
  assert.strictEqual(N.parseBig('1,000_000').value, big(1000000))
  assert.strictEqual(N.parseBig('12a').ok, false)
  assert.strictEqual(N.parseBig('1'.repeat(301)).ok, false)
  // gcd / ext euclid identity
  for (const [a, b] of [[240, 46], [17, 5], [0, 9], [-12, 18], [1071, 462]]) {
    const e = N.extGcd(big(a), big(b))
    assert.strictEqual(big(a) * e.x + big(b) * e.y, e.g, `bezout ${a},${b}`)
    assert.strictEqual(e.g, N.gcd(big(a), big(b)))
  }
  assert.strictEqual(N.extGcd(big(240), big(46)).g, big(2))
  const gl = N.gcdList([big(12), big(18), big(30)])
  assert.strictEqual(gl.g, big(6))
  assert.strictEqual(gl.l, big(180))
  assert.strictEqual(gl.bezout.reduce((s, c, i) => s + c * [big(12), big(18), big(30)][i], big(0)), big(6))
  // modular
  assert.strictEqual(N.modInv(big(3), big(11)), big(4))
  assert.strictEqual(N.modInv(big(2), big(4)), null)
  assert.strictEqual(N.modPow(big(4), big(13), big(497)), big(445))
  assert.strictEqual(N.modPow(big(2), big(10), big(1000)), big(24))
  assert.strictEqual(N.discreteLog(big(2), big(8), big(11)), big(3))
  assert.strictEqual(N.discreteLog(big(2), big(0), big(11)), null)
  // CRT
  const c = N.crt([{ a: big(2), m: big(3) }, { a: big(3), m: big(5) }, { a: big(2), m: big(7) }])
  assert(c.ok && c.x === big(23) && c.m === big(105))
  const c2 = N.crt([{ a: big(1), m: big(4) }, { a: big(3), m: big(6) }]) // not coprime, inconsistent parity? 1 mod 4 odd, 3 mod 6 odd -> x=9 mod 12
  assert(c2.ok && c2.x === big(9) && c2.m === big(12))
  assert.strictEqual(N.crt([{ a: big(1), m: big(4) }, { a: big(2), m: big(6) }]).ok, false)
  // sequences
  assert.strictEqual(N.fib(big(100)), big('354224848179261915075')) // brief quoted ...931020; the true F(100) ends 915075 (checked by iteration below)
  { let a = big(0), b = big(1); for (let i = 0; i < 100; i++) [a, b] = [b, a + b]; assert.strictEqual(a, N.fib(big(100))) }
  { let a = big(0), b = big(1); for (let i = 0; i < 1000; i++) [a, b] = [b, a + b]; assert.strictEqual(a, N.fib(big(1000))) }
  assert.strictEqual(N.fib(big(0)), big(0))
  assert.strictEqual(N.fib(big(1)), big(1))
  assert.strictEqual(N.lucas(big(10)), big(123))
  assert.strictEqual(N.lucas(big(0)), big(2))
  const sv = N.sieve(100)
  assert.strictEqual(sv.reduce((s, x) => s + x, 0), 25)
  assert.strictEqual(N.sieve(1000000).reduce((s, x) => s + x, 0), 78498)
  assert.strictEqual(N.collatz(big(27)).steps, 111)
  assert.strictEqual(N.collatz(big(27)).peak, big(9232))
  assert.deepStrictEqual(N.perfectUpTo(10000), [6, 28, 496, 8128])
  assert.deepStrictEqual(N.amicableUpTo(3000)[0], [220, 284])
  // gives up cleanly: two 30-digit primes with a tiny budget
  const hard = big('1000000000000000000000000000057') * big('1000000000000000000000000000193')
  const fh = N.factorize(hard, { ms: 150, maxIters: 20000 })
  assert(!fh.complete && fh.remaining.length === 1)
}

// ---- markov
{
  const near = (a, b, e = 1e-9) => assert(Math.abs(a - b) < e, `${a} vs ${b}`)
  const W = [[0.9, 0.1], [0.5, 0.5]]
  const st = M.stationary(W)
  near(st.pi[0], 5 / 6); near(st.pi[1], 1 / 6)
  assert.strictEqual(st.method, 'exact')
  const cw = M.classify(W)
  assert(cw.irreducible && cw.period[0] === 1 && cw.absorbing.length === 0)
  // 2-cycle has period 2, stationary (.5,.5) via exact solve
  const cyc = [[0, 1], [1, 0]]
  assert.strictEqual(M.classify(cyc).period[0], 2)
  near(M.stationary(cyc).pi[0], 0.5)
  // hitting time: from sunny to rainy: h = 1 + .9h -> 10; from rainy: 2
  const h = M.hittingTimes(W, 1)
  near(h[0], 10); near(h[1], 0)
  near(M.hittingTimes(W, 0)[1], 2)
  // gambler's ruin N=4 fair
  const R = M.gamblersRuin(4, 0.5)
  const cr = M.classify(R)
  assert.deepStrictEqual(cr.absorbing, [0, 4])
  assert(!cr.irreducible)
  const ab = M.absorption(R)
  assert.deepStrictEqual(ab.transient, [1, 2, 3])
  near(ab.B[0][1], 0.25); near(ab.B[1][1], 0.5); near(ab.B[2][1], 0.75)
  near(ab.steps[0], 3); near(ab.steps[1], 4); near(ab.steps[2], 3) // i(N-i)
  // biased ruin: p=.6, N=4 from 1: P(win) = (1-(q/p)^1)/(1-(q/p)^4)
  const r = 0.4 / 0.6
  near(M.absorption(M.gamblersRuin(4, 0.6)).B[0][1], (1 - r) / (1 - r ** 4))
  // absorbing: hitting a non-certain target is infinite
  assert.strictEqual(M.hittingTimes(R, 4)[1], Infinity)
  assert.strictEqual(M.absorption(W), null)
  // Ehrenfest N=4: Binomial(4,1/2), period 2
  const E = M.ehrenfest(4)
  assert.strictEqual(M.classify(E).period[0], 2)
  M.stationary(E).pi.forEach((v, i) => near(v, [1, 4, 6, 4, 1][i] / 16))
  // two closed classes -> not unique
  assert.strictEqual(M.stationary([[1, 0], [0, 1]]).unique, false)
  // normalise and validate
  const nr = M.normaliseRows([[2, 2], [0, 0]])
  assert.deepStrictEqual(nr, [[0.5, 0.5], [0, 1]])
  assert(M.validateRows([[0.5, 0.4]])[0].includes('sums'))
  assert(M.isValid(W))
  // n-step: pi_n -> stationary
  const p50 = M.nStep([1, 0], W, 50)[50]
  near(p50[0], 5 / 6, 1e-9)
  assert.deepStrictEqual(M.nStep([1, 0], W, 1)[1], [0.9, 0.1])
  // PageRank preset is a valid chain whose pi sums to 1 and favours C
  const pr = M.PRESETS.find((x) => x.id === 'pagerank')
  assert(M.isValid(pr.P))
  const pp = M.stationary(pr.P).pi
  near(pp.reduce((a, b) => a + b, 0), 1)
  assert(pp[2] > pp[0] && pp[2] > pp[1] && pp[2] > pp[3])
  // seeded simulation within 3% of pi for 200k steps, and repeatable
  const sim = M.simulate(W, 0, 200000, 7)
  assert(Math.abs(sim.counts[0] / 200001 - 5 / 6) < 0.03)
  assert(Math.abs(sim.counts[1] / 200001 - 1 / 6) < 0.03)
  assert.deepStrictEqual(M.simulate(W, 0, 1000, 7).counts, M.simulate(W, 0, 1000, 7).counts)
  assert.strictEqual(sim.counts[0] + sim.counts[1], 200001)
}

// ---- queueing
{
  const near = (a, b, e = 1e-9) => assert(Math.abs(a - b) < e, `${a} vs ${b}`)
  const m = Q.compute('mm1', { lambda: 2, mu: 3, c: 1, K: 10, cv: 1 })
  near(m.rho, 2 / 3); near(m.L, 2); near(m.W, 1); near(m.Lq, 4 / 3); near(m.Wq, 2 / 3); near(m.pWait, 2 / 3)
  near(m.dist[0], 1 / 3); near(m.dist[2], (1 / 3) * (4 / 9))
  // Erlang C by direct sum, A=10, c=12
  const directC = (A, c) => {
    let fact = 1, sum = 0
    for (let k = 0; k < c; k++) { if (k > 0) fact *= k; sum += A ** k / fact }
    const cf = fact * c // c!
    const top = (A ** c / cf) * (c / (c - A))
    return top / (sum + top)
  }
  near(Q.erlangC(10, 12), directC(10, 12), 1e-12)
  near(Q.erlangC(10, 12), 0.4496, 5e-4)
  near(Q.erlangC(0.5, 1), 0.5)
  // Erlang B
  near(Q.erlangB(5, 5), 0.28495, 1e-4)
  near(Q.erlangB(1, 1), 0.5)
  const eb = Q.compute('erlangb', { lambda: 5, mu: 1, c: 5, K: 5, cv: 1 })
  near(eb.pBlock, Q.erlangB(5, 5)); near(eb.dist.reduce((a, b) => a + b, 0), 1)
  near(eb.dist[5], eb.pBlock, 1e-12)
  // c = 1 equals M/M/1
  const m1 = Q.compute('mmc', { lambda: 2, mu: 3, c: 1, K: 10, cv: 1 })
  for (const k of ['rho', 'pWait', 'Lq', 'L', 'Wq', 'W']) near(m1[k], m[k], 1e-12)
  // M/M/c identities: Little's law and L = Lq + a
  const mc = Q.compute('mmc', { lambda: 10, mu: 1, c: 12, K: 10, cv: 1 })
  near(mc.L, 10 * mc.W, 1e-9); near(mc.Lq, 10 * mc.Wq, 1e-9); near(mc.pWait, directC(10, 12), 1e-12)
  // distribution sums to ~1 and mean matches L (use a long plot)
  assert(mc.dist.reduce((a, b) => a + b, 0) > 0.98)
  // unstable never gives numbers
  const un = Q.compute('mm1', { lambda: 3, mu: 3, c: 1, K: 10, cv: 1 })
  assert(!un.stable && Number.isNaN(un.L) && un.warning.includes('Not stable'))
  assert(!Q.compute('mmc', { lambda: 20, mu: 1, c: 10, K: 10, cv: 1 }).stable)
  assert(!Q.compute('mm1', { lambda: 0, mu: 3, c: 1, K: 10, cv: 1 }).stable)
  // M/G/1: cv=1 equals M/M/1, cv=0 (M/D/1) halves the wait: Lq = rho^2/(2(1-rho))
  const g1 = Q.compute('mg1', { lambda: 2, mu: 3, c: 1, K: 10, cv: 1 })
  near(g1.Lq, m.Lq); near(g1.W, m.W)
  near(Q.compute('mg1', { lambda: 2, mu: 3, c: 1, K: 10, cv: 0 }).Wq, m.Wq / 2)
  // finite capacity: M/M/1/K closed form, p_n = (1-rho) rho^n / (1-rho^(K+1))
  const k1 = Q.compute('mm1k', { lambda: 2, mu: 3, c: 1, K: 4, cv: 1 })
  const rho = 2 / 3
  near(k1.pBlock, ((1 - rho) * rho ** 4) / (1 - rho ** 5))
  near(k1.dist.reduce((a, b) => a + b, 0), 1)
  near(k1.L, k1.lambdaEff * k1.W)
  // M/M/c/K with K large approaches M/M/c
  const big = Q.compute('mmck', { lambda: 10, mu: 1, c: 12, K: 400, cv: 1 })
  near(big.Lq, mc.Lq, 1e-6)
  // M/M/c/c is Erlang B
  near(Q.compute('mmck', { lambda: 5, mu: 1, c: 5, K: 5, cv: 1 }).pBlock, Q.erlangB(5, 5), 1e-12)
  // service level monotone in c, bounded in [0,1]
  let prev = -1
  for (let c = 11; c <= 25; c++) {
    const sl = Q.serviceLevel(10, 1, c, 0.5)
    assert(sl >= prev - 1e-12 && sl <= 1 && sl >= 0); prev = sl
  }
  assert.strictEqual(Q.serviceLevel(10, 1, 10, 1), 0)
  // staffing
  const cmin = Q.minServersPWait(10, 1, 0.2)
  assert(Q.erlangC(10, cmin) <= 0.2 && Q.erlangC(10, cmin - 1) > 0.2)
  const cs = Q.minServersServiceLevel(10, 1, 0.5, 0.8)
  assert(Q.serviceLevel(10, 1, cs, 0.5) >= 0.8 && Q.serviceLevel(10, 1, cs - 1, 0.5) < 0.8)
  assert.strictEqual(Q.minServersBlocking(5, 0.01), 11) // standard Erlang B table: 5 E, 1% -> 11 lines
  const tb = Q.staffingTable(10, 1, 0.5, 8, 6)
  assert.strictEqual(tb.length, 6)
  assert(Number.isNaN(tb[0].pWait) && tb[3].c === 11 && tb[3].pWait > 0 && tb[3].pWait < 1)
  // big offered load in log space stays finite
  const huge = Q.compute('mmc', { lambda: 900, mu: 1, c: 950, K: 10, cv: 1 })
  assert(huge.stable && Number.isFinite(huge.dist[10]) && huge.pWait > 0 && huge.pWait < 1)
}

// ---- logic
{
  const P = (s) => { const r = L.parse(s); assert(r.ok, s + ' ' + JSON.stringify(r.error)); return r }
  const full = (s) => L.fmt(P(s).ast, 'sym', true)
  // precedence NOT > AND > XOR > OR > IMPLIES > IFF
  assert.strictEqual(full('A | B & C'), 'A | (B & C)')
  assert.strictEqual(full('A ^ B | C'), '(A ^ B) | C')
  assert.strictEqual(full('A | B ^ C & D'), 'A | (B ^ (C & D))')
  assert.strictEqual(full('!A & B'), '!A & B')
  assert.strictEqual(full('A -> B | C'), 'A -> (B | C)')
  assert.strictEqual(full('A -> B -> C'), 'A -> B -> C')
  assert.strictEqual(P('A -> B -> C').ast.b.op, 'imp') // right associative
  assert.strictEqual(full('A <-> B -> C'), 'A <-> (B -> C)')
  assert.strictEqual(full('not a and b or c'), '!a & b | c'.replace('!a & b | c', '(!a & b) | c'))
  assert.strictEqual(L.fmt(P('A AND NOT B').ast), 'A & !B')
  assert.strictEqual(L.fmt(P('A NAND B').ast), 'A NAND B')
  // errors with positions
  for (const [src, pos] of [['A & ', 4], ['(A | B', 6], ['A B', 2], ['A $ B', 2], ['A | | B', 4], [')', 0], ['()', 1]]) {
    const r = L.parse(src)
    assert(!r.ok, src)
    assert.strictEqual(r.error.pos, pos, `${src}: ${JSON.stringify(r.error)}`)
    assert(r.error.message.length > 10)
  }
  assert(!L.parse('A&B&C&D&E&F&G').ok)
  assert(!L.parse('').ok)
  // tables
  const t = (s) => { const r = P(s); return [...L.truthTable(r.ast, r.vars)].join('') }
  assert.strictEqual(t('A & B'), '0001')
  assert.strictEqual(t('A ^ B'), '0110')
  assert.strictEqual(t('A -> B'), '1101')
  assert.strictEqual(t('A <-> B'), '1001')
  assert.strictEqual(t('A NAND B'), '1110')
  assert.strictEqual(t('A NOR B'), '1000')
  assert.strictEqual(t('A | !A'), '11')
  assert.strictEqual(t('A & 0'), '00')
  // equivalence and verdicts
  assert(L.equivalent(P('!(A & B)').ast, P('!A | !B').ast).equal)
  const ne = L.equivalent(P('A & B').ast, P('A | B').ast)
  assert(!ne.equal && ne.counter)
  assert.strictEqual(L.verdict(L.truthTable(P('A | !A').ast, ['A'])).verdict, 'tautology')
  assert.strictEqual(L.verdict(L.truthTable(P('A & !A').ast, ['A'])).verdict, 'contradiction')
  assert.strictEqual(L.verdict(L.truthTable(P('A & B').ast, ['A', 'B'])).trueRows, 1)
  // QMC textbook: f(A,B,C,D) = sum m(0,1,2,5,6,7,8,9,10,14)
  const ms = [0, 1, 2, 5, 6, 7, 8, 9, 10, 14]
  const tab = new Uint8Array(16); ms.forEach((m) => (tab[m] = 1))
  const mn = L.minimise(tab, ['A', 'B', 'C', 'D'])
  // The brief guessed 4 terms; brute force over all prime subsets shows the true minimum is 3 (B'C' + CD' + A'BD).
  {
    const pr = mn.sopQ.primes; let best = 99
    for (let mask = 1; mask < 1 << pr.length; mask++) {
      const sel = pr.filter((_, i) => (mask >> i) & 1)
      if (ms.every((m) => sel.some((im) => L.covers(im, m)))) best = Math.min(best, sel.length)
    }
    assert.strictEqual(best, 3)
  }
  assert.strictEqual(mn.sopQ.cover.length, 3)
  assert.strictEqual(mn.sopQ.cover.reduce((s, im) => s + L.literalCount(im, 4), 0), 7) // 2+2+3
  assert.deepStrictEqual([...L.coverTable(mn.sopQ.cover, 4)], [...tab])
  assert.deepStrictEqual([...L.truthTable(mn.sop, ['A', 'B', 'C', 'D'])], [...tab])
  assert.deepStrictEqual([...L.truthTable(mn.pos, ['A', 'B', 'C', 'D'])], [...tab])
  assert.deepStrictEqual(L.mintermsOf(tab), ms)
  assert.deepStrictEqual(L.maxtermsOf(tab), [3, 4, 11, 12, 13, 15])
  assert(mn.sopQ.primes.length >= 4)
  // preset equals this function
  assert.deepStrictEqual(t(L.PRESETS.find((p) => p.id === 'qmc').expr), [...tab].join(''))
  // K-map groups are powers of two and cover exactly the ones
  const lay = L.kLayout(['A', 'B', 'C', 'D'])
  assert.strictEqual(lay.rows, 4); assert.strictEqual(lay.cols, 4)
  assert.deepStrictEqual(lay.rowCodes, [0, 1, 3, 2])
  const groups = L.kGroups(mn.sopQ.cover, lay, ['A', 'B', 'C', 'D'])
  const seen = new Set()
  groups.forEach((g) => { assert(g.size > 0 && (g.size & (g.size - 1)) === 0, 'power of two'); g.cells.forEach(([r, c]) => seen.add(lay.cell(r, c))) })
  assert.deepStrictEqual([...seen].sort((a, b) => a - b), ms)
  // adjacent K-map cells differ in exactly one bit (Gray), including wrap-around
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const dr = lay.cell(r, c) ^ lay.cell((r + 1) % 4, c)
    const dc = lay.cell(r, c) ^ lay.cell(r, (c + 1) % 4)
    assert.strictEqual(L.popcount(dr), 1); assert.strictEqual(L.popcount(dc), 1)
  }
  assert.strictEqual(L.kLayout(['A']), null)
  assert.strictEqual(L.kLayout(['A', 'B', 'C']).cols, 4)
  // all 3-variable functions: minimised SOP and POS reproduce the table; K-map groups sized 2^k
  for (let f = 0; f < 256; f++) {
    const tb = new Uint8Array(8); for (let m = 0; m < 8; m++) tb[m] = (f >> m) & 1
    const mm = L.minimise(tb, ['A', 'B', 'C'])
    assert.deepStrictEqual([...L.truthTable(mm.sop, ['A', 'B', 'C'])], [...tb], 'sop ' + f)
    assert.deepStrictEqual([...L.truthTable(mm.pos, ['A', 'B', 'C'])], [...tb], 'pos ' + f)
  }
  // random 4-variable tables, with a Petrick-heavy cyclic case
  const rndT = (seed) => { const r = M.mulberry32(seed); const tb = new Uint8Array(16); for (let i = 0; i < 16; i++) tb[i] = r() < 0.5 ? 1 : 0; return tb }
  for (let s = 1; s <= 200; s++) {
    const tb = rndT(s)
    const mm = L.minimise(tb, ['A', 'B', 'C', 'D'])
    assert.deepStrictEqual([...L.truthTable(mm.sop, ['A', 'B', 'C', 'D'])], [...tb], 'sop seed ' + s)
    assert.deepStrictEqual([...L.truthTable(mm.pos, ['A', 'B', 'C', 'D'])], [...tb], 'pos seed ' + s)
  }
  // cyclic prime chart (needs Petrick): sum m(0,1,2,5,6,7) over 3 vars has two minimal 3-term covers
  const cyc = new Uint8Array(8); [0, 1, 2, 5, 6, 7].forEach((m) => (cyc[m] = 1))
  const mc = L.minimise(cyc, ['A', 'B', 'C'])
  assert.strictEqual(mc.sopQ.method, 'Petrick'); assert.strictEqual(mc.sopQ.cover.length, 3)
  // constants
  assert.strictEqual(L.minimise(new Uint8Array(4), ['A', 'B']).sopQ.method, 'constant')
  assert.strictEqual(L.fmt(L.minimise(new Uint8Array(4), ['A', 'B']).sop), '0')
  assert.strictEqual(L.fmt(L.minimise(new Uint8Array(4).fill(1), ['A', 'B']).sop), '1')
  assert.strictEqual(L.fmt(L.minimise(new Uint8Array(4).fill(1), ['A', 'B']).pos), '1')
  assert.strictEqual(L.fmt(L.minimise(new Uint8Array(4), ['A', 'B']).pos), '0')
  // don't cares: f = m(1) + d(3) over (A,B) reduces to B
  const dc = L.minimise(Uint8Array.from([0, 1, 0, 2]), ['A', 'B'])
  assert.strictEqual(L.fmt(dc.sop), 'B')
  // table -> expression round trip
  for (const src of ['A ^ B ^ C', 'A&B | C&!A', '(A -> B) & (B -> C)', 'A <-> B', '!(A | B) | C & D']) {
    const r = P(src)
    const tb = L.truthTable(r.ast, r.vars)
    const mm = L.minimise(tb, r.vars)
    assert(L.equivalent(r.ast, P(L.fmt(mm.sop)).ast).equal, src)
    assert(L.equivalent(r.ast, P(L.fmt(mm.pos)).ast).equal, src + ' pos')
    assert(L.equivalent(r.ast, P(L.fmt(L.canonicalSop(tb, r.vars))).ast).equal, src + ' canon')
    assert(L.equivalent(r.ast, P(L.fmt(L.canonicalPos(tb, r.vars), 'sym', true)).ast).equal, src + ' canon pos')
  }
  // dialects
  assert.strictEqual(L.fmt(P('A & !B').ast, 'verilog'), 'A & ~B')
  assert.strictEqual(L.fmt(P('A -> B').ast, 'js'), '!A || B')
  assert.strictEqual(L.fmt(P('A ^ B').ast, 'js'), 'A !== B')
  // the JS dialect really evaluates the same as the table
  for (const src of ['A ^ B | C', 'A -> (B <-> C)', '!(A NAND B) NOR C']) {
    const r = P(src)
    const f = new Function(...r.vars, 'return ' + L.fmt(r.ast, 'js'))
    const tb = L.truthTable(r.ast, r.vars)
    for (let m = 0; m < tb.length; m++) assert.strictEqual(f(...L.rowBits(m, r.vars.length).map(Boolean)) ? 1 : 0, tb[m], src)
  }
  // netlist and circuit
  const nl = L.netlist(mn.sopQ.cover, ['A', 'B', 'C', 'D'])
  assert(nl.includes('OR(') && nl.includes('AND(') && nl.includes('NOT('))
  const cc = L.circuit(mn.sopQ.cover, ['A', 'B', 'C', 'D'])
  assert(cc.width > 100 && cc.height > 100 && cc.gates.filter((g) => g.kind === 'OR').length === 1)
  assert.strictEqual(cc.gates.filter((g) => g.kind === 'AND').length, 3)
  assert.strictEqual(L.circuit([], ['A']).gates.length, 0)
  assert.strictEqual(L.netlist([{ bits: 1, mask: 0 }], ['A']), 'F = A')
}

// ---- automata
{
  const life = A.parseRule('B3/S23')
  const mk = (w, h, rle, ox = 0, oy = 0) => { const g = new Uint8Array(w * h); const r = A.parseRle(rle); assert(!r.error, r.error); A.placeCentered(g, w, h, r, ox, oy); return g }
  const cellsOf = (g, w) => { const o = []; g.forEach((v, i) => v === 1 && o.push([i % w, Math.floor(i / w)])); return o.sort((a, b) => a[1] - b[1] || a[0] - b[0]) }
  const same = (a, b) => assert.deepStrictEqual([...a], [...b])
  // rule parser
  assert.strictEqual(life.birth, 1 << 3); assert.strictEqual(life.survive, (1 << 2) | (1 << 3))
  assert.strictEqual(A.ruleString(A.parseRule('B36/S23')), 'B36/S23')
  assert.strictEqual(A.ruleString(A.parseRule('b2/s')), 'B2/S')
  assert.deepStrictEqual(A.parseRule('23/3'), A.parseRule('B3/S23'))
  assert(A.parseRule('B9/S1').error && A.parseRule('hello').error)
  assert(A.parseRule('Brain').brain)
  // block still, blinker period 2, toroidal and bounded
  const block = new Uint8Array(36); [[2, 2], [3, 2], [2, 3], [3, 3]].forEach(([x, y]) => (block[y * 6 + x] = 1))
  same(A.stepLife(block, 6, 6, life, true), block)
  same(A.stepLife(block, 6, 6, life, false), block)
  const bl = mk(7, 7, '3o!')
  const bl1 = A.stepLife(bl, 7, 7, life, true)
  assert.notDeepStrictEqual([...bl1], [...bl])
  assert.deepStrictEqual(cellsOf(bl1, 7), [[3, 2], [3, 3], [3, 4]])
  same(A.stepLife(bl1, 7, 7, life, true), bl)
  // glider moves (+1,+1) every 4 generations, population 5 constant
  let g = mk(20, 20, 'bob$2bo$3o!')
  const g0 = cellsOf(g, 20)
  for (let i = 0; i < 4; i++) { g = A.stepLife(g, 20, 20, life, true); assert.strictEqual(A.population(g), 5) }
  assert.deepStrictEqual(cellsOf(g, 20), g0.map(([x, y]) => [x + 1, y + 1]))
  // wrap: after 4*20 gens the glider is back where it started on a 20x20 torus
  for (let i = 0; i < 76; i++) g = A.stepLife(g, 20, 20, life, true)
  assert.deepStrictEqual(cellsOf(g, 20), g0)
  // spaceship (LWSS) moves 2 cells every 4 generations: period 4, displacement (2,0)... in RLE orientation it moves left/right
  let sh = mk(30, 16, 'bo2bo$o4b$o3bo$4o!')
  const s0 = cellsOf(sh, 30)
  for (let i = 0; i < 4; i++) sh = A.stepLife(sh, 30, 16, life, true)
  const s4 = cellsOf(sh, 30)
  assert.strictEqual(s4.length, 9)
  const dx = s4[0][0] - s0[0][0]
  assert(Math.abs(dx) === 2 && s4.every(([x, y], i) => x - s0[i][0] === dx && y === s0[i][1]))
  // pulsar: 48 cells, period 3
  const pu = mk(21, 21, A.PATTERNS.find((p) => p.id === 'pulsar').rle)
  assert.strictEqual(A.population(pu), 48)
  let q = pu
  for (let i = 0; i < 3; i++) q = A.stepLife(q, 21, 21, life, false)
  same(q, pu)
  assert.notDeepStrictEqual([...A.stepLife(pu, 21, 21, life, false)], [...pu])
  // Gosper gun: 36 cells, after 30 generations it has made one glider: 41 cells
  let gun = mk(80, 50, A.PATTERNS.find((p) => p.id === 'gun').rle, -20, -10)
  assert.strictEqual(A.population(gun), 36)
  for (let i = 0; i < 30; i++) gun = A.stepLife(gun, 80, 50, life, false)
  assert.strictEqual(A.population(gun), 41)
  for (let i = 0; i < 30; i++) gun = A.stepLife(gun, 80, 50, life, false)
  assert.strictEqual(A.population(gun), 46)
  // R-pentomino: 5 cells; known population after 1 generation = 6
  let rp = mk(60, 60, A.PATTERNS.find((p) => p.id === 'rpent').rle)
  assert.strictEqual(A.population(rp), 5)
  rp = A.stepLife(rp, 60, 60, life, false)
  assert.strictEqual(A.population(rp), 6)
  // acorn has 7 cells
  assert.strictEqual(A.population(mk(40, 40, A.PATTERNS.find((p) => p.id === 'acorn').rle)), 7)
  // other rules: Seeds (B2/S) - two adjacent cells both die and four are born
  const seeds = A.parseRule('B2/S')
  const sd = new Uint8Array(25); sd[2 * 5 + 1] = 1; sd[2 * 5 + 2] = 1
  const sd1 = A.stepLife(sd, 5, 5, seeds, false)
  assert.deepStrictEqual(cellsOf(sd1, 5), [[1, 1], [2, 1], [1, 3], [2, 3]]) // born where exactly 2 neighbours live
  assert.strictEqual(sd1[2 * 5 + 1], 0); assert.strictEqual(sd1[2 * 5 + 2], 0) // seeds never survive
  // Brian's Brain cycle: on -> dying -> off
  const br = A.parseRule('Brain')
  const bb = new Uint8Array(25); bb[12] = 1
  const b1 = A.stepLife(bb, 5, 5, br, false); assert.strictEqual(b1[12], 2)
  const b2 = A.stepLife(b1, 5, 5, br, false); assert.strictEqual(b2[12], 0)
  // torus wrap vs bounded differ at the edge: blinker on an edge of a bounded 5x5 dies out differently
  const edge = new Uint8Array(25); edge[0] = 1; edge[1] = 1; edge[2] = 1
  assert.notDeepStrictEqual([...A.stepLife(edge, 5, 5, life, true)], [...A.stepLife(edge, 5, 5, life, false)])
  // RLE round trip
  for (const p of A.PATTERNS) {
    const r = A.parseRle(p.rle)
    const gg = new Uint8Array(64 * 64); A.placeCentered(gg, 64, 64, r)
    const text = A.toRle(gg, 64, 64)
    const r2 = A.parseRle(text)
    assert.strictEqual(r2.cells.length, r.cells.length, p.id)
    assert.deepStrictEqual(r2.cells.map((c) => c.join()).sort(), r.cells.map((c) => c.join()).sort(), p.id)
    assert.strictEqual(r2.rule, 'B3/S23')
  }
  assert(A.parseRle('b$$q!').error)
  assert(A.parseRle('').error)
  assert.strictEqual(A.parseRle('#C hi\nx = 3, y = 3, rule = B36/S23\nbob$2bo$3o!').rule, 'B36/S23')
  assert.strictEqual(A.toRle(new Uint8Array(9), 3, 3).endsWith('!'), true)
  // seeded random fill is reproducible and near the requested density
  const rf = A.randomFill(100, 100, 0.3, 5)
  assert.deepStrictEqual([...rf], [...A.randomFill(100, 100, 0.3, 5)])
  assert(Math.abs(A.population(rf) / 10000 - 0.3) < 0.02)
  // Wolfram: rule 90 builds Sierpinski rows; row 3 = c-3, c-1, c+1, c+3
  const w = 31, c = 15
  const r90 = A.wolfram(90, w, 8, 'single')
  const on = (row) => [...row].map((v, i) => (v ? i - c : null)).filter((v) => v !== null)
  assert.deepStrictEqual(on(r90[0]), [0]); assert.deepStrictEqual(on(r90[1]), [-1, 1])
  assert.deepStrictEqual(on(r90[2]), [-2, 2]); assert.deepStrictEqual(on(r90[3]), [-3, -1, 1, 3])
  assert.deepStrictEqual(on(r90[4]), [-4, 4])
  assert.deepStrictEqual(on(r90[7]), [-7, -5, -3, -1, 1, 3, 5, 7])
  // rule 110 hand values: row1 {c-1,c}, row2 {c-2,c-1,c}, row3 {c-3,c-2,c}
  const r110 = A.wolfram(110, w, 5, 'single')
  assert.deepStrictEqual(on(r110[1]), [-1, 0]); assert.deepStrictEqual(on(r110[2]), [-2, -1, 0]); assert.deepStrictEqual(on(r110[3]), [-3, -2, 0])
  // rule 30: row1 {c-1,c,c+1}, row2 {c-2,c-1,c,c+3?}: 30 = 00011110. 001->1,010->1,011->1,100->1; row2: c-2:001->1, c-1:011->1, c:111->0, c+1:110->0, c+2:100->1
  const r30 = A.wolfram(30, w, 3, 'single')
  assert.deepStrictEqual(on(r30[1]), [-1, 0, 1]); assert.deepStrictEqual(on(r30[2]), [-2, -1, 2])
  // rule 0 kills, rule 255 fills, rule 184 conserves cell count on a ring
  assert.strictEqual(A.wolfram(0, 9, 2, 'single')[1].reduce((a, b) => a + b, 0), 0)
  assert.strictEqual(A.wolfram(255, 9, 2, 'single')[1].reduce((a, b) => a + b, 0), 9)
  const tr = A.wolfram(184, 40, 30, 'random', 3)
  const cnt = (r) => r.reduce((a, b) => a + b, 0)
  tr.forEach((r) => assert.strictEqual(cnt(r), cnt(tr[0])))
  assert.deepStrictEqual(A.ruleTable(30).map((x) => x.out), [0, 0, 0, 1, 1, 1, 1, 0])
  assert.deepStrictEqual(A.ruleTable(30).map((x) => x.pattern)[0], '111')
  assert.deepStrictEqual([...A.wolfram(30, 20, 5, 'random', 9).at(-1)], [...A.wolfram(30, 20, 5, 'random', 9).at(-1)])
}

console.log('OK')
