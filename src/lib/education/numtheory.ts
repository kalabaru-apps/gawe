// Number theory on BigInt. Pure logic, no DOM. (No bigint literals: tsconfig target is ES2017.)

export const Z = BigInt(0)
export const ONE = BigInt(1)
export const TWO = BigInt(2)
const B = (n: number) => BigInt(n)

export const MAX_DIGITS = 300

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Parse a big integer typed by a person. Strips commas, underscores and spaces. */
export function parseBig(s: string): { ok: true; value: bigint } | { ok: false; error: string } {
  const t = s.replace(/[,_\s]/g, '')
  if (!t) return { ok: false, error: 'Type a whole number.' }
  if (!/^[+-]?\d+$/.test(t)) return { ok: false, error: 'Only digits are allowed (a leading minus is fine). "' + s.trim().slice(0, 20) + '" is not a whole number.' }
  if (t.replace(/^[+-]/, '').length > MAX_DIGITS) return { ok: false, error: `Too long: at most ${MAX_DIGITS} digits.` }
  return { ok: true, value: BigInt(t) }
}

export const abs = (a: bigint) => (a < Z ? -a : a)

export function gcd(a: bigint, b: bigint): bigint {
  a = abs(a); b = abs(b)
  while (b !== Z) { const t = a % b; a = b; b = t }
  return a
}

export function lcm(a: bigint, b: bigint): bigint {
  if (a === Z || b === Z) return Z
  return abs(a / gcd(a, b) * b)
}

/** floor division and non-negative modulus */
export function mod(a: bigint, m: bigint): bigint {
  const r = a % m
  return r < Z ? r + m : r
}

export interface EuclidRow { q: bigint | null; r: bigint; s: bigint; t: bigint }

/** Extended Euclid with the full division table. Rows satisfy r = a*s + b*t. */
export function extGcd(a: bigint, b: bigint): { g: bigint; x: bigint; y: bigint; rows: EuclidRow[] } {
  const rows: EuclidRow[] = [
    { q: null, r: a, s: ONE, t: Z },
    { q: null, r: b, s: Z, t: ONE },
  ]
  let [r0, r1, s0, s1, t0, t1] = [a, b, ONE, Z, Z, ONE]
  while (r1 !== Z) {
    const q = r0 / r1
    ;[r0, r1] = [r1, r0 - q * r1]
    ;[s0, s1] = [s1, s0 - q * s1]
    ;[t0, t1] = [t1, t0 - q * t1]
    rows.push({ q, r: r1, s: s1, t: t1 })
  }
  // r0 is the gcd (sign follows inputs); normalise to non-negative
  if (r0 < Z) { r0 = -r0; s0 = -s0; t0 = -t0 }
  return { g: r0, x: s0, y: t0, rows }
}

export function modPow(base: bigint, exp: bigint, m: bigint): bigint {
  if (m === ONE) return Z
  let r = ONE
  let b = mod(base, m)
  let e = exp
  while (e > Z) {
    if ((e & ONE) === ONE) r = (r * b) % m
    e >>= ONE
    b = (b * b) % m
  }
  return r
}

export function modInv(a: bigint, m: bigint): bigint | null {
  if (m <= Z) return null
  const { g, x } = extGcd(mod(a, m), m)
  if (g !== ONE) return null
  return mod(x, m)
}

export function isqrt(n: bigint): bigint {
  if (n < Z) throw new Error('negative')
  if (n < B(2)) return n
  let x = BigInt(1) << BigInt(Math.ceil(n.toString(2).length / 2))
  for (;;) {
    const y = (x + n / x) >> ONE
    if (y >= x) return x
    x = y
  }
}

const SMALL_PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97]
const DET_LIMIT = BigInt('3317044064679887385961981') // first 13 primes as bases are exact below this

function millerRabinRound(n: bigint, a: bigint, d: bigint, s: number): boolean {
  let x = modPow(a, d, n)
  if (x === ONE || x === n - ONE) return true
  for (let i = 1; i < s; i++) {
    x = (x * x) % n
    if (x === n - ONE) return true
    if (x === ONE) return false
  }
  return false
}

export interface PrimeVerdict { prime: boolean; deterministic: boolean }

