// Journey & empathy map: pure data model, emotion curve maths, CSV, JSON and SVG export. No DOM.

export const ROW_KEYS = ['actions', 'thoughts', 'pains', 'opportunities'] as const
export type RowKey = (typeof ROW_KEYS)[number]

export interface Journey {
  title: string
  stages: string[]
  cells: Record<RowKey, string[]>
  /** One integer per stage, -2 (very negative) to +2 (very positive). */
  emotions: number[]
}

export const MAX_STAGES = 10
export const ROW_LABELS: Record<RowKey | 'emotions', { en: string; id: string }> = {
  actions: { en: 'Actions', id: 'Tindakan' },
  thoughts: { en: 'Thoughts', id: 'Pikiran' },
  emotions: { en: 'Emotion (-2 to +2)', id: 'Emosi (-2 sampai +2)' },
  pains: { en: 'Pain points', id: 'Titik nyeri' },
  opportunities: { en: 'Opportunities', id: 'Peluang' },
}

/** Clamp to -2..+2, round to integer, NaN becomes 0. */
export function normalizeEmotion(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.max(-2, Math.min(2, Math.round(n)))
}

export function exampleJourney(): Journey {
  return {
    title: 'Online order: first purchase',
    stages: ['Discover', 'Compare', 'Checkout', 'Delivery', 'Review'],
    cells: {
      actions: ['Searches for a product', 'Opens three shop pages', 'Fills in address and pays', 'Tracks the parcel', 'Writes a rating'],
      thoughts: ['Is this shop trustworthy?', 'Which price is fair?', 'Is the form too long?', 'When will it arrive?', 'Would I buy again?'],
      pains: ['Too many ads in results', 'Shipping cost shown late', 'Forced account creation', 'No delivery estimate', 'Rating button hard to find'],
      opportunities: ['Clear trust badges', 'Show total cost early', 'Guest checkout', 'Live tracking link', 'Ask for rating in email'],
    },
    emotions: [0, 1, -1, -2, 1],
  }
}

export function emptyJourney(): Journey {
  return { title: '', stages: ['Stage 1'], cells: { actions: [''], thoughts: [''], pains: [''], opportunities: [''] }, emotions: [0] }
}

/** Keep every row the same length as stages. Used after add, remove or import. */
export function fitRows(j: Journey): Journey {
  const n = j.stages.length
  const fit = (a: string[]) => Array.from({ length: n }, (_, i) => a[i] ?? '')
  const cells = { actions: fit(j.cells.actions), thoughts: fit(j.cells.thoughts), pains: fit(j.cells.pains), opportunities: fit(j.cells.opportunities) }
  const emotions = Array.from({ length: n }, (_, i) => normalizeEmotion(j.emotions[i] ?? 0))
  return { ...j, cells, emotions }
}

export interface CurvePoint { x: number; y: number; score: number }

/**
 * Emotion curve points. Stages spread evenly across width (inside pad). Score +2 is the top edge, -2 the bottom.
 * Formula: y = pad + (2 - score) / 4 * (height - 2*pad).
 */
export function emotionPoints(scores: number[], width: number, height: number, pad = 12): CurvePoint[] {
  const n = scores.length
  const innerW = width - 2 * pad
  const innerH = height - 2 * pad
  return scores.map((raw, i) => {
    const score = normalizeEmotion(raw)
    const x = n === 1 ? width / 2 : pad + (i * innerW) / (n - 1)
    const y = pad + ((2 - score) / 4) * innerH
    return { x, y, score }
  })
}

export function pointsAttr(points: CurvePoint[]): string {
  return points.map((p) => `${round(p.x)},${round(p.y)}`).join(' ')
}

function round(n: number): number {
  return Math.round(n * 100) / 100
}

