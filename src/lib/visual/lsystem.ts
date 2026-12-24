/** L-system expansion, turtle interpretation and SVG export. Pure, no DOM. */
import { mulberry32 } from './spiro.ts'

export const MAX_SEGMENTS = 200_000
const MAX_SYMBOLS = 3_000_000
export const DRAW = 'FG'
const MOVE = 'fg'

export interface Alt { to: string; w: number }
export type Rules = Record<string, Alt[]>

/** Lines like `F=FF+[+F-F]`, optional weight `F=0.4:F[+F]F`. Repeated left sides become stochastic choices. */
export function parseRules(text: string): { rules: Rules; errors: string[] } {
  const rules: Rules = {}, errors: string[] = []
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/\s+/g, '')
    if (!line) return
    const m = /^(.)(?:=|->|→)(?:(\d*\.?\d+):)?(.*)$/.exec(line)
    if (!m) { errors.push(`Line ${i + 1}: use  X=rule  or  X=0.5:rule`); return }
    ;(rules[m[1]] ??= []).push({ to: m[3], w: m[2] ? Math.max(0, Number(m[2])) : 1 })
  })
  return { rules, errors }
}

export const countDraw = (s: string): number => { let n = 0; for (let i = 0; i < s.length; i++) if (DRAW.includes(s[i])) n++; return n }

export interface Expansion { str: string; done: number; capped: boolean }

export function expand(axiom: string, rules: Rules, iterations: number, seed = 1, maxSegments = MAX_SEGMENTS): Expansion {
  const rng = mulberry32(seed)
  let cur = axiom, done = 0, capped = false
  for (let it = 0; it < iterations; it++) {
    const parts: string[] = []
    let len = 0, over = false
    for (let i = 0; i < cur.length; i++) {
      const alts = rules[cur[i]]
      let out = cur[i]
      if (alts?.length) {
        if (alts.length === 1) out = alts[0].to
        else {
          const tot = alts.reduce((s, a) => s + a.w, 0) || 1
          let r = rng() * tot
          out = alts[alts.length - 1].to
          for (const a of alts) { if ((r -= a.w) < 0) { out = a.to; break } }
        }
      }
      parts.push(out); len += out.length
      if (len > MAX_SYMBOLS) { over = true; break }
    }
    const next = over ? '' : parts.join('')
    if (over || countDraw(next) > maxSegments) { capped = true; break }
    cur = next; done++
  }
  return { str: cur, done, capped }
}

export interface Turtle {
  /** x1,y1,x2,y2,depth per segment */
  segs: Float32Array
  count: number
  maxDepth: number
  bbox: { minX: number; minY: number; maxX: number; maxY: number }
}

export function turtle(str: string, angleDeg: number, wind?: { amp: number; t: number }): Turtle {
  const da = (angleDeg * Math.PI) / 180, amp = wind ? (wind.amp * Math.PI) / 180 : 0
  const segs = new Float32Array(Math.max(1, countDraw(str)) * 5)
  let n = 0, x = 0, y = 0, a = -Math.PI / 2, depth = 0, maxDepth = 0
  let minX = 0, minY = 0, maxX = 0, maxY = 0
  const stack: number[] = []
  const grow = () => { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y }
  for (let i = 0; i < str.length; i++) {
    const c = str[i]
    if (DRAW.includes(c) || MOVE.includes(c)) {
      const nx = x + Math.cos(a), ny = y + Math.sin(a)
      if (DRAW.includes(c)) { segs[n++] = x; segs[n++] = y; segs[n++] = nx; segs[n++] = ny; segs[n++] = depth }
      x = nx; y = ny; grow()
    } else if (c === '+') a -= da
    else if (c === '-') a += da
    else if (c === '|') a += Math.PI
    else if (c === '[') {
      stack.push(x, y, a, depth)
      depth++; if (depth > maxDepth) maxDepth = depth
      if (amp) a += amp * Math.sin(wind!.t + depth * 0.8) * Math.min(depth, 6) / 6
    } else if (c === ']' && stack.length) { depth = stack.pop()!; a = stack.pop()!; y = stack.pop()!; x = stack.pop()! }
  }
  return { segs, count: n / 5, maxDepth, bbox: { minX, minY, maxX, maxY } }
}

