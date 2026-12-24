/** Approximate RGB -> CMYK maths for the soft-proof tool. Pure, DOM-free. NOT ICC colour management. */

export type Cmyk = { c: number; m: number; y: number; k: number } // each 0..1

export type ProfileId = 'coated' | 'uncoated' | 'newsprint' | 'custom'
export const PROFILES: Record<ProfileId, { label: string; limit: number; paper: [number, number, number] }> = {
  coated: { label: 'Coated 300%', limit: 3, paper: [248, 248, 246] },
  uncoated: { label: 'Uncoated 260%', limit: 2.6, paper: [238, 236, 228] },
  newsprint: { label: 'Newsprint 240%', limit: 2.4, paper: [204, 199, 186] },
  custom: { label: 'Custom', limit: 3, paper: [248, 248, 246] },
}

// Rough reflectance of solid process inks (rgb 0..1). ponytail: fixed ink model, add real ICC (FOGRA/SWOP) when exact print match is needed.
export const INK: Record<'c' | 'm' | 'y' | 'k', [number, number, number]> = {
  c: [0.0, 0.62, 0.88],
  m: [0.84, 0.0, 0.5],
  y: [1.0, 0.93, 0.0],
  k: [0.14, 0.12, 0.12],
}

export const totalInk = (p: Cmyk) => p.c + p.m + p.y + p.k

/** Convert without any limit. gcr 0..1 = how much of the grey component moves to black. */
export function rgbToCmykRaw(r: number, g: number, b: number, gcr = 1): Cmyk {
  const c = 1 - r / 255, m = 1 - g / 255, y = 1 - b / 255
  const k = gcr * Math.min(c, m, y)
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 1 }
  return { c: (c - k) / (1 - k), m: (m - k) / (1 - k), y: (y - k) / (1 - k), k }
}

/** Clamp total ink to limit (0..4) by scaling CMY down; K kept. Result total <= limit. */
export function applyLimit(p: Cmyk, limit: number): Cmyk {
  const k = Math.min(p.k, limit)
  const cmy = p.c + p.m + p.y
  const room = Math.max(0, limit - k)
  if (cmy <= room) return { ...p, k }
  const s = cmy > 0 ? room / cmy : 0
  return { c: p.c * s, m: p.m * s, y: p.y * s, k }
}

export function rgbToCmyk(r: number, g: number, b: number, limit: number, gcr = 1): Cmyk {
  return applyLimit(rgbToCmykRaw(r, g, b, gcr), limit)
}

/** Simulate ink on paper by multiplying ink reflectances. Returns rgb 0..255. */
export function cmykToProof(p: Cmyk, paper: [number, number, number]): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0]
  for (let ch = 0; ch < 3; ch++) {
    let v = paper[ch]
    v *= 1 - p.c * (1 - INK.c[ch])
    v *= 1 - p.m * (1 - INK.m[ch])
    v *= 1 - p.y * (1 - INK.y[ch])
    v *= 1 - p.k * (1 - INK.k[ch])
    out[ch] = Math.round(Math.max(0, Math.min(255, v)))
  }
  return out
}

/** Rich black recipe that respects the limit: K 100 plus up to 60/40/40 CMY. */
export function richBlack(limit: number): Cmyk {
  return applyLimit({ c: 0.6, m: 0.4, y: 0.4, k: 1 }, limit)
}

export const pct = (v: number) => Math.round(v * 100)

export type View = 'original' | 'proof' | 'c' | 'm' | 'y' | 'k' | 'coverage'

export interface RenderOpts {
  view: View
  limit: number
  gcr: number
  paper: [number, number, number]
  tinted: boolean
}

/** Render a view of RGBA pixels. Returns new RGBA buffer and the share of pixels over the limit (0..1). */
export function renderView(src: Uint8ClampedArray, o: RenderOpts): { data: Uint8ClampedArray; over: number } {
  const out = new Uint8ClampedArray(src.length)
  const n = src.length / 4
  let over = 0
  for (let i = 0; i < n; i++) {
    const j = i * 4
    const r = src[j], g = src[j + 1], b = src[j + 2], a = src[j + 3]
    out[j + 3] = a
    const raw = rgbToCmykRaw(r, g, b, o.gcr)
    const tot = totalInk(raw)
    const isOver = tot > o.limit + 1e-6
    if (isOver) over++
    if (o.view === 'original') { out[j] = r; out[j + 1] = g; out[j + 2] = b; continue }
    if (o.view === 'coverage') {
      const grey = Math.round(255 - Math.min(1, tot / 4) * 200)
      if (isOver) { out[j] = 230; out[j + 1] = 30; out[j + 2] = 30 } else { out[j] = grey; out[j + 1] = grey; out[j + 2] = grey }
      continue
    }
    const p = applyLimit(raw, o.limit)
    if (o.view === 'proof') {
      const q = cmykToProof(p, o.paper)
      out[j] = q[0]; out[j + 1] = q[1]; out[j + 2] = q[2]
      continue
    }
    const v = p[o.view]
    if (o.tinted) {
      const ink = INK[o.view]
      for (let ch = 0; ch < 3; ch++) out[j + ch] = Math.round(o.paper[ch] * (1 - v * (1 - ink[ch])))
    } else {
      const grey = Math.round(255 * (1 - v))
      out[j] = out[j + 1] = out[j + 2] = grey
    }
  }
  return { data: out, over: n ? over / n : 0 }
}