/** Deterministic below ~3.3e24 (13 fixed bases); above, 40 seeded random bases (error < 4^-40). */
export function isPrime(n: bigint): PrimeVerdict {
  if (n < B(2)) return { prime: false, deterministic: true }
  for (const p of SMALL_PRIMES) {
    const bp = B(p)
    if (n === bp) return { prime: true, deterministic: true }
    if (n % bp === Z) return { prime: false, deterministic: true }
  }
  let d = n - ONE
  let s = 0
  while ((d & ONE) === Z) { d >>= ONE; s++ }
  if (n < DET_LIMIT) {
    for (const p of SMALL_PRIMES.slice(0, 13)) if (!millerRabinRound(n, B(p), d, s)) return { prime: false, deterministic: true }
    return { prime: true, deterministic: true }
  }
  const rnd = mulberry32(12345)
  const digits = n.toString().length
  for (let i = 0; i < 40; i++) {
    // random base in [2, n-2] built from random decimal digits
    let str = ''
    for (let k = 0; k < digits + 2; k++) str += Math.floor(rnd() * 10)
    const a = (BigInt(str) % (n - B(3))) + TWO
    if (!millerRabinRound(n, a, d, s)) return { prime: false, deterministic: false }
  }
  return { prime: true, deterministic: false }
}

export interface FactorResult {
  /** prime (or probable prime) -> exponent, ascending */
  factors: { p: bigint; e: number }[]
  /** composite pieces we gave up on (empty when complete) */
  remaining: bigint[]
  complete: boolean
  /** true if every prime factor was proven (not just probable) */
  proven: boolean
}

function brent(n: bigint, c: bigint, budget: { iters: number; deadline: number }): bigint | null {
  let y = TWO
  let r = 1
  let q = ONE
  let g = ONE
  let x = ONE
  let ys = ONE
  const m = 128
  do {
    x = y
    for (let i = 0; i < r; i++) y = (y * y + c) % n
    let k = 0
    do {
      ys = y
      const lim = Math.min(m, r - k)
      for (let i = 0; i < lim; i++) {
        y = (y * y + c) % n
        q = (q * abs(x - y)) % n
      }
      g = gcd(q, n)
      k += m
      budget.iters -= lim
      if (budget.iters <= 0 || Date.now() > budget.deadline) return null
    } while (k < r && g === ONE)
    r *= 2
  } while (g === ONE)
  if (g === n) {
    do {
      ys = (ys * ys + c) % n
      g = gcd(abs(x - ys), n)
    } while (g === ONE)
  }
  return g === n ? null : g
}

/**
 * Factor n >= 1. Trial division by small primes, then Pollard-Brent rho.
 * ponytail: rho finds factors up to ~25 digits fast; a 40+ digit prime factor can exceed the budget, add ECM/SIQS when needed.
 */
export function factorize(n: bigint, opts: { maxIters?: number; ms?: number } = {}): FactorResult {
  const budget = { iters: opts.maxIters ?? 4_000_000, deadline: Date.now() + (opts.ms ?? 4000) }
  const map = new Map<string, { p: bigint; e: number }>()
  const remaining: bigint[] = []
  let proven = true
  const add = (p: bigint, e = 1) => {
    const k = p.toString()
    const cur = map.get(k)
    if (cur) cur.e += e
    else map.set(k, { p, e })
  }
  if (n < ONE) return { factors: [], remaining: [], complete: n === ONE, proven: true }
  let m = n
  for (let p = 2; p < 2000; p += p === 2 ? 1 : 2) {
    const bp = B(p)
    if (bp * bp > m) break
    while (m % bp === Z) { add(bp); m /= bp }
  }
  const stack: bigint[] = m > ONE ? [m] : []
  while (stack.length) {
    const v = stack.pop() as bigint
    if (v === ONE) continue
    const pv = isPrime(v)
    if (pv.prime) { add(v); if (!pv.deterministic) proven = false; continue }
    const r = isqrt(v)
    if (r * r === v) { stack.push(r, r); continue }
    let d: bigint | null = null
    for (let c = 1; c < 40 && d === null; c++) {
      d = brent(v, B(c), budget)
      if (budget.iters <= 0 || Date.now() > budget.deadline) break
    }
    if (d === null) { remaining.push(v); continue }
    stack.push(d, v / d)
  }
  const factors = [...map.values()].sort((a, b) => (a.p < b.p ? -1 : a.p > b.p ? 1 : 0))
  remaining.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  return { factors, remaining, complete: remaining.length === 0, proven }
}

