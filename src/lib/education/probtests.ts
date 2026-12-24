// Hypothesis tests and confidence intervals. Pure TS.
import { normCdf, normQuantile, tCdf, tQuantile, chi2Sf, fSf, fmt } from './dist.ts'

export type Tail = 'two' | 'less' | 'greater'
export type StatKind = 'z' | 't' | 'chisq' | 'f'
export interface TestResult {
  ok: true
  name: string
  null: string
  statLabel: string
  stat: number
  df: number[]
  p: number
  tail: Tail
  alpha: number
  reject: boolean
  ci?: { lo: number; hi: number; level: number; label: string }
  effect?: { name: string; value: number; note: string }
  sentence: string
  steps: string[]
  warnings: string[]
  dist: { kind: StatKind; df: number[] }
}
export type TestOutcome = TestResult | { ok: false; error: string }
const err = (error: string): TestOutcome => ({ ok: false, error })

export function parseNums(text: string): { values: number[]; bad: string[] } {
  const values: number[] = [], bad: string[] = []
  for (const tok of text.split(/[\s,;]+/)) {
    if (!tok) continue
    const n = Number(tok)
    if (Number.isFinite(n)) values.push(n); else bad.push(tok)
  }
  return { values, bad }
}

export const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length
export function variance(x: number[]): number {
  const m = mean(x)
  return x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)
}

/** p-value for a statistic. chisq and f are always right-tailed. */
export function pValue(kind: StatKind, df: number[], stat: number, tail: Tail): number {
  if (kind === 'chisq') return chi2Sf(stat, df[0])
  if (kind === 'f') return fSf(stat, df[0], df[1])
  const cdf = (x: number) => (kind === 'z' ? normCdf(x) : tCdf(x, df[0]))
  const sf = (x: number) => cdf(-x)
  if (tail === 'less') return cdf(stat)
  if (tail === 'greater') return sf(stat)
  return Math.min(1, 2 * Math.min(cdf(stat), sf(stat)))
}

const tailWord = (t: Tail) => (t === 'two' ? 'two-sided' : t === 'less' ? 'left-sided' : 'right-sided')
function finish(r: Omit<TestResult, 'ok' | 'reject' | 'sentence'> & { claim: string }): TestResult {
  const reject = r.p < r.alpha
  const p = r.p < 0.0001 ? '< 0.0001' : '= ' + fmt(r.p, 3)
  const sentence = reject
    ? `p ${p} is below alpha = ${fmt(r.alpha)}: if the null (${r.null}) were true, data this extreme would be rare, so reject it. ${r.claim} This shows an effect is likely, not that it is large or important.`
    : `p ${p} is not below alpha = ${fmt(r.alpha)}: the data are consistent with the null (${r.null}), so do not reject it. That is not proof the null is true; the sample may simply be too small.`
  return { ok: true, ...r, reject, sentence }
}
const checkAlpha = (a: number) => (a > 0 && a < 1 ? null : 'Alpha must be between 0 and 1, for example 0.05.')

function meanCI(m: number, se: number, df: number, level: number) {
  const t = tQuantile(1 - (1 - level) / 2, df)
  return { lo: m - t * se, hi: m + t * se }
}

export function oneSampleT(x: number[], mu0: number, tail: Tail, alpha: number): TestOutcome {
  const ea = checkAlpha(alpha); if (ea) return err(ea)
  if (x.length < 2) return err('Enter at least 2 numbers.')
  const n = x.length, m = mean(x), s = Math.sqrt(variance(x))
  if (!(s > 0)) return err('All values are identical, so the spread is 0 and t is undefined.')
  const se = s / Math.sqrt(n), t = (m - mu0) / se, df = n - 1
  const p = pValue('t', [df], t, tail)
  return finish({
    name: 'One-sample t-test', null: `mean = ${fmt(mu0)}`, statLabel: 't', stat: t, df: [df], p, tail, alpha,
    ci: { ...meanCI(m, se, df, 1 - alpha), level: 1 - alpha, label: 'CI for the mean' },
    effect: { name: "Cohen's d", value: (m - mu0) / s, note: 'about 0.2 small, 0.5 medium, 0.8 large' },
    claim: `The sample mean ${fmt(m)} differs from ${fmt(mu0)}.`,
    steps: [`n = ${n}, mean = ${fmt(m)}, s = ${fmt(s)}`, `standard error = s / sqrt(n) = ${fmt(se)}`, `t = (mean - mu0) / SE = (${fmt(m)} - ${fmt(mu0)}) / ${fmt(se)} = ${fmt(t)}`, `df = n - 1 = ${df}, ${tailWord(tail)} p = ${fmt(p)}`],
    warnings: n < 15 ? ['Small sample: the t-test assumes the data are roughly bell-shaped.'] : [],
    dist: { kind: 't', df: [df] },
  })
}

