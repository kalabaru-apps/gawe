/** Chart maths + SVG renderer, plus CSV helpers shared by the data tools. Pure: no React, no DOM. */
import Papa from 'papaparse'

// ---------------------------------------------------------------------------
// Shared helpers (also imported by pivot.ts, kmeans.ts, roc.ts)
// ---------------------------------------------------------------------------

/** Seeded random generator, returns floats in [0,1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Parse a number from messy text: "1,234.50", "$5", "(12)", "45%", "-3e2". Blank or non-numeric gives null.
 * ponytail: dot-decimal only ("12,5" is text), add a locale switch when European CSVs matter.
 */
export function parseNum(s: string | number | null | undefined): number | null {
  if (typeof s === 'number') return Number.isFinite(s) ? s : null
  if (s == null) return null
  let t = String(s).trim()
  if (!t) return null
  let neg = false
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1).trim() }
  t = t.replace(/^([-+]?)\s*[$€£¥]\s*/, '$1').replace(/\s*%$/, '')
  let v: number
  if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) v = Number(t.replace(/,/g, ''))
  else if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) v = Number(t)
  else return null
  if (!Number.isFinite(v)) return null
  return neg ? -v : v
}

export interface Table { headers: string[]; rows: string[][]; truncated: boolean }

/** Parse pasted/loaded CSV, TSV, semicolon or pipe text. First row is the header unless it is all numbers. */
export function parseTable(text: string, maxRows = 200000): Table {
  const res = Papa.parse<string[]>(String(text ?? '').replace(/^\uFEFF/, ''), {
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', '\t', ';', '|'],
  })
  const raw = (res.data as unknown as string[][]).filter((r) => Array.isArray(r))
  if (!raw.length) return { headers: [], rows: [], truncated: false }
  let width = 0
  for (const r of raw) if (r.length > width) width = r.length
  const rows = raw.map((r) => {
    const o: string[] = new Array(width)
    for (let i = 0; i < width; i++) o[i] = (r[i] ?? '').toString().trim()
    return o
  })
  const first = rows[0]
  const headerLike = first.some((c) => c !== '' && parseNum(c) === null)
  let headers: string[]
  if (headerLike) {
    headers = first.map((c, i) => c || `Column ${i + 1}`)
    rows.shift()
  } else headers = first.map((_, i) => (width === 1 ? 'Value' : `Column ${i + 1}`))
  const seen = new Map<string, number>()
  headers = headers.map((h) => {
    const n = (seen.get(h) ?? 0) + 1
    seen.set(h, n)
    return n > 1 ? `${h} (${n})` : h
  })
  const truncated = rows.length > maxRows
  return { headers, rows: truncated ? rows.slice(0, maxRows) : rows, truncated }
}

/** Per-column type: "number" when at least 80% of non-blank cells parse as numbers. */
export function inferTypes(headers: string[], rows: string[][]): ('number' | 'text')[] {
  return headers.map((_, c) => {
    let nb = 0, ok = 0
    for (let i = 0; i < rows.length; i++) {
      const v = rows[i][c]
      if (v === '' || v == null) continue
      nb++
      if (parseNum(v) !== null) ok++
    }
    return nb > 0 && ok / nb >= 0.8 ? 'number' : 'text'
  })
}