export function factorString(f: { p: bigint; e: number }[], times = ' x '): string {
  return f.map(({ p, e }) => (e > 1 ? `${p}^${e}` : `${p}`)).join(times)
}

export interface Arithmetic { divisorCount: bigint; sigma: bigint; phi: bigint; mobius: number }

/** Needs a complete factorisation. */
export function arithmetic(n: bigint, f: { p: bigint; e: number }[]): Arithmetic {
  let divisorCount = ONE
  let sigma = ONE
  let phi = ONE
  let mobius = 1
  for (const { p, e } of f) {
    divisorCount *= B(e + 1)
    let term = ONE
    let pw = ONE
    for (let i = 0; i < e; i++) { pw *= p; term += pw }
    sigma *= term
    phi *= (p - ONE) * (e > 1 ? p ** B(e - 1) : ONE)
    if (e > 1) mobius = 0
    else if (mobius !== 0) mobius = -mobius
  }
  if (n === ONE) return { divisorCount: ONE, sigma: ONE, phi: ONE, mobius: 1 }
  return { divisorCount, sigma, phi, mobius }
}

export function isPerfect(n: bigint, a: Arithmetic): boolean {
  return n > ONE && a.sigma === TWO * n
}

export function nextPrime(n: bigint, limit = 200000): bigint | null {
  let c = n < TWO ? TWO : n + ONE
  if (c > TWO && (c & ONE) === Z) c += ONE
  for (let i = 0; i < limit; i++, c += c === TWO ? ONE : TWO) {
    if (isPrime(c).prime) return c
  }
  return null
}

export function prevPrime(n: bigint, limit = 200000): bigint | null {
  if (n <= TWO) return null
  let c = n - ONE
  if (c > TWO && (c & ONE) === Z) c -= ONE
  for (let i = 0; i < limit && c >= TWO; i++, c -= c <= B(3) ? ONE : TWO) {
    if (isPrime(c).prime) return c
  }
  return null
}

