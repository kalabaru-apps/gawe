// Queueing formulas. Rates are per ONE time unit (the caller converts); times come back in that same unit. Pure logic.

export type Model = 'mm1' | 'mmc' | 'mmck' | 'mm1k' | 'mg1' | 'erlangb'
export type RateUnit = 'sec' | 'min' | 'hour'
export const UNIT_SECONDS: Record<RateUnit, number> = { sec: 1, min: 60, hour: 3600 }

/** per-unit rate -> per-second */
export const ratePerSec = (v: number, u: RateUnit) => v / UNIT_SECONDS[u]

export interface Params { lambda: number; mu: number; c: number; K: number; cv: number }

export interface Metrics {
  model: Model
  stable: boolean
  /** why the numbers are missing, in plain words */
  warning?: string
  a: number // offered load in Erlangs, lambda/mu
  rho: number // utilisation per server (carried load / servers for finite models)
  pWait: number
  pBlock: number
  Lq: number
  L: number
  Wq: number
  W: number
  lambdaEff: number
  /** P(n in system) for n = 0..dist.length-1 (empty when the model has no simple distribution) */
  dist: number[]
  /** true when dist stops before the tail is negligible */
  distTruncated: boolean
}

const NaNs = (model: Model, a: number, warning: string): Metrics => ({
  model, stable: false, warning, a, rho: a, pWait: NaN, pBlock: NaN, Lq: NaN, L: NaN, Wq: NaN, W: NaN, lambdaEff: NaN, dist: [], distTruncated: false,
})

/** Erlang B by the stable recursion B(k) = aB(k-1) / (k + aB(k-1)). */
export function erlangB(a: number, c: number): number {
  let b = 1
  for (let k = 1; k <= c; k++) b = (a * b) / (k + a * b)
  return b
}

/** Erlang C: probability an arrival has to wait in M/M/c (needs a < c). */
export function erlangC(a: number, c: number): number {
  if (!(a < c)) return 1
  const b = erlangB(a, c)
  const rho = a / c
  return b / (1 - rho * (1 - b))
}

/** Log of a^n / n! */
const logTerm = (a: number, n: number) => {
  let s = n * Math.log(a)
  for (let k = 2; k <= n; k++) s -= Math.log(k)
  return s
}

function logSumExp(xs: number[]) {
  const m = Math.max(...xs)
  return m + Math.log(xs.reduce((s, x) => s + Math.exp(x - m), 0))
}

/** M/M/c state probabilities p_0.. up to nmax, in log space so large c and a do not overflow. */
function mmcDist(a: number, c: number, nmax: number): number[] {
  const rho = a / c
  const lw: number[] = []
  let lt = 0 // log a^n/n!
  for (let n = 0; n <= nmax; n++) {
    if (n > 0) lt += Math.log(a) - Math.log(n)
    // for n > c: a^n/(c! c^(n-c)) = (a^c/c!) rho^(n-c)
    lw.push(n <= c ? lt : logTerm(a, c) + (n - c) * Math.log(rho))
  }
  const head: number[] = []
  for (let n = 0; n < c; n++) head.push(lw[n] ?? logTerm(a, n))
  const lz = logSumExp([...head, logTerm(a, c) - Math.log(1 - rho)])
  return lw.map((w) => Math.exp(w - lz))
}

function finiteDist(a: number, c: number, K: number): number[] {
  const lw: number[] = []
  let lt = 0
  for (let n = 0; n <= K; n++) {
    if (n > 0) lt += Math.log(a) - Math.log(n)
    lw.push(n <= c ? lt : logTerm(a, c) + (n - c) * Math.log(a / c))
  }
  const lz = logSumExp(lw)
  return lw.map((w) => Math.exp(w - lz))
}

export function compute(model: Model, p: Params): Metrics {
  const { lambda, mu } = p
  const c = Math.max(1, Math.round(p.c))
  if (!(lambda > 0) || !(mu > 0)) return NaNs(model, NaN, 'Arrival rate and service rate must both be above zero.')
  const a = lambda / mu

  if (model === 'mm1' || model === 'mmc' || model === 'mg1') {
    const servers = model === 'mmc' ? c : 1
    const rho = a / servers
    if (!(rho < 1)) {
      return NaNs(model, a, `Not stable: utilisation is ${(rho * 100).toFixed(1)}% (it must be below 100%). The queue grows without limit, so averages do not exist. Add servers, slow arrivals, or speed up service.`)
    }
    if (model === 'mg1') {
      const Lq = (rho * rho * (1 + p.cv * p.cv)) / (2 * (1 - rho))
      const Wq = Lq / lambda
      const W = Wq + 1 / mu
      return { model, stable: true, a, rho, pWait: rho, pBlock: 0, Lq, L: lambda * W, Wq, W, lambdaEff: lambda, dist: [], distTruncated: false }
    }
    const pWait = erlangC(a, servers)
    const Lq = (pWait * rho) / (1 - rho)
    const Wq = Lq / lambda
    const W = Wq + 1 / mu
    const L = Lq + a
    // plot until the tail is below 1e-4 or 60 states, whichever first
    const nmax = Math.min(400, Math.max(12, servers + Math.ceil(14 / -Math.log(rho))))
    let dist = mmcDist(a, servers, nmax)
    let end = dist.length
    for (let n = servers; n < dist.length; n++) if (dist[n] < 1e-4 && n > L) { end = n + 1; break }
    const cut = Math.min(end, 80)
    dist = dist.slice(0, cut)
    return { model, stable: true, a, rho, pWait, pBlock: 0, Lq, L, Wq, W, lambdaEff: lambda, dist, distTruncated: cut < nmax + 1 }
  }

  if (model === 'erlangb') {
    const B = erlangB(a, c)
    const carried = a * (1 - B)
    const dist = finiteDist(a, c, c)
    return { model, stable: true, a, rho: carried / c, pWait: 0, pBlock: B, Lq: 0, L: carried, Wq: 0, W: 1 / mu, lambdaEff: lambda * (1 - B), dist, distTruncated: false }
  }

  // M/M/c/K and M/M/1/K (K = total capacity including those in service)
  const servers = model === 'mm1k' ? 1 : c
  const K = Math.max(servers, Math.round(p.K))
  const dist = finiteDist(a, servers, K)
  const pBlock = dist[K]
  const lambdaEff = lambda * (1 - pBlock)
  let L = 0
  let Lq = 0
  let busy = 0
  for (let n = 0; n <= K; n++) { L += n * dist[n]; if (n > servers) Lq += (n - servers) * dist[n]; busy += Math.min(n, servers) * dist[n] }
  // an admitted arrival waits if it finds all servers busy
  let waitMass = 0
  for (let n = servers; n < K; n++) waitMass += dist[n]
  const pWait = 1 - pBlock > 0 ? waitMass / (1 - pBlock) : 0
  return { model, stable: true, a, rho: busy / servers, pWait, pBlock, Lq, L, Wq: Lq / lambdaEff, W: L / lambdaEff, lambdaEff, dist, distTruncated: false }
}

