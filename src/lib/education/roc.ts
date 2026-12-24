/** ROC / precision-recall / confusion-matrix maths and SVG plots. Pure: no React, no DOM. */
import { mulberry32, parseNum, fmtNum } from './charts.ts'

const POS = new Set(['1', 'true', 'yes', 'y', 't', 'positive', 'pos', '1.0'])
const NEG = new Set(['0', 'false', 'no', 'n', 'f', 'negative', 'neg', '0.0'])
/** 1 / 0 for true-ish / false-ish text, null when unreadable. */
export function toLabel(s: string): 0 | 1 | null {
  const t = String(s ?? '').trim().toLowerCase()
  if (POS.has(t)) return 1
  if (NEG.has(t)) return 0
  return null
}

/** Read two columns of a parsed table as (score, label). Unreadable rows are counted in `skipped`. */
export function pairsFromTable(rows: string[][], scoreCol: number, labelCol: number): { scores: number[]; labels: (0 | 1)[]; skipped: number } {
  const scores: number[] = [], labels: (0 | 1)[] = []
  let skipped = 0
  for (const r of rows) {
    const s = parseNum(r[scoreCol]), l = toLabel(r[labelCol])
    if (s === null || l === null) { skipped++; continue }
    scores.push(s); labels.push(l)
  }
  return { scores, labels, skipped }
}

export interface SweepPoint { thr: number; tp: number; fp: number }

/** Cumulative TP/FP at every distinct score, highest threshold first (predict positive when score >= thr). Tied scores share one point. */
export function sweep(scores: number[], labels: number[]): { pts: SweepPoint[]; P: number; N: number } {
  const idx = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a])
  let P = 0
  for (const l of labels) if (l === 1) P++
  const N = labels.length - P
  const pts: SweepPoint[] = []
  let tp = 0, fp = 0
  for (let k = 0; k < idx.length; k++) {
    const i = idx[k]
    if (labels[i] === 1) tp++; else fp++
    if (k === idx.length - 1 || scores[idx[k + 1]] !== scores[i]) pts.push({ thr: scores[i], tp, fp })
  }
  return { pts, P, N }
}

export interface Roc { fpr: number[]; tpr: number[]; thr: number[]; auc: number | null }
/** ROC curve and exact trapezoid AUC. Tied scores make a diagonal segment, which gives them half credit. */
export function rocCurve(scores: number[], labels: number[]): Roc {
  const { pts, P, N } = sweep(scores, labels)
  if (!P || !N) return { fpr: [0, 1], tpr: [0, 1], thr: [Infinity, -Infinity], auc: null }
  const fpr = [0], tpr = [0], thr = [Infinity]
  for (const p of pts) { fpr.push(p.fp / N); tpr.push(p.tp / P); thr.push(p.thr) }
  let auc = 0
  for (let i = 1; i < fpr.length; i++) auc += ((fpr[i] - fpr[i - 1]) * (tpr[i] + tpr[i - 1])) / 2
  return { fpr, tpr, thr, auc }
}

export interface Pr { recall: number[]; precision: number[]; thr: number[]; ap: number | null; prevalence: number }
/** Precision-recall points and average precision AP = sum (R_n - R_(n-1)) * P_n (step form, no interpolation). */
export function prCurve(scores: number[], labels: number[]): Pr {
  const { pts, P, N } = sweep(scores, labels)
  const prevalence = P + N ? P / (P + N) : 0
  if (!P) return { recall: [0], precision: [1], thr: [Infinity], ap: null, prevalence }
  const recall = [0], precision = [1], thr = [Infinity]
  let ap = 0, prevR = 0
  for (const p of pts) {
    const r = p.tp / P, pr = p.tp / (p.tp + p.fp)
    ap += (r - prevR) * pr
    prevR = r
    recall.push(r); precision.push(pr); thr.push(p.thr)
  }
  return { recall, precision, thr, ap, prevalence }
}