export function welchT(x: number[], y: number[], tail: Tail, alpha: number): TestOutcome {
  const ea = checkAlpha(alpha); if (ea) return err(ea)
  if (x.length < 2 || y.length < 2) return err('Each group needs at least 2 numbers.')
  const n1 = x.length, n2 = y.length, m1 = mean(x), m2 = mean(y), v1 = variance(x), v2 = variance(y)
  const a = v1 / n1, b = v2 / n2
  if (!(a + b > 0)) return err('Both groups are constant, so t is undefined.')
  const se = Math.sqrt(a + b), t = (m1 - m2) / se
  const df = (a + b) ** 2 / ((a * a) / (n1 - 1) + (b * b) / (n2 - 1))
  const p = pValue('t', [df], t, tail)
  const sp = Math.sqrt(((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2))
  return finish({
    name: 'Two-sample Welch t-test', null: 'the two group means are equal', statLabel: 't', stat: t, df: [df], p, tail, alpha,
    ci: { ...meanCI(m1 - m2, se, df, 1 - alpha), level: 1 - alpha, label: 'CI for mean A - mean B' },
    effect: { name: "Cohen's d", value: sp > 0 ? (m1 - m2) / sp : NaN, note: 'uses the pooled standard deviation' },
    claim: `Group A (mean ${fmt(m1)}) and group B (mean ${fmt(m2)}) differ.`,
    steps: [`A: n = ${n1}, mean = ${fmt(m1)}, var = ${fmt(v1)}; B: n = ${n2}, mean = ${fmt(m2)}, var = ${fmt(v2)}`, `SE = sqrt(varA/nA + varB/nB) = ${fmt(se)}`, `t = (meanA - meanB) / SE = ${fmt(t)}`, `Welch-Satterthwaite df = ${fmt(df)} (not rounded)`, `${tailWord(tail)} p = ${fmt(p)}`],
    warnings: [], dist: { kind: 't', df: [df] },
  })
}

export function pairedT(x: number[], y: number[], tail: Tail, alpha: number): TestOutcome {
  if (x.length !== y.length) return err(`Paired samples need the same length (A has ${x.length}, B has ${y.length}).`)
  const d = x.map((v, i) => v - y[i])
  const r = oneSampleT(d, 0, tail, alpha)
  if (!r.ok) return r
  return { ...r, name: 'Paired t-test', null: 'the mean difference is 0', ci: r.ci && { ...r.ci, label: 'CI for mean difference (A - B)' }, effect: r.effect && { ...r.effect, name: "Cohen's d (paired)" }, steps: ['Differences d = A - B, then a one-sample t-test against 0.', ...r.steps] }
}

export function oneSampleZ(x: number[], mu0: number, sigma: number, tail: Tail, alpha: number): TestOutcome {
  const ea = checkAlpha(alpha); if (ea) return err(ea)
  if (x.length < 1) return err('Enter at least 1 number.')
  if (!(sigma > 0)) return err('The known population standard deviation must be greater than 0.')
  const n = x.length, m = mean(x), se = sigma / Math.sqrt(n), z = (m - mu0) / se
  const p = pValue('z', [], z, tail)
  const q = normQuantile(1 - alpha / 2)
  return finish({
    name: 'One-sample z-test', null: `mean = ${fmt(mu0)}`, statLabel: 'z', stat: z, df: [], p, tail, alpha,
    ci: { lo: m - q * se, hi: m + q * se, level: 1 - alpha, label: 'CI for the mean' },
    effect: { name: "Cohen's d", value: (m - mu0) / sigma, note: 'using the known sigma' },
    claim: `The sample mean ${fmt(m)} differs from ${fmt(mu0)}.`,
    steps: [`n = ${n}, mean = ${fmt(m)}, known sigma = ${fmt(sigma)}`, `SE = sigma / sqrt(n) = ${fmt(se)}`, `z = (mean - mu0) / SE = ${fmt(z)}`, `${tailWord(tail)} p = ${fmt(p)}`],
    warnings: [], dist: { kind: 'z', df: [] },
  })
}

export function chiGof(observed: number[], expected: number[] | null, alpha: number): TestOutcome {
  const ea = checkAlpha(alpha); if (ea) return err(ea)
  const k = observed.length
  if (k < 2) return err('Enter at least 2 category counts.')
  if (observed.some((o) => o < 0)) return err('Counts cannot be negative.')
  const N = observed.reduce((a, b) => a + b, 0)
  if (!(N > 0)) return err('Counts add up to 0.')
  let e: number[]
  if (expected && expected.length) {
    if (expected.length !== k) return err(`Expected list has ${expected.length} values but there are ${k} observed counts.`)
    if (expected.some((v) => !(v > 0))) return err('Expected values must be greater than 0.')
    const s = expected.reduce((a, b) => a + b, 0)
    e = expected.map((v) => (v / s) * N)
  } else e = observed.map(() => N / k)
  const chi = observed.reduce((a, o, i) => a + (o - e[i]) ** 2 / e[i], 0)
  const df = k - 1, p = pValue('chisq', [df], chi, 'greater')
  return finish({
    name: 'Chi-square goodness-of-fit', null: 'the counts follow the expected proportions', statLabel: 'chi-square', stat: chi, df: [df], p, tail: 'greater', alpha,
    effect: { name: "Cohen's w", value: Math.sqrt(chi / N), note: 'about 0.1 small, 0.3 medium, 0.5 large' },
    claim: 'The counts do not match the expected proportions.',
    steps: [`Expected = ${e.map((v) => fmt(v, 4)).join(', ')}`, `chi-square = sum (O - E)^2 / E = ${fmt(chi)}`, `df = categories - 1 = ${df}`, `right-tailed p = ${fmt(p)}`],
    warnings: e.some((v) => v < 5) ? ['Some expected counts are below 5; the chi-square approximation is unreliable.'] : [],
    dist: { kind: 'chisq', df: [df] },
  })
}

export function chiIndependence(table: number[][], alpha: number): TestOutcome {
  const ea = checkAlpha(alpha); if (ea) return err(ea)
  const r = table.length, c = table[0]?.length ?? 0
  if (r < 2 || c < 2) return err('The table needs at least 2 rows and 2 columns.')
  if (table.some((row) => row.length !== c || row.some((v) => !(v >= 0) || !Number.isFinite(v)))) return err('Every cell must be a number, 0 or more.')
  const rs = table.map((row) => row.reduce((a, b) => a + b, 0))
  const cs = Array.from({ length: c }, (_, j) => table.reduce((a, row) => a + row[j], 0))
  const N = rs.reduce((a, b) => a + b, 0)
  if (rs.some((v) => v === 0) || cs.some((v) => v === 0)) return err('A row or column adds up to 0. Remove it or enter counts.')
  let chi = 0, small = false
  for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) { const e = (rs[i] * cs[j]) / N; if (e < 5) small = true; chi += (table[i][j] - e) ** 2 / e }
  const df = (r - 1) * (c - 1), p = pValue('chisq', [df], chi, 'greater')
  const V = Math.sqrt(chi / (N * Math.min(r - 1, c - 1)))
  return finish({
    name: 'Chi-square test of independence', null: 'rows and columns are independent', statLabel: 'chi-square', stat: chi, df: [df], p, tail: 'greater', alpha,
    effect: { name: "Cramer's V", value: V, note: '0 = no association, 1 = perfect association' },
    claim: 'The two variables appear to be associated.',
    steps: ['Expected = row total x column total / grand total', `chi-square = sum (O - E)^2 / E = ${fmt(chi)}`, `df = (rows - 1)(columns - 1) = ${df}`, `right-tailed p = ${fmt(p)}`],
    warnings: small ? ['Some expected counts are below 5; consider Fisher exact test or merging categories.'] : [],
    dist: { kind: 'chisq', df: [df] },
  })
}

