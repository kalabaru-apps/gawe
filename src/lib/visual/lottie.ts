/** Lottie JSON helpers: validation, colour extraction/replacement, frame lists. DOM-free. */

export type LottieData = Record<string, unknown> & { v: string; fr: number; ip: number; op: number; w: number; h: number; layers: unknown[] }
type Obj = Record<string, unknown>

export type Validation = { ok: true; data: LottieData } | { ok: false; error: string }

/** Parse and validate a Lottie JSON string. Never throws. */
export function parseLottie(text: string): Validation {
  let json: unknown
  try { json = JSON.parse(text) } catch { return { ok: false, error: 'This is not valid JSON. Paste or open a Lottie .json file.' } }
  return validateLottie(json)
}

export function validateLottie(json: unknown): Validation {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return { ok: false, error: 'This JSON is not a Lottie animation (expected an object).' }
  const o = json as Obj
  const missing = ['v', 'fr', 'ip', 'op', 'w', 'h', 'layers'].filter((k) => o[k] === undefined)
  if (missing.length) return { ok: false, error: `Not a Lottie file. Missing: ${missing.join(', ')}.` }
  const num = (k: string) => typeof o[k] === 'number' && Number.isFinite(o[k] as number)
  if (!num('fr') || (o.fr as number) <= 0) return { ok: false, error: 'Lottie frame rate "fr" must be a positive number.' }
  if (!num('ip') || !num('op') || (o.op as number) <= (o.ip as number)) return { ok: false, error: 'Lottie frame range is invalid: "op" must be greater than "ip".' }
  if (!num('w') || !num('h') || (o.w as number) <= 0 || (o.h as number) <= 0) return { ok: false, error: 'Lottie size "w" and "h" must be positive numbers.' }
  if (!Array.isArray(o.layers)) return { ok: false, error: 'Lottie "layers" must be a list.' }
  return { ok: true, data: json as LottieData }
}

export function lottieInfo(d: LottieData) {
  const frames = d.op - d.ip
  return {
    w: d.w, h: d.h, fps: d.fr, frames,
    seconds: frames / d.fr,
    layers: d.layers.length,
    assets: Array.isArray(d.assets) ? d.assets.length : 0,
  }
}

const isNumArr = (v: unknown): v is number[] => Array.isArray(v) && v.length >= 3 && v.every((x) => typeof x === 'number')

/**
 * Every [r,g,b,a] array used as a solid fill/stroke colour (static values and keyframes), by reference.
 * ponytail: solid fill/stroke only, add gradient stops and solid-layer "sc" when needed.
 */
export function colorSlots(root: unknown): number[][] {
  const out: number[][] = []
  const walk = (n: unknown) => {
    if (Array.isArray(n)) { for (const x of n) walk(x); return }
    if (!n || typeof n !== 'object') return
    const o = n as Obj
    if ((o.ty === 'fl' || o.ty === 'st') && o.c && typeof o.c === 'object') {
      const k = (o.c as Obj).k
      if (isNumArr(k)) out.push(k)
      else if (Array.isArray(k)) {
        for (const kf of k) {
          if (!kf || typeof kf !== 'object') continue
          const f = kf as Obj
          if (isNumArr(f.s)) out.push(f.s)
          if (isNumArr(f.e)) out.push(f.e)
        }
      }
    }
    for (const key in o) walk(o[key])
  }
  walk(root)
  return out
}

// ponytail: values above 1 are treated as 0..255, add other scales if a file needs it.
const scaleOf = (c: number[]) => (Math.max(c[0], c[1], c[2]) > 1 ? 1 : 255)
const to8 = (v: number, s: number) => Math.max(0, Math.min(255, Math.round(v * s)))

export function lottieToHex(c: number[]): string {
  const s = scaleOf(c)
  return '#' + [0, 1, 2].map((i) => to8(c[i], s).toString(16).padStart(2, '0')).join('')
}

export function hexToLottie(hex: string, alpha = 1): number[] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const n = m ? parseInt(m[1], 16) : 0
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, alpha]
}

