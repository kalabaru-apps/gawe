/** K-Means (K-Means++ init), silhouette, elbow and PCA. Pure: no React, no DOM. */
import { mulberry32, parseNum } from './charts.ts'

export type Matrix = number[][]

/** Columns whose cells are (at least 90% of non-blank) numbers. */
export function numericColumns(headers: string[], rows: string[][]): number[] {
  const out: number[] = []
  headers.forEach((_, c) => {
    let nb = 0, ok = 0
    for (let i = 0; i < rows.length; i++) {
      const v = rows[i][c]
      if (!v) continue
      nb++
      if (parseNum(v) !== null) ok++
    }
    if (nb > 0 && ok / nb >= 0.9) out.push(c)
  })
  return out
}

/** Pull chosen columns as numbers. Rows with any missing value are dropped; `kept[i]` is the source row index of X[i]. */
export function extract(rows: string[][], cols: number[]): { X: Matrix; kept: number[]; dropped: number } {
  const X: Matrix = [], kept: number[] = []
  for (let i = 0; i < rows.length; i++) {
    const r: number[] = []
    let ok = true
    for (const c of cols) { const v = parseNum(rows[i][c]); if (v === null) { ok = false; break } r.push(v) }
    if (ok) { X.push(r); kept.push(i) }
  }
  return { X, kept, dropped: rows.length - X.length }
}

/** z-scores per column using the population standard deviation (constant columns become 0). */
export function standardize(X: Matrix): Matrix {
  const n = X.length, d = n ? X[0].length : 0
  const mean = new Array(d).fill(0), sd = new Array(d).fill(0)
  for (const r of X) for (let j = 0; j < d; j++) mean[j] += r[j] / n
  for (const r of X) for (let j = 0; j < d; j++) sd[j] += (r[j] - mean[j]) ** 2 / n
  for (let j = 0; j < d; j++) sd[j] = Math.sqrt(sd[j]) || 1
  return X.map((r) => r.map((v, j) => (v - mean[j]) / sd[j]))
}

const dist2 = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < a.length; i++) { const t = a[i] - b[i]; s += t * t } return s }

export interface KMeansResult { labels: number[]; centroids: Matrix; inertia: number; iterations: number; sizes: number[] }

function once(X: Matrix, k: number, rnd: () => number, maxIter: number): KMeansResult {
  const n = X.length, d = X[0].length
  // K-Means++: first centre uniformly, others with probability proportional to squared distance to nearest centre
  const cent: Matrix = [X[Math.floor(rnd() * n)].slice()]
  const dmin = X.map((p) => dist2(p, cent[0]))
  while (cent.length < k) {
    let tot = 0
    for (const v of dmin) tot += v
    let idx = 0
    if (tot > 0) { let t = rnd() * tot; for (idx = 0; idx < n - 1; idx++) { t -= dmin[idx]; if (t <= 0) break } } else idx = Math.floor(rnd() * n)
    const c = X[idx].slice()
    cent.push(c)
    for (let i = 0; i < n; i++) { const dd = dist2(X[i], c); if (dd < dmin[i]) dmin[i] = dd }
  }
  const labels = new Array<number>(n).fill(-1)
  let it = 0
  for (; it < maxIter; it++) {
    let changed = false
    for (let i = 0; i < n; i++) {
      let best = 0, bd = Infinity
      for (let c = 0; c < k; c++) { const dd = dist2(X[i], cent[c]); if (dd < bd) { bd = dd; best = c } }
      if (labels[i] !== best) { labels[i] = best; changed = true }
    }
    const sum: Matrix = Array.from({ length: k }, () => new Array(d).fill(0))
    const cnt = new Array(k).fill(0)
    for (let i = 0; i < n; i++) { cnt[labels[i]]++; for (let j = 0; j < d; j++) sum[labels[i]][j] += X[i][j] }
    for (let c = 0; c < k; c++) {
      if (cnt[c] === 0) {
        // empty cluster: move its centre to the point furthest from its own centre
        let far = 0, fd = -1
        for (let i = 0; i < n; i++) { const dd = dist2(X[i], cent[labels[i]]); if (dd > fd) { fd = dd; far = i } }
        cent[c] = X[far].slice(); changed = true
      } else cent[c] = sum[c].map((v) => v / cnt[c])
    }
    if (!changed) { it++; break }
  }
  let inertia = 0
  const sizes = new Array(k).fill(0)
  for (let i = 0; i < n; i++) {
    let best = 0, bd = Infinity
    for (let c = 0; c < k; c++) { const dd = dist2(X[i], cent[c]); if (dd < bd) { bd = dd; best = c } }
    labels[i] = best; inertia += bd; sizes[best]++
  }
  return { labels, centroids: cent, inertia, iterations: it, sizes }
}

/** K-Means with K-Means++ seeding, best of `restarts` runs. Same seed gives the same answer. */
export function kmeans(X: Matrix, k: number, opts: { seed?: number; maxIter?: number; restarts?: number } = {}): KMeansResult {
  const n = X.length
  if (!n) return { labels: [], centroids: [], inertia: 0, iterations: 0, sizes: [] }
  k = Math.max(1, Math.min(Math.floor(k), n))
  const rnd = mulberry32(opts.seed ?? 1)
  let best: KMeansResult | null = null
  for (let r = 0; r < (opts.restarts ?? 5); r++) {
    const res = once(X, k, rnd, opts.maxIter ?? 100)
    if (!best || res.inertia < best.inertia - 1e-12) best = res
  }
  return best as KMeansResult
}