/** CSV cell. Text starting with = + @ (or - followed by a non-digit) gets a leading apostrophe so spreadsheets do not run it as a formula. */
export function csvCell(v: string | number | null | undefined): string {
  if (v == null) return ''
  let s = typeof v === 'number' ? String(v) : v
  if (typeof v === 'string' && /^([=+@\t\r]|-[^\d.\s])/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(head: string[], rows: (string | number | null)[][], sep = ','): string {
  const cell = (v: string | number | null) => (sep === ',' ? csvCell(v) : (v == null ? '' : String(v)).replace(/[\t\r\n]+/g, ' '))
  return [head, ...rows].map((r) => r.map(cell).join(sep)).join('\n')
}

/** Display rounding to `sig` significant figures without trailing zeros. */
export function fmtNum(v: number | null | undefined, sig = 5): string {
  if (v == null || !Number.isFinite(v)) return '-'
  if (v === 0) return '0'
  const a = Math.abs(v)
  if (a >= 1e9 || a < 1e-4) return v.toExponential(Math.max(0, sig - 1)).replace(/\.?0+e/, 'e')
  return String(parseFloat(v.toPrecision(sig)))
}

// ---------------------------------------------------------------------------
// Maths
// ---------------------------------------------------------------------------

/** Nice axis range and ticks covering [lo, hi] (steps of 1, 2 or 5 times a power of ten). */
export function niceScale(lo: number, hi: number, n = 6): { lo: number; hi: number; step: number; ticks: number[] } {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) { lo = 0; hi = 1 }
  if (lo === hi) { const d = Math.abs(lo) * 0.1 || 1; lo -= d; hi += d }
  if (lo > hi) [lo, hi] = [hi, lo]
  const raw = (hi - lo) / Math.max(1, n)
  const mag = 10 ** Math.floor(Math.log10(raw))
  const f = raw / mag
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag
  const nlo = Math.floor(lo / step + 1e-9) * step
  const nhi = Math.ceil(hi / step - 1e-9) * step
  const ticks: number[] = []
  for (let v = nlo; v <= nhi + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : +v.toPrecision(12))
  return { lo: ticks[0], hi: ticks[ticks.length - 1], step, ticks }
}

/** Linear-interpolated quantile of a sorted array (the "inclusive" method, same as Excel QUARTILE.INC). */
export function quantile(sorted: number[], p: number): number {
  const n = sorted.length
  if (!n) return NaN
  const pos = p * (n - 1)
  const lo = Math.floor(pos), hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

export interface BoxStats { n: number; min: number; q1: number; median: number; q3: number; max: number; whiskerLow: number; whiskerHigh: number; outliers: number[] }

/** Five-number summary with Tukey whiskers (furthest point within 1.5 x IQR of the box). */
export function boxStats(values: (number | null)[]): BoxStats | null {
  const s = values.filter((v): v is number => v != null && Number.isFinite(v)).sort((a, b) => a - b)
  if (!s.length) return null
  const q1 = quantile(s, 0.25), med = quantile(s, 0.5), q3 = quantile(s, 0.75)
  const iqr = q3 - q1
  const lo = q1 - 1.5 * iqr, hi = q3 + 1.5 * iqr
  let wl = s[0], wh = s[s.length - 1]
  const outliers: number[] = []
  wl = s.find((v) => v >= lo) ?? s[0]
  for (let i = s.length - 1; i >= 0; i--) if (s[i] <= hi) { wh = s[i]; break }
  for (const v of s) if (v < lo || v > hi) outliers.push(v)
  return { n: s.length, min: s[0], q1, median: med, q3, max: s[s.length - 1], whiskerLow: wl, whiskerHigh: wh, outliers }
}

export interface Histo { edges: number[]; counts: number[]; width: number }

/** Histogram bins: "fd" = Freedman-Diaconis (falls back to Sturges when IQR is 0), "count" = fixed number of bins. Last bin includes its right edge. */
export function histogram(values: (number | null)[], mode: 'fd' | 'count', count = 10): Histo {
  const s = values.filter((v): v is number => v != null && Number.isFinite(v)).sort((a, b) => a - b)
  if (!s.length) return { edges: [0, 1], counts: [0], width: 1 }
  const min = s[0], max = s[s.length - 1]
  if (min === max) return { edges: [min - 0.5, max + 0.5], counts: [s.length], width: 1 }
  let k: number
  if (mode === 'count') k = Math.round(count)
  else {
    const iqr = quantile(s, 0.75) - quantile(s, 0.25)
    const w = (2 * iqr) / Math.cbrt(s.length)
    k = w > 0 ? Math.ceil((max - min) / w - 1e-9) : Math.ceil(Math.log2(s.length)) + 1
  }
  k = Math.max(1, Math.min(100, k || 1))
  const width = (max - min) / k
  const edges = Array.from({ length: k + 1 }, (_, i) => (i === k ? max : min + i * width))
  const counts = new Array<number>(k).fill(0)
  for (const v of s) counts[Math.min(k - 1, Math.floor((v - min) / width))]++
  return { edges, counts, width }
}

/** Stacked bar/area offsets. Positive values stack up from 0, negative values stack down from 0. */
export function stackOffsets(series: (number | null)[][]): { y0: number; y1: number }[][] {
  const n = series.reduce((m, s) => Math.max(m, s.length), 0)
  const out = series.map(() => new Array<{ y0: number; y1: number }>(n))
  for (let i = 0; i < n; i++) {
    let pos = 0, neg = 0
    series.forEach((s, j) => {
      const v = s[i]
      if (v == null || !Number.isFinite(v)) { out[j][i] = { y0: pos, y1: pos }; return }
      if (v >= 0) { out[j][i] = { y0: pos, y1: pos + v }; pos += v } else { out[j][i] = { y0: neg, y1: neg + v }; neg += v }
    })
  }
  return out
}

/** Pie slices: negative/blank values are skipped. Angles in radians, starting at 12 o'clock going clockwise. */
export function pieSlices(values: (number | null)[]): { a0: number; a1: number; frac: number; value: number }[] {
  const v = values.map((x) => (x != null && Number.isFinite(x) && x > 0 ? x : 0))
  const tot = v.reduce((a, b) => a + b, 0)
  let a = -Math.PI / 2
  return v.map((x) => {
    const frac = tot > 0 ? x / tot : 0
    const a0 = a
    a += frac * Math.PI * 2
    return { a0, a1: a, frac, value: x }
  })
}

// ---------------------------------------------------------------------------
// SVG renderer
// ---------------------------------------------------------------------------

export type ChartType = 'bar' | 'line' | 'area' | 'scatter' | 'pie' | 'hist' | 'box'
export interface ChartSpec {
  type: ChartType
  title: string
  xTitle: string
  yTitle: string
  categories: string[]
  xNums: (number | null)[]
  series: { name: string; values: (number | null)[] }[]
  stacked: boolean
  donut: boolean
  palette: string
  legend: 'right' | 'bottom' | 'none'
  grid: boolean
  logY: boolean
  labels: boolean
  width: number
  height: number
  binMode: 'fd' | 'count'
  binCount: number
}
export interface ChartOut {
  svg: string
  summary: string
  head: string[]
  rows: (string | number | null)[][]
  csv: string
  /** number of focusable marks in one series, used to jump between series with Up/Down */
  stride: number
  note: string
}

export const PALETTES: Record<string, { label: string; colors: string[] }> = {
  safe: { label: 'Colour-blind safe', colors: ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00', '#B8A600', '#444444'] },
  classic: { label: 'Classic', colors: ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#7f7f7f'] },
  blues: { label: 'Blues', colors: ['#08519c', '#3182bd', '#6baed6', '#9ecae1', '#2171b5', '#4292c6', '#084594', '#c6dbef'] },
  gray: { label: 'Greyscale', colors: ['#111111', '#555555', '#888888', '#aaaaaa', '#333333', '#777777', '#999999', '#cccccc'] },
}

const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)
const DASH = ['', '7 4', '2 4', '9 4 2 4']
const INK = '#1f2937', MUTED = '#4b5563', GRIDC = '#e5e7eb', AXIS = '#6b7280'
const FONT = 'ui-sans-serif, system-ui, sans-serif'
const trunc = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const f2 = (v: number) => String(Math.round(v * 100) / 100)

function marker(shape: number, x: number, y: number, r: number, color: string, extra = ''): string {
  const c = `fill="${color}" stroke="#fff" stroke-width="1" ${extra}`
  switch (shape % 5) {
    case 0: return `<circle cx="${f2(x)}" cy="${f2(y)}" r="${r}" ${c}/>`
    case 1: return `<rect x="${f2(x - r)}" y="${f2(y - r)}" width="${r * 2}" height="${r * 2}" ${c}/>`
    case 2: return `<polygon points="${f2(x)},${f2(y - r - 1)} ${f2(x + r + 1)},${f2(y + r)} ${f2(x - r - 1)},${f2(y + r)}" ${c}/>`
    case 3: return `<polygon points="${f2(x)},${f2(y - r - 1)} ${f2(x + r + 1)},${f2(y)} ${f2(x)},${f2(y + r + 1)} ${f2(x - r - 1)},${f2(y)}" ${c}/>`
    default: return `<path d="M${f2(x - r)} ${f2(y - r)}L${f2(x + r)} ${f2(y + r)}M${f2(x + r)} ${f2(y - r)}L${f2(x - r)} ${f2(y + r)}" stroke="${color}" stroke-width="2.5" fill="none" ${extra}/>`
  }
}

/** Build a chart as an SVG string (text is escaped, so untrusted CSV is safe to inject). */
export function renderChart(spec: ChartSpec): ChartOut {
  const W = Math.max(240, spec.width), H = Math.max(200, spec.height)
  const cols = (PALETTES[spec.palette] ?? PALETTES.safe).colors
  const col = (i: number) => cols[i % cols.length]
  const type = spec.type
  const nCat = Math.max(spec.categories.length, ...spec.series.map((s) => s.values.length), 0)
  const series = spec.series.map((s) => ({ name: s.name, values: Array.from({ length: nCat }, (_, i) => s.values[i] ?? null) }))
  const cats = Array.from({ length: nCat }, (_, i) => spec.categories[i] ?? String(i + 1))
  const out: string[] = []
  const tips: string[] = []
  const head: string[] = []
  let rows: (string | number | null)[][] = []
  let note = ''
  let stride = Math.max(1, nCat)
  const focusable = nCat * Math.max(1, series.length) <= 400

  // ---- empty
  const empty = !series.length || nCat === 0
  const log = spec.logY && (type === 'bar' || type === 'line' || type === 'area' || type === 'scatter' || type === 'box')
  const pieMode = type === 'pie'
  const showLegend = spec.legend !== 'none' && (pieMode ? nCat > 0 : series.length > 1)
  const legendItems: { label: string; i: number }[] = pieMode ? cats.map((c, i) => ({ label: c, i })) : series.map((s, i) => ({ label: s.name, i }))
  const legendW = spec.legend === 'right' && showLegend ? Math.min(190, 40 + Math.max(...legendItems.map((l) => l.label.length), 4) * 6.5) : 0
  const legendRows = spec.legend === 'bottom' && showLegend ? Math.ceil(legendItems.length / Math.max(1, Math.floor((W - 40) / 130))) : 0
  const L = 64 + (spec.yTitle ? 18 : 0), R = 16 + legendW
  const T = spec.title ? 44 : 18
  const longest = Math.max(0, ...cats.map((c) => Math.min(c.length, 14)))
  const pw0 = W - L - R
  const rotate = (type === 'bar' || type === 'line' || type === 'area' || type === 'box') && nCat > 0 && pw0 / Math.max(1, nCat) < Math.max(40, longest * 6.4)
  const labelH = pieMode || type === 'hist' || type === 'scatter' ? 26 : rotate ? 14 + longest * 4.2 : 26
  const B = labelH + (spec.xTitle ? 22 : 4) + legendRows * 20 + 8
  const pw = W - L - R, ph = H - T - B

  // ---- data domain
  let lo = Infinity, hi = -Infinity
  const upd = (v: number | null | undefined) => {
    if (v == null || !Number.isFinite(v)) return
    if (log && v <= 0) return
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  let hist: Histo | null = null
  let boxes: (BoxStats | null)[] = []
  let stack: { y0: number; y1: number }[][] = []
  let xlo = 0, xhi = 1
  if (!empty && !pieMode) {
    if (type === 'hist') {
      hist = histogram(series[0].values, spec.binMode, spec.binCount)
      lo = 0; hi = Math.max(...hist.counts, 1)
      xlo = hist.edges[0]; xhi = hist.edges[hist.edges.length - 1]
    } else if (type === 'box') {
      boxes = series.map((s) => boxStats(s.values))
      boxes.forEach((b) => { if (b) { upd(b.min); upd(b.max) } })
    } else if ((type === 'bar' || type === 'area') && spec.stacked && series.length > 1 && !log) {
      stack = stackOffsets(series.map((s) => s.values))
      stack.forEach((s) => s.forEach((o) => { upd(o.y0); upd(o.y1) }))
    } else series.forEach((s) => s.values.forEach(upd))
    if (type === 'scatter') {
      let a = Infinity, b = -Infinity
      spec.xNums.forEach((v) => { if (v != null && Number.isFinite(v)) { if (v < a) a = v; if (v > b) b = v } })
      if (!Number.isFinite(a)) { a = 0; b = 1 }
      const ns = niceScale(a, b, Math.max(3, pw / 80)); xlo = ns.lo; xhi = ns.hi
    }
    if (type === 'hist') { const ns = niceScale(xlo, xhi, Math.max(3, pw / 70)); xlo = Math.min(xlo, ns.lo); xhi = Math.max(xhi, ns.hi) }
  }
  if (!Number.isFinite(lo)) { lo = log ? 1 : 0; hi = log ? 10 : 1 }
  if ((type === 'bar' || type === 'area' || type === 'hist') && !log) { lo = Math.min(lo, 0); hi = Math.max(hi, 0) }
  let ticksY: number[]
  let ylo: number, yhi: number
  if (log) {
    ylo = 10 ** Math.floor(Math.log10(lo)); yhi = 10 ** Math.ceil(Math.log10(hi))
    if (ylo === yhi) yhi = ylo * 10
    ticksY = []
    for (let e = Math.log10(ylo); e <= Math.log10(yhi) + 1e-9; e++) ticksY.push(10 ** Math.round(e))
  } else {
    const ns = niceScale(lo, hi, Math.max(3, ph / 50))
    ylo = ns.lo; yhi = ns.hi; ticksY = ns.ticks
  }
  const sy = (v: number) => {
    if (log) { const x = Math.max(v, ylo); return T + ph - ((Math.log10(x) - Math.log10(ylo)) / (Math.log10(yhi) - Math.log10(ylo))) * ph }
    return T + ph - ((v - ylo) / (yhi - ylo)) * ph
  }
  const base = log ? sy(ylo) : sy(Math.max(ylo, Math.min(0, yhi)))
  const band = nCat > 0 ? pw / nCat : pw
  const cx = (i: number) => L + band * (i + 0.5)
  const sxN = (v: number) => L + ((v - xlo) / (xhi - xlo || 1)) * pw

  // ---- chrome
  const defs: string[] = []
  const hatch = (j: number) => {
    const k = j % 4
    if (k === 0) return ''
    const id = `h${k}`
    if (!defs.some((d) => d.includes(`id="${id}"`))) {
      const body = k === 1 ? '<path d="M0 8L8 0" stroke="#000" stroke-opacity=".35" stroke-width="1.5"/>'
        : k === 2 ? '<circle cx="4" cy="4" r="1.4" fill="#000" fill-opacity=".4"/>'
          : '<path d="M0 0L8 8M0 8L8 0" stroke="#000" stroke-opacity=".3" stroke-width="1.2"/>'
      defs.push(`<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse">${body}</pattern>`)
    }
    return `url(#${id})`
  }
  const text = (x: number, y: number, s: string, o: { a?: string; size?: number; w?: string; fill?: string; rot?: number } = {}) =>
    `<text x="${f2(x)}" y="${f2(y)}" font-family="${FONT}" font-size="${o.size ?? 12}" font-weight="${o.w ?? 400}" fill="${o.fill ?? INK}" text-anchor="${o.a ?? 'start'}"${o.rot ? ` transform="rotate(${o.rot} ${f2(x)} ${f2(y)})"` : ''}>${esc(s)}</text>`
  const tipAttr = (s: string, order: number) => {
    tips.push(s)
    return ` data-tip="${esc(s)}" data-i="${order}" role="img" aria-label="${esc(s)}" ${focusable ? 'tabindex="0" ' : ''}class="pt"`
  }
  const yFmt = (v: number) => fmtNum(v, 4)

  out.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`)
  if (spec.title) out.push(text(W / 2, 26, trunc(spec.title, 80), { a: 'middle', size: 16, w: '700' }))

  if (!empty && !pieMode) {
    // y grid + labels
    for (const t of ticksY) {
      const y = sy(t)
      if (spec.grid) out.push(`<line x1="${L}" x2="${L + pw}" y1="${f2(y)}" y2="${f2(y)}" stroke="${GRIDC}"/>`)
      out.push(text(L - 8, y + 4, yFmt(t), { a: 'end', size: 11, fill: MUTED }))
    }
    out.push(`<line x1="${L}" x2="${L}" y1="${T}" y2="${T + ph}" stroke="${AXIS}"/>`)
    out.push(`<line x1="${L}" x2="${L + pw}" y1="${f2(base)}" y2="${f2(base)}" stroke="${AXIS}"/>`)
    if (spec.yTitle) out.push(text(16, T + ph / 2, trunc(spec.yTitle, 40), { a: 'middle', size: 12, fill: MUTED, rot: -90 }))
  }

  // x tick labels
  if (!empty && !pieMode && (type === 'bar' || type === 'line' || type === 'area' || type === 'box')) {
    const every = Math.max(1, Math.ceil(nCat / Math.max(1, Math.floor(pw / (rotate ? 16 : Math.max(46, longest * 6.4))))))
    const names = type === 'box' ? series.map((s) => s.name) : cats
    names.forEach((c, i) => {
      if (i % every) return
      const x = type === 'box' ? L + (pw / series.length) * (i + 0.5) : cx(i)
      if (rotate) out.push(text(x + 3, T + ph + 14, trunc(c, 14), { a: 'end', size: 11, fill: MUTED, rot: -40 }))
      else out.push(text(x, T + ph + 18, trunc(c, 14), { a: 'middle', size: 11, fill: MUTED }))
    })
  }
  if ((type === 'scatter' || type === 'hist') && !empty) {
    const ns = niceScale(xlo, xhi, Math.max(3, pw / 70))
    for (const t of ns.ticks) {
      if (t < xlo - 1e-9 || t > xhi + 1e-9) continue
      const x = sxN(t)
      if (spec.grid) out.push(`<line x1="${f2(x)}" x2="${f2(x)}" y1="${T}" y2="${T + ph}" stroke="${GRIDC}"/>`)
      out.push(text(x, T + ph + 18, yFmt(t), { a: 'middle', size: 11, fill: MUTED }))
    }
  }
  if (!empty && !pieMode && spec.xTitle) out.push(text(L + pw / 2, T + ph + labelH + 16, trunc(spec.xTitle, 60), { a: 'middle', size: 12, fill: MUTED }))

  let order = 0
  const lab = (x: number, y: number, v: number) => (spec.labels && nCat * series.length <= 60 ? text(x, y, fmtNum(v, 4), { a: 'middle', size: 10, fill: INK }) : '')

  // ---- marks
  if (empty) {
    out.push(text(W / 2, H / 2, 'No data to plot yet. Pick an X column and at least one Y column.', { a: 'middle', size: 13, fill: MUTED }))
  } else if (type === 'bar') {
    head.push('Category', ...series.map((s) => s.name))
    rows = cats.map((c, i) => [c, ...series.map((s) => s.values[i])])
    const m = series.length
    const stacked = spec.stacked && m > 1 && !log
    const bw = stacked ? band * 0.62 : (band * 0.8) / m
    series.forEach((s, j) => {
      s.values.forEach((v, i) => {
        if (v == null || !Number.isFinite(v) || (log && v <= 0)) return
        const x = stacked ? cx(i) - bw / 2 : L + band * i + band * 0.1 + j * bw
        const ya = stacked ? sy(stack[j][i].y1) : sy(v), yb = stacked ? sy(stack[j][i].y0) : base
        const y = Math.min(ya, yb), h = Math.max(1, Math.abs(yb - ya))
        const tip = `${s.name}, ${cats[i]}: ${fmtNum(v, 6)}`
        const g = `x="${f2(x)}" y="${f2(y)}" width="${f2(Math.max(1, bw - (stacked ? 0 : 1)))}" height="${f2(h)}"`
        out.push(`<rect ${g} fill="${col(j)}"${tipAttr(tip, order++)}/>`)
        const hp = hatch(j)
        if (hp) out.push(`<rect ${g} fill="${hp}" pointer-events="none"/>`)
        out.push(stacked ? (h > 14 && spec.labels && nCat * m <= 60 ? text(x + bw / 2, y + h / 2 + 4, fmtNum(v, 4), { a: 'middle', size: 10, fill: '#fff', w: '700' }) : '') : lab(x + bw / 2, (v >= 0 ? y : y + h) + (v >= 0 ? -4 : 12), v))
      })
    })
  } else if (type === 'line' || type === 'area') {
    head.push('Category', ...series.map((s) => s.name))
    rows = cats.map((c, i) => [c, ...series.map((s) => s.values[i])])
    const stacked = type === 'area' && spec.stacked && series.length > 1 && !log
    series.forEach((s, j) => {
      const segs: [number, number][][] = []
      let cur: [number, number][] = []
      s.values.forEach((v, i) => {
        if (v == null || !Number.isFinite(v) || (log && v <= 0)) { if (cur.length) segs.push(cur); cur = []; return }
        cur.push([cx(i), sy(stacked ? stack[j][i].y1 : v)])
      })
      if (cur.length) segs.push(cur)
      if (type === 'area') {
        for (const sg of segs) {
          const top = sg.map((p) => `${f2(p[0])},${f2(p[1])}`).join(' ')
          const botY = (i: number) => (stacked ? sy(stack[j][i].y0) : base)
          const idxs = sg.map((p) => Math.round((p[0] - L) / band - 0.5))
          const bottom = [...sg].reverse().map((p, k2) => `${f2(p[0])},${f2(botY(idxs[sg.length - 1 - k2]))}`).join(' ')
          out.push(`<polygon points="${top} ${bottom}" fill="${col(j)}" fill-opacity="0.35" stroke="none"/>`)
          const hp = hatch(j)
          if (hp) out.push(`<polygon points="${top} ${bottom}" fill="${hp}" pointer-events="none"/>`)
        }
      }
      for (const sg of segs) out.push(`<polyline points="${sg.map((p) => `${f2(p[0])},${f2(p[1])}`).join(' ')}" fill="none" stroke="${col(j)}" stroke-width="2.5" stroke-linejoin="round"${DASH[j % 4] ? ` stroke-dasharray="${DASH[j % 4]}"` : ''}/>`)
      s.values.forEach((v, i) => {
        if (v == null || !Number.isFinite(v) || (log && v <= 0)) return
        const y = sy(stacked ? stack[j][i].y1 : v)
        out.push(marker(j, cx(i), y, nCat > 40 ? 2.5 : 4, col(j), tipAttr(`${s.name}, ${cats[i]}: ${fmtNum(v, 6)}`, order++)))
        out.push(lab(cx(i), y - 9, v))
      })
    })
  } else if (type === 'scatter') {
    head.push('X', ...series.map((s) => s.name))
    rows = cats.map((_, i) => [spec.xNums[i] ?? null, ...series.map((s) => s.values[i])])
    series.forEach((s, j) => {
      s.values.forEach((v, i) => {
        const x = spec.xNums[i]
        if (v == null || x == null || !Number.isFinite(v) || !Number.isFinite(x) || (log && v <= 0)) return
        out.push(marker(j, sxN(x), sy(v), 4, col(j), tipAttr(`${s.name}: x = ${fmtNum(x, 6)}, y = ${fmtNum(v, 6)}`, order++)))
        out.push(lab(sxN(x), sy(v) - 9, v))
      })
    })
  } else if (type === 'hist' && hist) {
    head.push('Bin from', 'Bin to', 'Count')
    rows = hist.counts.map((c, i) => [hist!.edges[i], hist!.edges[i + 1], c])
    stride = hist.counts.length
    hist.counts.forEach((c, i) => {
      const x0 = sxN(hist!.edges[i]), x1 = sxN(hist!.edges[i + 1])
      const y = sy(c), h = Math.max(0, base - y)
      const tip = `${series[0].name}: ${fmtNum(hist!.edges[i], 5)} to ${fmtNum(hist!.edges[i + 1], 5)}${i === hist!.counts.length - 1 ? ' (inclusive)' : ''}, count ${c}`
      out.push(`<rect x="${f2(x0)}" y="${f2(y)}" width="${f2(Math.max(1, x1 - x0 - 1))}" height="${f2(h)}" fill="${col(0)}"${tipAttr(tip, order++)}/>`)
      out.push(lab((x0 + x1) / 2, y - 4, c))
    })
    note = `${hist.counts.length} bins of width ${fmtNum(hist.width, 5)} (${spec.binMode === 'fd' ? 'Freedman-Diaconis' : 'fixed count'}).`
  } else if (type === 'box') {
    head.push('Series', 'N', 'Min', 'Q1', 'Median', 'Q3', 'Max', 'Whisker low', 'Whisker high', 'Outliers')
    rows = series.map((s, j) => { const b = boxes[j]; return b ? [s.name, b.n, b.min, b.q1, b.median, b.q3, b.max, b.whiskerLow, b.whiskerHigh, b.outliers.join(' ')] : [s.name, 0, null, null, null, null, null, null, null, ''] })
    stride = series.length
    const bandB = pw / series.length
    boxes.forEach((b, j) => {
      if (!b) return
      const x = L + bandB * (j + 0.5), bw = Math.min(70, bandB * 0.5)
      const tip = `${series[j].name}: n ${b.n}, min ${fmtNum(b.min)}, Q1 ${fmtNum(b.q1)}, median ${fmtNum(b.median)}, Q3 ${fmtNum(b.q3)}, max ${fmtNum(b.max)}${b.outliers.length ? `, ${b.outliers.length} outlier(s)` : ''}`
      out.push(`<line x1="${f2(x)}" x2="${f2(x)}" y1="${f2(sy(b.whiskerLow))}" y2="${f2(sy(b.whiskerHigh))}" stroke="${INK}" stroke-width="1.5"/>`)
      for (const w of [b.whiskerLow, b.whiskerHigh]) out.push(`<line x1="${f2(x - bw / 4)}" x2="${f2(x + bw / 4)}" y1="${f2(sy(w))}" y2="${f2(sy(w))}" stroke="${INK}" stroke-width="1.5"/>`)
      const bx = `x="${f2(x - bw / 2)}" y="${f2(sy(b.q3))}" width="${f2(bw)}" height="${f2(Math.max(1, sy(b.q1) - sy(b.q3)))}"`
      out.push(`<rect ${bx} fill="${col(j)}" fill-opacity="0.75" stroke="${INK}" stroke-width="1.5"${tipAttr(tip, order++)}/>`)
      const hp = hatch(j)
      if (hp) out.push(`<rect ${bx} fill="${hp}" pointer-events="none"/>`)
      out.push(`<line x1="${f2(x - bw / 2)}" x2="${f2(x + bw / 2)}" y1="${f2(sy(b.median))}" y2="${f2(sy(b.median))}" stroke="#000" stroke-width="3"/>`)
      for (const o of b.outliers) if (!log || o > 0) out.push(`<circle cx="${f2(x)}" cy="${f2(sy(o))}" r="3.5" fill="#fff" stroke="${INK}" stroke-width="1.5"/>`)
    })
    note = 'Box = Q1 to Q3, thick line = median, whiskers reach the furthest point within 1.5 x IQR, circles = outliers.'
  } else if (type === 'pie') {
    const vals = series[0].values
    const sl = pieSlices(vals)
    head.push('Category', series[0].name, 'Share %')
    rows = cats.map((c, i) => [c, vals[i], +(sl[i].frac * 100).toFixed(4)])
    const cxp = L + pw / 2, cyp = T + ph / 2
    const r = Math.max(20, Math.min(pw, ph) / 2 - 8)
    const ri = spec.donut ? r * 0.55 : 0
    const pt = (a: number, rr: number) => `${f2(cxp + Math.cos(a) * rr)} ${f2(cyp + Math.sin(a) * rr)}`
    sl.forEach((s, i) => {
      if (s.frac <= 0) return
      const tip = `${cats[i]}: ${fmtNum(s.value, 6)} (${(s.frac * 100).toFixed(1)}%)`
      let d: string
      if (s.frac >= 0.99999) d = ri ? `M${pt(0, r)}A${r} ${r} 0 1 1 ${pt(Math.PI, r)}A${r} ${r} 0 1 1 ${pt(0, r)}ZM${pt(0, ri)}A${ri} ${ri} 0 1 0 ${pt(Math.PI, ri)}A${ri} ${ri} 0 1 0 ${pt(0, ri)}Z` : `M${pt(0, r)}A${r} ${r} 0 1 1 ${pt(Math.PI, r)}A${r} ${r} 0 1 1 ${pt(0, r)}Z`
      else {
        const large = s.a1 - s.a0 > Math.PI ? 1 : 0
        d = ri ? `M${pt(s.a0, r)}A${r} ${r} 0 ${large} 1 ${pt(s.a1, r)}L${pt(s.a1, ri)}A${ri} ${ri} 0 ${large} 0 ${pt(s.a0, ri)}Z` : `M${cxp} ${cyp}L${pt(s.a0, r)}A${r} ${r} 0 ${large} 1 ${pt(s.a1, r)}Z`
      }
      out.push(`<path d="${d}" fill="${col(i)}" fill-rule="evenodd" stroke="#fff" stroke-width="2"${tipAttr(tip, order++)}/>`)
      const hp = hatch(i)
      if (hp) out.push(`<path d="${d}" fill="${hp}" fill-rule="evenodd" pointer-events="none"/>`)
      if (spec.labels && s.frac > 0.04) {
        const am = (s.a0 + s.a1) / 2, rl = ri ? (r + ri) / 2 : r * 0.65
        out.push(`<text x="${f2(cxp + Math.cos(am) * rl)}" y="${f2(cyp + Math.sin(am) * rl + 4)}" font-family="${FONT}" font-size="11" font-weight="700" text-anchor="middle" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">${(s.frac * 100).toFixed(0)}%</text>`)
      }
    })
    if (series.length > 1) note = 'Pie charts use the first Y column only.'
  }

  // ---- legend
  if (showLegend && !empty) {
    const swatch = (i: number, x: number, y: number) => {
      if (!pieMode && (type === 'line' || type === 'scatter')) {
        return `<line x1="${x}" x2="${x + 22}" y1="${y}" y2="${y}" stroke="${col(i)}" stroke-width="2.5"${type === 'line' && DASH[i % 4] ? ` stroke-dasharray="${DASH[i % 4]}"` : ''}/>${marker(i, x + 11, y, 4, col(i))}`
      }
      const hp = hatch(i)
      return `<rect x="${x}" y="${y - 6}" width="22" height="12" fill="${col(i)}"/>${hp ? `<rect x="${x}" y="${y - 6}" width="22" height="12" fill="${hp}"/>` : ''}`
    }
    if (spec.legend === 'right') {
      legendItems.slice(0, Math.floor(ph / 20)).forEach((l, k) => {
        const y = T + 10 + k * 20
        out.push(swatch(l.i, W - R + 14, y), text(W - R + 42, y + 4, trunc(l.label, 22), { size: 11 }))
      })
    } else {
      const per = Math.max(1, Math.floor((W - 40) / 130))
      legendItems.forEach((l, k) => {
        const x = 20 + (k % per) * 130, y = H - 8 - legendRows * 20 + 12 + Math.floor(k / per) * 20
        out.push(swatch(l.i, x, y), text(x + 28, y + 4, trunc(l.label, 14), { size: 11 }))
      })
    }
  }

  const hasStyle = '<style>.pt:focus{outline:3px solid #111;outline-offset:2px}.pt:hover{opacity:.85}</style>'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}">${hasStyle}<defs>${defs.join('')}</defs>${out.join('')}</svg>`

  let summary = `${spec.title || 'Chart'}: ${type === 'hist' ? 'histogram' : type === 'box' ? 'box plot' : `${type} chart`}`
  if (empty) summary += ', no data.'
  else if (type === 'pie') summary += `, ${nCat} slices. ${cats.slice(0, 5).map((c, i) => `${c} ${(pieSlices(series[0].values)[i].frac * 100).toFixed(1)}%`).join('; ')}.`
  else if (type === 'hist') summary += `, ${hist!.counts.length} bins, tallest bin count ${Math.max(...hist!.counts)}.`
  else {
    summary += `, ${series.length} series, ${nCat} points. `
    summary += series.slice(0, 4).map((s) => {
      const v = s.values.filter((x): x is number => x != null && Number.isFinite(x))
      return v.length ? `${s.name} ranges ${fmtNum(Math.min(...v))} to ${fmtNum(Math.max(...v))}` : `${s.name} has no values`
    }).join('; ') + '.'
  }
  return { svg, summary, head, rows, csv: toCsv(head, rows), stride, note }
}

/** Order categories (and everything aligned with them) by the first series. */
export function sortByFirst<T extends { values: (number | null)[] }>(cats: string[], xNums: (number | null)[], series: T[], mode: 'none' | 'asc' | 'desc'): { cats: string[]; xNums: (number | null)[]; series: T[] } {
  if (mode === 'none' || !series.length) return { cats, xNums, series }
  const idx = cats.map((_, i) => i)
  const key = (i: number) => series[0].values[i]
  idx.sort((a, b) => {
    const x = key(a), y = key(b)
    if (x == null && y == null) return a - b
    if (x == null) return 1
    if (y == null) return -1
    return (mode === 'asc' ? x - y : y - x) || a - b
  })
  return { cats: idx.map((i) => cats[i]), xNums: idx.map((i) => xNums[i] ?? null), series: series.map((s) => ({ ...s, values: idx.map((i) => s.values[i] ?? null) })) }
}