/** Divisors from a full factorisation, ascending. Caller must cap divisorCount. */
export function divisors(f: { p: bigint; e: number }[]): bigint[] {
  let ds = [ONE]
  for (const { p, e } of f) {
    const next: bigint[] = []
    let pw = ONE
    for (let i = 0; i <= e; i++) { for (const d of ds) next.push(d * pw); pw *= p }
    ds = next
  }
  return ds.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

// ---- GCD / LCM of a list
export function gcdList(xs: bigint[]): { g: bigint; l: bigint; bezout: bigint[]; steps: { a: bigint; b: bigint; g: bigint; x: bigint; y: bigint; rows: EuclidRow[] }[] } {
  // Bezout for a list: fold left, g_k = g_{k-1}*u + a_k*v, coefficients multiply through.
  let g = abs(xs[0])
  let coef = [xs[0] < Z ? -ONE : ONE]
  let l = abs(xs[0])
  const steps: { a: bigint; b: bigint; g: bigint; x: bigint; y: bigint; rows: EuclidRow[] }[] = []
  for (let i = 1; i < xs.length; i++) {
    const e = extGcd(g, xs[i])
    steps.push({ a: g, b: xs[i], g: e.g, x: e.x, y: e.y, rows: e.rows })
    coef = coef.map((c) => c * e.x)
    coef.push(e.y)
    g = e.g
    l = lcm(l, xs[i])
  }
  return { g, l, bezout: coef, steps }
}

// ---- Discrete log (brute force, bounded)
export function discreteLog(g: bigint, h: bigint, m: bigint, cap = 3_000_000): bigint | null | 'cap' {
  if (m <= ONE) return null
  const target = mod(h, m)
  let cur = ONE % m
  const base = mod(g, m)
  const limit = m < B(cap) ? Number(m) : cap
  for (let k = 0; k < limit; k++) {
    if (cur === target) return B(k)
    cur = (cur * base) % m
  }
  return m < B(cap) ? null : 'cap'
}

// ---- Chinese remainder theorem
export interface CrtStep { text: string; x: bigint; m: bigint }
export interface CrtResult { ok: boolean; x: bigint; m: bigint; steps: CrtStep[]; error?: string }

/** Solve x = a_i (mod m_i) pairwise; moduli need not be coprime. */
export function crt(cons: { a: bigint; m: bigint }[]): CrtResult {
  const steps: CrtStep[] = []
  if (cons.length === 0) return { ok: false, x: Z, m: ONE, steps, error: 'Add at least one congruence.' }
  for (const c of cons) if (c.m <= Z) return { ok: false, x: Z, m: ONE, steps, error: 'Every modulus must be positive.' }
  let x = mod(cons[0].a, cons[0].m)
  let m = cons[0].m
  steps.push({ text: `Start: x = ${x} (mod ${m})`, x, m })
  for (let i = 1; i < cons.length; i++) {
    const { a, m: mi } = cons[i]
    const ai = mod(a, mi)
    const e = extGcd(m, mi)
    const diff = ai - x
    if (diff % e.g !== Z) {
      return { ok: false, x, m, steps, error: `No solution: x = ${x} (mod ${m}) and x = ${ai} (mod ${mi}) disagree, because gcd(${m}, ${mi}) = ${e.g} does not divide ${abs(diff)}.` }
    }
    const lc = m / e.g * mi
    // x + m*k = ai (mod mi) => k = (diff/g) * inv(m/g) mod (mi/g)
    const mg = mi / e.g
    const k = mg === ONE ? Z : mod((diff / e.g) * mod(e.x, mg), mg)
    x = mod(x + m * k, lc)
    steps.push({ text: `Merge with x = ${ai} (mod ${mi}): gcd(${m}, ${mi}) = ${e.g}, k = ${k}, x = ${x} (mod ${lc})`, x, m: lc })
    m = lc
  }
  return { ok: true, x, m, steps }
}

// ---- Sequences
/** [F(n), F(n+1)] by fast doubling. */
export function fibPair(n: bigint): [bigint, bigint] {
  if (n === Z) return [Z, ONE]
  const [a, b] = fibPair(n >> ONE)
  const c = a * (TWO * b - a)
  const d = a * a + b * b
  return (n & ONE) === Z ? [c, d] : [d, c + d]
}
export const fib = (n: bigint) => fibPair(n)[0]
export function lucas(n: bigint): bigint {
  if (n === Z) return TWO
  const [f, f1] = fibPair(n)
  return TWO * f1 - f // L(n) = 2F(n+1) - F(n)
}

export function sieve(n: number): Uint8Array {
  const s = new Uint8Array(n + 1).fill(1)
  s[0] = 0
  if (n >= 1) s[1] = 0
  for (let i = 2; i * i <= n; i++) if (s[i]) for (let j = i * i; j <= n; j += i) s[j] = 0
  return s
}

export function collatz(n: bigint, cap = 1_000_000): { steps: number; peak: bigint; capped: boolean } {
  let steps = 0
  let peak = n
  let v = n
  while (v !== ONE && steps < cap) {
    v = (v & ONE) === Z ? v >> ONE : v * B(3) + ONE
    if (v > peak) peak = v
    steps++
  }
  return { steps, peak, capped: v !== ONE }
}

/** sigma(k) - k for all k <= n (sum of proper divisors). */
export function properDivisorSums(n: number): Float64Array {
  const s = new Float64Array(n + 1)
  for (let i = 1; i <= n / 2; i++) for (let j = i * 2; j <= n; j += i) s[j] += i
  return s
}

export function perfectUpTo(n: number): number[] {
  const s = properDivisorSums(n)
  const out: number[] = []
  for (let k = 2; k <= n; k++) if (s[k] === k) out.push(k)
  return out
}

export function amicableUpTo(n: number): [number, number][] {
  const s = properDivisorSums(n)
  const out: [number, number][] = []
  for (let a = 2; a <= n; a++) {
    const b = s[a]
    if (b > a && b <= n && s[b] === a) out.push([a, b])
  }
  return out
}