export function anova(groups: number[][], alpha: number): TestOutcome {
  const ea = checkAlpha(alpha); if (ea) return err(ea)
  const g = groups.filter((x) => x.length > 0)
  const k = g.length
  if (k < 2) return err('Enter at least 2 groups with data.')
  const N = g.reduce((a, x) => a + x.length, 0)
  if (N <= k) return err('Need more observations than groups.')
  const all = g.flat(), gm = mean(all)
  let ssb = 0, ssw = 0
  for (const x of g) { const m = mean(x); ssb += x.length * (m - gm) ** 2; ssw += x.reduce((a, v) => a + (v - m) ** 2, 0) }
  const df1 = k - 1, df2 = N - k
  if (ssw === 0 && ssb === 0) return err('All values are identical.')
  const F = ssw === 0 ? Infinity : ssb / df1 / (ssw / df2)
  const p = F === Infinity ? 0 : pValue('f', [df1, df2], F, 'greater')
  return finish({
    name: 'One-way ANOVA', null: 'all group means are equal', statLabel: 'F', stat: F, df: [df1, df2], p, tail: 'greater', alpha,
    effect: { name: 'eta squared', value: ssb / (ssb + ssw), note: 'share of total variance explained by group' },
    claim: 'At least one group mean differs; ANOVA does not say which one.',
    steps: [`Group means = ${g.map((x) => fmt(mean(x), 4)).join(', ')}; grand mean = ${fmt(gm)}`, `SS between = ${fmt(ssb)}, SS within = ${fmt(ssw)}`, `MS between = ${fmt(ssb / df1)}, MS within = ${fmt(ssw / df2)}`, `F = MSB / MSW = ${fmt(F)} with df (${df1}, ${df2})`, `right-tailed p = ${fmt(p)}`],
    warnings: [], dist: { kind: 'f', df: [df1, df2] },
  })
}