/** Inertia for k = 1..kMax. Large inputs are thinned to ~5000 points first. */
export function elbow(X: Matrix, kMax: number, opts: { seed?: number } = {}): { k: number; inertia: number }[] {
  const step = Math.max(1, Math.ceil(X.length / 5000)) // ponytail: stride sample above 5000 rows, add chunked/worker runs when exact large-data elbows matter
  const S = step > 1 ? X.filter((_, i) => i % step === 0) : X
  const out: { k: number; inertia: number }[] = []
  for (let k = 1; k <= Math.min(kMax, S.length); k++) out.push({ k, inertia: kmeans(S, k, { seed: opts.seed, restarts: 3, maxIter: 60 }).inertia * (X.length / S.length) })
  return out
}

/** Mean silhouette in [-1, 1]. Null when k < 2. Uses at most `cap` evenly spaced points (O(cap^2)). */
export function silhouette(X: Matrix, labels: number[], cap = 1500): number | null {
  const k = labels.reduce((m, l) => Math.max(m, l + 1), 0)
  if (k < 2) return null
  const step = Math.max(1, Math.ceil(X.length / cap))
  const idx: number[] = []
  for (let i = 0; i < X.length; i += step) idx.push(i)
  const size = new Array(k).fill(0)
  for (const i of idx) size[labels[i]]++
  let total = 0
  for (const i of idx) {
    const sums = new Array(k).fill(0)
    for (const j of idx) if (j !== i) sums[labels[j]] += Math.sqrt(dist2(X[i], X[j]))
    const own = labels[i]
    if (size[own] <= 1) continue // singleton cluster scores 0
    const a = sums[own] / (size[own] - 1)
    let b = Infinity
    for (let c = 0; c < k; c++) if (c !== own && size[c] > 0) b = Math.min(b, sums[c] / size[c])
    const m = Math.max(a, b)
    total += m > 0 ? (b - a) / m : 0
  }
  return total / idx.length
}

/** Eigen-decomposition of a symmetric matrix by cyclic Jacobi rotations. Eigenvalues sorted high to low; vectors[i] pairs with values[i]. */
export function jacobiEigen(A: Matrix): { values: number[]; vectors: Matrix } {
  const n = A.length
  const a = A.map((r) => r.slice())
  const v: Matrix = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)))
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] ** 2
    if (off < 1e-22) break
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(a[p][q]) < 1e-300) continue
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q])
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
      const c = 1 / Math.sqrt(t * t + 1), s = t * c
      for (let k = 0; k < n; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq }
      for (let k = 0; k < n; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk }
      for (let k = 0; k < n; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq }
    }
  }
  const order = a.map((_, i) => i).sort((x, y) => a[y][y] - a[x][x])
  return { values: order.map((i) => a[i][i]), vectors: order.map((i) => v.map((r) => r[i])) }
}

export interface PcaResult { values: number[]; ratio: number[]; components: Matrix; mean: number[]; scores: Matrix }

/** PCA on the covariance matrix (n-1 divisor). Scores have all components. Each component's largest loading is made positive so output is stable. */
export function pca(X: Matrix): PcaResult {
  const n = X.length, d = n ? X[0].length : 0
  const mean = new Array(d).fill(0)
  for (const r of X) for (let j = 0; j < d; j++) mean[j] += r[j] / n
  const cov: Matrix = Array.from({ length: d }, () => new Array(d).fill(0))
  for (const r of X) for (let i = 0; i < d; i++) for (let j = i; j < d; j++) cov[i][j] += ((r[i] - mean[i]) * (r[j] - mean[j])) / Math.max(1, n - 1)
  for (let i = 0; i < d; i++) for (let j = 0; j < i; j++) cov[i][j] = cov[j][i]
  const { values, vectors } = jacobiEigen(cov)
  const vals = values.map((x) => Math.max(0, x))
  const tot = vals.reduce((a, b) => a + b, 0)
  const comps = vectors.map((vec) => {
    let big = 0
    vec.forEach((x, i) => { if (Math.abs(x) > Math.abs(vec[big])) big = i })
    return vec[big] < 0 ? vec.map((x) => -x) : vec
  })
  const scores = X.map((r) => comps.map((c) => c.reduce((s, w, j) => s + w * (r[j] - mean[j]), 0)))
  return { values: vals, ratio: vals.map((x) => (tot > 0 ? x / tot : 0)), components: comps, mean, scores }
}

/** Seeded demo data: three features (x, y, z) for blobs, two for moons and rings. */
export function generate(kind: 'blobs' | 'moons' | 'rings', n: number, seed: number): { headers: string[]; X: Matrix } {
  const rnd = mulberry32(seed)
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())
  const X: Matrix = []
  if (kind === 'blobs') {
    const C = [[0, 0], [8, 1], [4, 8]]
    for (let i = 0; i < n; i++) {
      const c = C[i % 3]
      const x = c[0] + 0.9 * gauss(), y = c[1] + 0.9 * gauss()
      X.push([x, y, 0.5 * x - 0.3 * y + 0.4 * gauss()])
    }
    return { headers: ['x', 'y', 'z'], X }
  }
  for (let i = 0; i < n; i++) {
    if (kind === 'moons') {
      const t = Math.PI * rnd()
      if (i % 2) X.push([1 - Math.cos(t) + 0.08 * gauss(), 0.5 - Math.sin(t) + 0.08 * gauss()])
      else X.push([Math.cos(t) + 0.08 * gauss(), Math.sin(t) + 0.08 * gauss()])
    } else {
      const t = 2 * Math.PI * rnd(), r = (i % 2 ? 3 : 1) + 0.1 * gauss()
      X.push([r * Math.cos(t), r * Math.sin(t)])
    }
  }
  return { headers: ['x', 'y'], X }
}