/** RFC 4180 cell: quote when needed, double inner quotes. */
export function csvCell(v: string | number): string {
  const s = String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function journeyToCsv(j: Journey): string {
  const head = ['Row', ...j.stages].map(csvCell).join(',')
  const lines = [head]
  lines.push(['Emotion', ...j.emotions].map(csvCell).join(','))
  for (const k of ROW_KEYS) lines.push([ROW_LABELS[k].en, ...j.cells[k]].map(csvCell).join(','))
  return lines.join('\r\n') + '\r\n'
}

export function journeyToJson(j: Journey): string {
  return JSON.stringify({ format: 'gawe-journey', version: 1, ...j }, null, 2)
}

export type ParseResult = { ok: true; journey: Journey } | { ok: false; error: string }

const isStr = (v: unknown): v is string => typeof v === 'string'

/** Reads a file saved by journeyToJson. Never throws. */
export function parseJourneyJson(text: string): ParseResult {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return { ok: false, error: 'Not valid JSON.' } }
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'File is not a journey object.' }
  const o = raw as Record<string, unknown>
  if (o.format !== 'gawe-journey') return { ok: false, error: 'Missing format marker gawe-journey.' }
  if (!Array.isArray(o.stages) || o.stages.length < 1 || o.stages.length > MAX_STAGES || !o.stages.every(isStr)) {
    return { ok: false, error: `Stages must be 1 to ${MAX_STAGES} text values.` }
  }
  const cells = (o.cells ?? {}) as Record<string, unknown>
  const out = { actions: [] as string[], thoughts: [] as string[], pains: [] as string[], opportunities: [] as string[] }
  for (const k of ROW_KEYS) {
    const v = cells[k]
    if (v !== undefined && (!Array.isArray(v) || !v.every(isStr))) return { ok: false, error: `Row "${k}" must be a list of text.` }
    out[k] = (v as string[] | undefined) ?? []
  }
  const emotions = Array.isArray(o.emotions) ? o.emotions.map((e) => normalizeEmotion(Number(e))) : []
  const journey = fitRows({
    title: isStr(o.title) ? o.title : '',
    stages: o.stages as string[],
    cells: out,
    emotions,
  })
  return { ok: true, journey }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const clip = (s: string, n = 40) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

/**
 * Static SVG of the whole map (grid + emotion curve) for PNG export.
 * ponytail: cells are clipped to 40 chars with no wrapping, add foreignObject wrapping when long text matters.
 */
export function journeySvg(j: Journey): string {
  const colW = 190
  const labelW = 150
  const rowH = 64
  const headH = 56
  const curveH = 120
  const n = j.stages.length
  const width = labelW + n * colW + 20
  const rows = ROW_KEYS.length
  const height = headH + rows * rowH + curveH + 40
  const parts: string[] = []
  parts.push(`<rect width="${width}" height="${height}" fill="#ffffff"/>`)
  parts.push(`<text x="16" y="28" font-family="sans-serif" font-size="18" font-weight="bold" fill="#111">${esc(clip(j.title || 'Journey map', 80))}</text>`)
  j.stages.forEach((s, i) => {
    const x = labelW + i * colW
    parts.push(`<rect x="${x}" y="${headH - 36}" width="${colW}" height="36" fill="#eef2ff" stroke="#c7d2fe"/>`)
    parts.push(`<text x="${x + 8}" y="${headH - 13}" font-family="sans-serif" font-size="14" font-weight="bold" fill="#111">${esc(clip(s, 26))}</text>`)
  })
  ROW_KEYS.forEach((k, r) => {
    const y = headH + r * rowH
    parts.push(`<text x="8" y="${y + 24}" font-family="sans-serif" font-size="13" fill="#444">${esc(ROW_LABELS[k].en)}</text>`)
    j.cells[k].forEach((c, i) => {
      const x = labelW + i * colW
      parts.push(`<rect x="${x}" y="${y}" width="${colW}" height="${rowH}" fill="none" stroke="#e5e7eb"/>`)
      parts.push(`<text x="${x + 8}" y="${y + 22}" font-family="sans-serif" font-size="13" fill="#111">${esc(clip(c))}</text>`)
    })
  })
  const top = headH + rows * rowH + 20
  const pts = emotionPoints(j.emotions, width - labelW - 20, curveH, 14)
  parts.push(`<text x="8" y="${top + 30}" font-family="sans-serif" font-size="13" fill="#444">${esc(ROW_LABELS.emotions.en)}</text>`)
  parts.push(`<g transform="translate(${labelW},${top})"><line x1="0" y1="${curveH / 2}" x2="${width - labelW - 20}" y2="${curveH / 2}" stroke="#d1d5db" stroke-dasharray="4 4"/>`)
  parts.push(`<polyline points="${pointsAttr(pts)}" fill="none" stroke="#4f46e5" stroke-width="2.5"/>`)
  for (const p of pts) parts.push(`<circle cx="${round(p.x)}" cy="${round(p.y)}" r="4" fill="#4f46e5"/>`)
  parts.push('</g>')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join('')}</svg>`
}