export function twoProp(x1: number, n1: number, x2: number, n2: number, tail: Tail, alpha: number): TestOutcome {
  const ea = checkAlpha(alpha); if (ea) return err(ea)
  const ok = (x: number, n: number) => Number.isInteger(x) && Number.isInteger(n) && n > 0 && x >= 0 && x <= n
  if (!ok(x1, n1) || !ok(x2, n2)) return err('Successes and totals must be whole numbers with 0 <= successes <= total.')
  const p1 = x1 / n1, p2 = x2 / n2, pp = (x1 + x2) / (n1 + n2)
  const se = Math.sqrt(pp * (1 - pp) * (1 / n1 + 1 / n2))
  if (!(se > 0)) return err('Both proportions are 0 or both are 1, so z is undefined.')
  const z = (p1 - p2) / se, p = pValue('z', [], z, tail)
  const se2 = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2), q = normQuantile(1 - alpha / 2)
  return finish({
    name: 'Two-proportion z-test', null: 'the two proportions are equal', statLabel: 'z', stat: z, df: [], p, tail, alpha,
    ci: { lo: p1 - p2 - q * se2, hi: p1 - p2 + q * se2, level: 1 - alpha, label: 'CI for p1 - p2' },
    effect: { name: "Cohen's h", value: 2 * Math.asin(Math.sqrt(p1)) - 2 * Math.asin(Math.sqrt(p2)), note: 'about 0.2 small, 0.5 medium, 0.8 large' },
    claim: `The proportions ${fmt(p1, 3)} and ${fmt(p2, 3)} differ.`,
    steps: [`p1 = ${x1}/${n1} = ${fmt(p1)}, p2 = ${x2}/${n2} = ${fmt(p2)}, pooled p = ${fmt(pp)}`, `SE = sqrt(p(1-p)(1/n1 + 1/n2)) = ${fmt(se)}`, `z = (p1 - p2) / SE = ${fmt(z)}`, `${tailWord(tail)} p = ${fmt(p)}`],
    warnings: Math.min(n1 * pp, n1 * (1 - pp), n2 * pp, n2 * (1 - pp)) < 5 ? ['Expected counts are below 5; the normal approximation is rough.'] : [],
    dist: { kind: 'z', df: [] },
  })
}

// ---- confidence intervals and sample sizes ----
export function ciMean(x: number[], level: number): { mean: number; lo: number; hi: number; se: number; df: number; margin: number } | string {
  if (x.length < 2) return 'Enter at least 2 numbers.'
  if (!(level > 0 && level < 1)) return 'Confidence level must be between 0 and 1.'
  const n = x.length, m = mean(x), se = Math.sqrt(variance(x) / n), df = n - 1
  const t = tQuantile(1 - (1 - level) / 2, df)
  return { mean: m, se, df, lo: m - t * se, hi: m + t * se, margin: t * se }
}
/** Wilson score interval. */
export function ciProp(x: number, n: number, level: number): { p: number; lo: number; hi: number } | string {
  if (!Number.isInteger(x) || !Number.isInteger(n) || n <= 0 || x < 0 || x > n) return 'Successes and total must be whole numbers with 0 <= successes <= total.'
  if (!(level > 0 && level < 1)) return 'Confidence level must be between 0 and 1.'
  const z = normQuantile(1 - (1 - level) / 2), p = x / n
  const d = 1 + (z * z) / n, c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d
  return { p, lo: Math.max(0, c - h), hi: Math.min(1, c + h) }
}
export function nForMean(sigma: number, margin: number, level: number): number {
  if (!(sigma > 0 && margin > 0 && level > 0 && level < 1)) return NaN
  const z = normQuantile(1 - (1 - level) / 2)
  return Math.ceil((z * sigma / margin) ** 2)
}
export function nForProp(p: number, margin: number, level: number): number {
  if (!(p >= 0 && p <= 1 && margin > 0 && level > 0 && level < 1)) return NaN
  const z = normQuantile(1 - (1 - level) / 2)
  return Math.ceil((z * z * p * (1 - p)) / (margin * margin))
}