export interface Metrics {
  tp: number; fp: number; fn: number; tn: number
  accuracy: number | null; precision: number | null; recall: number | null; specificity: number | null
  f1: number | null; mcc: number; balancedAccuracy: number | null; npv: number | null; fpr: number | null
}
const div = (a: number, b: number) => (b === 0 ? null : a / b)
/** Classification metrics from the four counts. Undefined ratios (zero denominator) are null; MCC is 0 then, by convention. */
export function metrics(tp: number, fp: number, fn: number, tn: number): Metrics {
  const recall = div(tp, tp + fn), specificity = div(tn, tn + fp)
  const den = Math.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn))
  return {
    tp, fp, fn, tn,
    accuracy: div(tp + tn, tp + fp + fn + tn),
    precision: div(tp, tp + fp), recall, specificity,
    f1: div(2 * tp, 2 * tp + fp + fn),
    mcc: den === 0 ? 0 : (tp * tn - fp * fn) / den,
    balancedAccuracy: recall === null || specificity === null ? null : (recall + specificity) / 2,
    npv: div(tn, tn + fn), fpr: div(fp, fp + tn),
  }
}

/** Counts at one threshold (predict positive when score >= threshold). */
export function confusionAt(scores: number[], labels: number[], thr: number): Metrics {
  let tp = 0, fp = 0, fn = 0, tn = 0
  for (let i = 0; i < scores.length; i++) {
    const pred = scores[i] >= thr
    if (labels[i] === 1) { if (pred) tp++; else fn++ } else { if (pred) fp++; else tn++ }
  }
  return metrics(tp, fp, fn, tn)
}

/** Threshold maximising Youden's J = TPR - FPR, or F1. Ties go to the higher threshold. Null when it is undefined. */
export function bestThreshold(scores: number[], labels: number[], by: 'youden' | 'f1'): { thr: number; value: number } | null {
  const { pts, P, N } = sweep(scores, labels)
  let best: { thr: number; value: number } | null = null
  for (const p of pts) {
    const den = 2 * p.tp + p.fp + (P - p.tp)
    const v = by === 'youden' ? (P && N ? p.tp / P - p.fp / N : null) : (den ? (2 * p.tp) / den : null)
    if (v !== null && (!best || v > best.value + 1e-12)) best = { thr: p.thr, value: v }
  }
  return best
}

export function curveCsv(roc: Roc, pr: Pr): string {
  const a = ['roc_threshold,fpr,tpr', ...roc.thr.map((t, i) => `${Number.isFinite(t) ? t : (t > 0 ? 'inf' : '-inf')},${roc.fpr[i]},${roc.tpr[i]}`)]
  const b = ['pr_threshold,recall,precision', ...pr.thr.map((t, i) => `${Number.isFinite(t) ? t : 'inf'},${pr.recall[i]},${pr.precision[i]}`)]
  return `${a.join('\n')}\n\n${b.join('\n')}\n`
}

/** Seeded demo scores. Returns "score,label" CSV text. */
export function sampleScores(kind: 'good' | 'mediocre' | 'random' | 'imbalanced', n: number, seed: number): string {
  const rnd = mulberry32(seed)
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())
  const sep = { good: 0.4, mediocre: 0.14, random: 0, imbalanced: 0.3 }[kind]
  const pPos = kind === 'imbalanced' ? 0.06 : 0.5
  const lines = ['score,label']
  for (let i = 0; i < n; i++) {
    const y = rnd() < pPos ? 1 : 0
    const s = Math.min(1, Math.max(0, 0.5 + (y ? sep / 2 : -sep / 2) + 0.17 * gauss()))
    lines.push(`${s.toFixed(3)},${y}`)
  }
  return lines.join('\n')
}

// ---------------------------------------------------------------------------
// SVG plots (white background, fixed colours, so export matches the screen)
// ---------------------------------------------------------------------------
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)
const r2 = (v: number) => Math.round(v * 100) / 100