/** P(answered within T) in M/M/c, T in the same time unit as 1/mu. */
export function serviceLevel(lambda: number, mu: number, c: number, T: number): number {
  const a = lambda / mu
  if (!(a < c)) return 0
  const C = erlangC(a, c)
  return 1 - C * Math.exp(-(c * mu - lambda) * T)
}

export interface StaffRow { c: number; rho: number; pWait: number; asa: number; sl: number; W: number }

export function staffingTable(lambda: number, mu: number, T: number, from: number, rows: number): StaffRow[] {
  const out: StaffRow[] = []
  const a = lambda / mu
  for (let c = Math.max(1, from); out.length < rows; c++) {
    if (c > a) {
      const pWait = erlangC(a, c)
      const Wq = (pWait / (c * mu - lambda))
      out.push({ c, rho: a / c, pWait, asa: Wq, sl: serviceLevel(lambda, mu, c, T), W: Wq + 1 / mu })
    } else out.push({ c, rho: a / c, pWait: NaN, asa: NaN, sl: 0, W: NaN })
  }
  return out
}

/** Smallest c with P(wait) <= target (target in 0..1). null if above the search cap. */
export function minServersPWait(lambda: number, mu: number, target: number, cap = 5000): number | null {
  const a = lambda / mu
  if (!(a > 0)) return null
  for (let c = Math.max(1, Math.floor(a) + 1); c <= cap; c++) if (erlangC(a, c) <= target) return c
  return null
}

/** Smallest c with P(answered within T) >= target. */
export function minServersServiceLevel(lambda: number, mu: number, T: number, target: number, cap = 5000): number | null {
  const a = lambda / mu
  if (!(a > 0)) return null
  for (let c = Math.max(1, Math.floor(a) + 1); c <= cap; c++) if (serviceLevel(lambda, mu, c, T) >= target) return c
  return null
}

/** Smallest c with Erlang-B blocking <= target. */
export function minServersBlocking(a: number, target: number, cap = 5000): number | null {
  for (let c = 1; c <= cap; c++) if (erlangB(a, c) <= target) return c
  return null
}

export interface Preset { id: string; label: string; model: Model; lambda: number; lUnit: RateUnit; service: number; sUnit: RateUnit; sMode: 'rate' | 'time'; c: number; K: number; cv: number; note: string }

export const PRESETS: Preset[] = [
  { id: 'call', label: 'Call centre', model: 'mmc', lambda: 120, lUnit: 'hour', service: 5, sUnit: 'min', sMode: 'time', c: 12, K: 30, cv: 1, note: '120 calls per hour, 5 minutes per call, 12 agents.' },
  { id: 'coffee', label: 'Coffee shop', model: 'mmc', lambda: 1, lUnit: 'min', service: 1.5, sUnit: 'min', sMode: 'time', c: 2, K: 12, cv: 1, note: 'One customer per minute, 1.5 minutes each, 2 baristas.' },
  { id: 'atm', label: 'ATM', model: 'mg1', lambda: 20, lUnit: 'hour', service: 2, sUnit: 'min', sMode: 'time', c: 1, K: 8, cv: 0.5, note: 'One machine, transaction times fairly regular (CV 0.5).' },
  { id: 'textbook', label: 'M/M/1 lambda 2, mu 3', model: 'mm1', lambda: 2, lUnit: 'min', service: 3, sUnit: 'min', sMode: 'rate', c: 1, K: 10, cv: 1, note: 'rho = 2/3, L = 2, W = 1 minute.' },
  { id: 'trunk', label: 'Phone trunk (Erlang B)', model: 'erlangb', lambda: 5, lUnit: 'min', service: 1, sUnit: 'min', sMode: 'rate', c: 5, K: 5, cv: 1, note: '5 Erlangs offered to 5 lines, calls blocked when all busy.' },
]