/** Colour/width bucket per segment: bracket depth, or progress along the path when there are no branches. */
export const BUCKETS = 24
export function bucketOf(t: Turtle, i: number): number {
  if (t.maxDepth > 0) return Math.min(t.segs[i * 5 + 4], 40)
  return Math.min(BUCKETS - 1, Math.floor((i / Math.max(1, t.count)) * BUCKETS))
}
export const bucketCount = (t: Turtle): number => (t.maxDepth > 0 ? Math.min(t.maxDepth, 40) + 1 : BUCKETS)

export interface View { s: number; ox: number; oy: number }
export function fitView(bb: Turtle['bbox'], w: number, h: number, pad = 0.06): View {
  const bw = Math.max(1e-6, bb.maxX - bb.minX), bh = Math.max(1e-6, bb.maxY - bb.minY)
  const s = Math.min((w * (1 - 2 * pad)) / bw, (h * (1 - 2 * pad)) / bh)
  return { s, ox: (w - bw * s) / 2 - bb.minX * s, oy: (h - bh * s) / 2 - bb.minY * s }
}

export interface Style { c1: string; c2: string; width: number; taper: number; bg: string }
const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16))
  const x = p(a), y = p(b)
  return '#' + x.map((v, k) => Math.round(v + (y[k] - v) * t).toString(16).padStart(2, '0')).join('')
}
export const bucketColor = (st: Style, b: number, nb: number): string => mix(st.c1, st.c2, nb > 1 ? b / (nb - 1) : 0)
/** taper 0..1: how much thinner the deepest layer is than the first. */
export const bucketWidth = (st: Style, b: number, nb: number): number => Math.max(0.3, st.width * (1 - st.taper * (nb > 1 ? b / (nb - 1) : 0)))

const f2 = (v: number) => String(Math.round(v * 100) / 100)

/** One Inkscape layer per bucket so a pen plotter can run them as separate colours. */
export function lsystemSvg(t: Turtle, v: View, w: number, h: number, st: Style): string {
  const nb = bucketCount(t), paths: string[][] = Array.from({ length: nb }, () => [])
  for (let i = 0; i < t.count; i++) {
    const s = t.segs, k = i * 5
    paths[bucketOf(t, i)].push(`M${f2(s[k] * v.s + v.ox)} ${f2(s[k + 1] * v.s + v.oy)}L${f2(s[k + 2] * v.s + v.ox)} ${f2(s[k + 3] * v.s + v.oy)}`)
  }
  const groups = paths.map((p, b) => p.length ? `<g id="layer-${b}" inkscape:groupmode="layer" inkscape:label="layer ${b}" fill="none" stroke="${bucketColor(st, b, nb)}" stroke-width="${f2(bucketWidth(st, b, nb))}" stroke-linecap="round" stroke-linejoin="round"><path d="${p.join('')}"/></g>` : '').filter(Boolean)
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n<rect width="${w}" height="${h}" fill="${st.bg}"/>\n${groups.join('\n')}\n</svg>`
}

export interface Preset { name: string; axiom: string; rules: string; angle: number; iterations: number; seed?: number }
export const PRESETS: Preset[] = [
  { name: 'Fractal plant', axiom: 'X', rules: 'X=F+[[X]-X]-F[-FX]+X\nF=FF', angle: 25, iterations: 5 },
  { name: 'Binary tree', axiom: 'X', rules: 'X=F[-X][+X]\nF=FF', angle: 22, iterations: 7 },
  { name: 'Bush', axiom: 'Y', rules: 'X=X[-FFF][+FFF]FX\nY=YFX[+Y][-Y]', angle: 25.7, iterations: 6 },
  { name: 'Stochastic weed', axiom: 'F', rules: 'F=0.33:F[+F]F[-F]F\nF=0.33:F[+F]F\nF=0.34:F[-F]F', angle: 25.7, iterations: 5 },
  { name: 'Koch snowflake', axiom: 'F++F++F', rules: 'F=F-F++F-F', angle: 60, iterations: 4 },
  { name: 'Sierpinski', axiom: 'F-G-G', rules: 'F=F-G+F+G-F\nG=GG', angle: 120, iterations: 6 },
  { name: 'Dragon curve', axiom: 'FX', rules: 'X=X+YF+\nY=-FX-Y', angle: 90, iterations: 12 },
  { name: 'Hilbert curve', axiom: 'A', rules: 'A=+BF-AFA-FB+\nB=-AF+BFB+FA-', angle: 90, iterations: 5 },
]