/** One square plot on a 0..1 x 0..1 domain: ROC (x = FPR, y = TPR) or PR (x = recall, y = precision). `mark` is the chosen operating point. */
export function curveSvg(kind: 'roc' | 'pr', xs: number[], ys: number[], mark: { x: number; y: number } | null, label: string, baseline: number | null, size = 460): string {
  const L = 54, T = 40, R = 16, B = 48
  const pw = size - L - R, ph = size - T - B
  const X = (v: number) => L + v * pw, Y = (v: number) => T + (1 - v) * ph
  const o: string[] = [`<rect width="${size}" height="${size}" fill="#fff"/>`]
  for (let t = 0; t <= 5; t++) {
    const v = t / 5
    o.push(`<line x1="${L}" x2="${L + pw}" y1="${r2(Y(v))}" y2="${r2(Y(v))}" stroke="#e5e7eb"/><line x1="${r2(X(v))}" x2="${r2(X(v))}" y1="${T}" y2="${T + ph}" stroke="#e5e7eb"/>`)
    o.push(`<text x="${L - 8}" y="${r2(Y(v) + 4)}" text-anchor="end" font-size="11" fill="#4b5563">${v.toFixed(1)}</text><text x="${r2(X(v))}" y="${T + ph + 16}" text-anchor="middle" font-size="11" fill="#4b5563">${v.toFixed(1)}</text>`)
  }
  o.push(`<rect x="${L}" y="${T}" width="${pw}" height="${ph}" fill="none" stroke="#6b7280"/>`)
  if (kind === 'roc') o.push(`<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" stroke="#6b7280" stroke-width="1.5" stroke-dasharray="6 4"/>`)
  else if (baseline !== null) o.push(`<line x1="${X(0)}" y1="${r2(Y(baseline))}" x2="${X(1)}" y2="${r2(Y(baseline))}" stroke="#6b7280" stroke-width="1.5" stroke-dasharray="6 4"/>`)
  let d = ''
  for (let i = 0; i < xs.length; i++) {
    if (i === 0) d += `M${r2(X(xs[i]))} ${r2(Y(ys[i]))}`
    else if (kind === 'pr') d += `L${r2(X(xs[i]))} ${r2(Y(ys[i - 1]))}L${r2(X(xs[i]))} ${r2(Y(ys[i]))}`
    else d += `L${r2(X(xs[i]))} ${r2(Y(ys[i]))}`
  }
  o.push(`<path d="${d}" fill="none" stroke="#0072B2" stroke-width="3" stroke-linejoin="round"/>`)
  if (mark) o.push(`<circle cx="${r2(X(mark.x))}" cy="${r2(Y(mark.y))}" r="7" fill="#D55E00" stroke="#fff" stroke-width="2"/><path d="M${r2(X(mark.x) - 11)} ${r2(Y(mark.y))}h22M${r2(X(mark.x))} ${r2(Y(mark.y) - 11)}v22" stroke="#D55E00" stroke-width="2"/>`)
  o.push(`<text x="${size / 2}" y="22" text-anchor="middle" font-size="14" font-weight="700" fill="#1f2937">${esc(label)}</text>`)
  o.push(`<text x="${L + pw / 2}" y="${size - 10}" text-anchor="middle" font-size="12" fill="#4b5563">${kind === 'roc' ? 'False positive rate (1 - specificity)' : 'Recall (true positive rate)'}</text>`)
  o.push(`<text x="14" y="${T + ph / 2}" text-anchor="middle" font-size="12" fill="#4b5563" transform="rotate(-90 14 ${T + ph / 2})">${kind === 'roc' ? 'True positive rate (recall)' : 'Precision'}</text>`)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" font-family="ui-sans-serif, system-ui, sans-serif">${o.join('')}</svg>`
}

export const fmt3 = (v: number | null) => (v === null ? 'n/a' : fmtNum(v, 4))