export const normHex = (h: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(h.trim()); return m ? '#' + m[1].toLowerCase() : null }

/** Unique colours with usage counts, most used first. */
export function extractColors(d: unknown): { hex: string; count: number }[] {
  const map = new Map<string, number>()
  for (const c of colorSlots(d)) { const h = lottieToHex(c); map.set(h, (map.get(h) ?? 0) + 1) }
  return [...map].map(([hex, count]) => ({ hex, count })).sort((a, b) => b.count - a.count)
}

/** New animation with every `from` colour swapped for `to`. Alpha is kept. Input is not modified. */
export function replaceColor<T>(d: T, from: string, to: string): T {
  const clone = JSON.parse(JSON.stringify(d)) as T
  const [r, g, b] = hexToLottie(to)
  for (const c of colorSlots(clone)) {
    if (lottieToHex(c) !== from) continue
    const s = scaleOf(c) === 1 ? 255 : 1
    c[0] = r * s; c[1] = g * s; c[2] = b * s
  }
  return clone
}

/** Frame numbers (0-based from ip) to render for a sequence at outFps, capped. */
export function frameList(totalFrames: number, fr: number, outFps: number, cap = 300): number[] {
  const step = fr / Math.max(0.1, outFps)
  const n = Math.max(1, Math.min(cap, Math.floor(totalFrames / step + 1e-9)))
  return Array.from({ length: n }, (_, i) => Math.min(totalFrames - 1, i * step))
}

/** Small hand-written animation: a bouncing ball with a pulsing ring. */
export const SAMPLE_LOTTIE = {
  v: '5.7.0', fr: 30, ip: 0, op: 60, w: 240, h: 240, nm: 'Bouncing ball', ddd: 0, assets: [],
  layers: [
    {
      ddd: 0, ind: 1, ty: 4, nm: 'ball', sr: 1, ip: 0, op: 60, st: 0, bm: 0,
      ks: {
        o: { a: 0, k: 100 }, r: { a: 0, k: 0 }, a: { a: 0, k: [0, 0, 0] }, s: { a: 0, k: [100, 100, 100] },
        p: {
          a: 1,
          k: [
            { t: 0, s: [120, 60, 0], i: { x: 0.45, y: 1 }, o: { x: 0.55, y: 0 } },
            { t: 30, s: [120, 160, 0], i: { x: 0.45, y: 1 }, o: { x: 0.55, y: 0 } },
            { t: 60, s: [120, 60, 0] },
          ],
        },
      },
      shapes: [{
        ty: 'gr', nm: 'ball',
        it: [
          { ty: 'el', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [64, 64] } },
          { ty: 'fl', c: { a: 0, k: [0.388, 0.4, 0.945, 1] }, o: { a: 0, k: 100 }, r: 1 },
          { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
        ],
      }],
    },
    {
      ddd: 0, ind: 2, ty: 4, nm: 'ring', sr: 1, ip: 0, op: 60, st: 0, bm: 0,
      ks: {
        o: { a: 0, k: 100 }, r: { a: 0, k: 0 }, p: { a: 0, k: [120, 200, 0] }, a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [60, 60, 100], i: { x: 0.45, y: 1 }, o: { x: 0.55, y: 0 } },
            { t: 30, s: [110, 110, 100], i: { x: 0.45, y: 1 }, o: { x: 0.55, y: 0 } },
            { t: 60, s: [60, 60, 100] },
          ],
        },
      },
      shapes: [{
        ty: 'gr', nm: 'ring',
        it: [
          { ty: 'el', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [70, 20] } },
          { ty: 'st', c: { a: 0, k: [0.067, 0.094, 0.153, 1] }, o: { a: 0, k: 100 }, w: { a: 0, k: 4 }, lc: 2, lj: 2 },
          { ty: 'fl', c: { a: 0, k: [0.929, 0.949, 0.996, 1] }, o: { a: 0, k: 100 }, r: 1 },
          { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
        ],
      }],
    },
  ],
} as unknown as LottieData
