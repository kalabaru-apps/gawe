// SVG path `d` parser, affine transform and serializer. Pure, no DOM.
// Output is always absolute commands. Arcs stay arcs (radii and sweep are recomputed exactly).

export interface Pt { x: number; y: number }

/** Normalised segment. `cmd` is the letter as written (e.g. 'c', 'H', 'S') for the command list. */
export type Seg =
  | { op: 'M' | 'L'; cmd: string; x: number; y: number }
  | { op: 'C'; cmd: string; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { op: 'Q'; cmd: string; x1: number; y1: number; x: number; y: number }
  | { op: 'A'; cmd: string; rx: number; ry: number; rot: number; large: boolean; sweep: boolean; x: number; y: number }
  | { op: 'Z'; cmd: string }

export interface ParseResult { segs: Seg[]; error: string | null }

const ARGC: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }
const NUM = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y

/** Parse a path `d` string. Returns segments with absolute coordinates, or an error message. */
export function parsePath(d: string): ParseResult {
  const segs: Seg[] = []
  let i = 0
  let cx = 0
  let cy = 0
  let sx = 0
  let sy = 0
  let ctrl: { x: number; y: number; kind: 'C' | 'Q' } | null = null
  let cmd = ''

  const skip = () => { while (i < d.length && /[\s,]/.test(d[i])) i++ }
  const num = (): number | null => {
    skip()
    NUM.lastIndex = i
    const m = NUM.exec(d)
    if (!m) return null
    i = NUM.lastIndex
    return Number(m[0])
  }
  // Arc flags are single 0/1 digits and may be written without separators ("0 0110 10").
  const flag = (): number | null => {
    skip()
    const c = d[i]
    if (c !== '0' && c !== '1') return null
    i++
    return Number(c)
  }

  skip()
  while (i < d.length) {
    const ch = d[i]
    let explicit = false
    if (/[MmLlHhVvCcSsQqTtAaZz]/.test(ch)) {
      cmd = ch
      explicit = true
      i++
    } else if (!/[-+.\d]/.test(ch) || !cmd) {
      return fail(segs, `Unexpected "${ch}" at position ${i + 1}`)
    }
    const up = cmd.toUpperCase()
    const rel = cmd !== up
    if (segs.length === 0 && up !== 'M') return fail(segs, 'Path must start with M or m')
    if (up === 'Z') {
      if (!explicit) return fail(segs, `Unexpected number after Z at position ${i + 1}`)
      segs.push({ op: 'Z', cmd })
      cx = sx
      cy = sy
      ctrl = null
      skip()
      continue
    }
    // Repeated pairs after M are implicit L (or l).
    const eff = up === 'M' && !explicit ? 'L' : up
    const disp = up === 'M' && !explicit ? (rel ? 'l' : 'L') : cmd
    const args: number[] = []
    for (let k = 0; k < ARGC[up]; k++) {
      const isFlag = up === 'A' && (k === 3 || k === 4)
      const v = isFlag ? flag() : num()
      if (v === null) return fail(segs, `Missing number for ${up} at position ${i + 1}`)
      args.push(v)
    }
    const ox = rel ? cx : 0
    const oy = rel ? cy : 0
    switch (eff) {
      case 'M':
      case 'L': {
        const x = args[0] + ox
        const y = args[1] + oy
        segs.push({ op: eff, cmd: disp, x, y })
        cx = x; cy = y; ctrl = null
        if (eff === 'M') { sx = x; sy = y }
        break
      }
      case 'H': {
        const x = args[0] + ox
        segs.push({ op: 'L', cmd: disp, x, y: cy })
        cx = x; ctrl = null
        break
      }
      case 'V': {
        const y = args[0] + oy
        segs.push({ op: 'L', cmd: disp, x: cx, y })
        cy = y; ctrl = null
        break
      }
      case 'C':
      case 'S': {
        let x1 = args[0] + ox
        let y1 = args[1] + oy
        const x2 = args[eff === 'C' ? 2 : 0] + ox
        const y2 = args[eff === 'C' ? 3 : 1] + oy
        const x = args[eff === 'C' ? 4 : 2] + ox
        const y = args[eff === 'C' ? 5 : 3] + oy
        if (eff === 'S') {
          // First control point is the reflection of the previous C control point, else the current point.
          x1 = ctrl && ctrl.kind === 'C' ? 2 * cx - ctrl.x : cx
          y1 = ctrl && ctrl.kind === 'C' ? 2 * cy - ctrl.y : cy
        }
        segs.push({ op: 'C', cmd: disp, x1, y1, x2, y2, x, y })
        ctrl = { x: x2, y: y2, kind: 'C' }
        cx = x; cy = y
        break
      }
      case 'Q':
      case 'T': {
        let x1 = args[0] + ox
        let y1 = args[1] + oy
        const x = args[eff === 'Q' ? 2 : 0] + ox
        const y = args[eff === 'Q' ? 3 : 1] + oy
        if (eff === 'T') {
          x1 = ctrl && ctrl.kind === 'Q' ? 2 * cx - ctrl.x : cx
          y1 = ctrl && ctrl.kind === 'Q' ? 2 * cy - ctrl.y : cy
        }
        segs.push({ op: 'Q', cmd: disp, x1, y1, x, y })
        ctrl = { x: x1, y: y1, kind: 'Q' }
        cx = x; cy = y
        break
      }
      case 'A': {
        const x = args[5] + ox
        const y = args[6] + oy
        segs.push({
          op: 'A', cmd: disp, rx: Math.abs(args[0]), ry: Math.abs(args[1]), rot: args[2],
          large: args[3] === 1, sweep: args[4] === 1, x, y,
        })
        cx = x; cy = y; ctrl = null
        break
      }
    }
    skip()
  }
  return { segs, error: null }
}

function fail(segs: Seg[], error: string): ParseResult {
  return { segs, error }
}

export interface Transform {
  tx: number
  ty: number
  /** scale x and y, applied before rotation and flips */
  sx: number
  sy: number
  /** degrees, clockwise on screen */
  rotate: number
  flipX: boolean
  flipY: boolean
}

export const IDENTITY: Transform = { tx: 0, ty: 0, sx: 1, sy: 1, rotate: 0, flipX: false, flipY: false }

/** Linear part A = R(rotate) * diag(sx * flip, sy * flip). Returns [[a b],[c d]]. */
function linear(t: Transform) {
  const fx = (t.flipX ? -1 : 1) * t.sx
  const fy = (t.flipY ? -1 : 1) * t.sy
  const r = (t.rotate * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return { a: c * fx, b: -s * fy, c: s * fx, d: c * fy }
}

/** Apply the transform. Arc radii and rotation come from the exact ellipse transform; sweep flips when det < 0. */
export function transformSegs(segs: Seg[], t: Transform): Seg[] {
  const A = linear(t)
  const p = (x: number, y: number): Pt => ({ x: A.a * x + A.b * y + t.tx, y: A.c * x + A.d * y + t.ty })
  const det = A.a * A.d - A.b * A.c
  return segs.map((s): Seg => {
    switch (s.op) {
      case 'Z':
        return s
      case 'M':
      case 'L': {
        const q = p(s.x, s.y)
        return { ...s, x: q.x, y: q.y }
      }
      case 'C': {
        const c1 = p(s.x1, s.y1)
        const c2 = p(s.x2, s.y2)
        const e = p(s.x, s.y)
        return { ...s, x1: c1.x, y1: c1.y, x2: c2.x, y2: c2.y, x: e.x, y: e.y }
      }
      case 'Q': {
        const c1 = p(s.x1, s.y1)
        const e = p(s.x, s.y)
        return { ...s, x1: c1.x, y1: c1.y, x: e.x, y: e.y }
      }
      case 'A': {
        // M = A * R(phi) * diag(rx, ry); the new ellipse is M * unit circle. B = M Mᵀ gives its axes.
        const phi = (s.rot * Math.PI) / 180
        const cp = Math.cos(phi)
        const sp = Math.sin(phi)
        const m00 = (A.a * cp + A.b * sp) * s.rx
        const m01 = (-A.a * sp + A.b * cp) * s.ry
        const m10 = (A.c * cp + A.d * sp) * s.rx
        const m11 = (-A.c * sp + A.d * cp) * s.ry
        const pa = m00 * m00 + m01 * m01
        const pb = m00 * m10 + m01 * m11
        const pc = m10 * m10 + m11 * m11
        const mean = (pa + pc) / 2
        const spread = Math.sqrt(((pa - pc) / 2) ** 2 + pb * pb)
        const e = p(s.x, s.y)
        return {
          ...s,
          rx: Math.sqrt(mean + spread),
          ry: Math.sqrt(Math.max(0, mean - spread)),
          rot: (0.5 * Math.atan2(2 * pb, pa - pc) * 180) / Math.PI,
          sweep: det < 0 ? !s.sweep : s.sweep,
          x: e.x,
          y: e.y,
        }
      }
    }
  })
}

/** Round to 3 decimals and drop the sign of zero. */
export function fmt(n: number): string {
  const r = Math.round(n * 1000) / 1000
  return r === 0 ? '0' : String(r)
}

/** Serialize to an absolute `d` string. */
export function serialize(segs: Seg[]): string {
  return segs.map((s) => {
    switch (s.op) {
      case 'M': return `M${fmt(s.x)} ${fmt(s.y)}`
      case 'L': return `L${fmt(s.x)} ${fmt(s.y)}`
      case 'C': return `C${fmt(s.x1)} ${fmt(s.y1)} ${fmt(s.x2)} ${fmt(s.y2)} ${fmt(s.x)} ${fmt(s.y)}`
      case 'Q': return `Q${fmt(s.x1)} ${fmt(s.y1)} ${fmt(s.x)} ${fmt(s.y)}`
      case 'A': return `A${fmt(s.rx)} ${fmt(s.ry)} ${fmt(s.rot)} ${s.large ? 1 : 0} ${s.sweep ? 1 : 0} ${fmt(s.x)} ${fmt(s.y)}`
      case 'Z': return 'Z'
    }
  }).join(' ')
}

/** Anchor points (segment ends) and handle lines (anchor to control point) for drawing. */
export function anchorsAndHandles(segs: Seg[]): { anchors: Pt[]; handles: [Pt, Pt][] } {
  const anchors: Pt[] = []
  const handles: [Pt, Pt][] = []
  let cx = 0
  let cy = 0
  let sx = 0
  let sy = 0
  for (const s of segs) {
    if (s.op === 'Z') { cx = sx; cy = sy; continue }
    if (s.op === 'C') {
      handles.push([{ x: cx, y: cy }, { x: s.x1, y: s.y1 }])
      handles.push([{ x: s.x, y: s.y }, { x: s.x2, y: s.y2 }])
    }
    if (s.op === 'Q') handles.push([{ x: cx, y: cy }, { x: s.x1, y: s.y1 }])
    anchors.push({ x: s.x, y: s.y })
    if (s.op === 'M') { sx = s.x; sy = s.y }
    cx = s.x
    cy = s.y
  }
  return { anchors, handles }
}

/** Bounding box of anchors and control points (control hull, a safe over-estimate). */
export function bounds(segs: Seg[]): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const { anchors, handles } = anchorsAndHandles(segs)
  const pts = [...anchors, ...handles.flat()]
  if (pts.length === 0) return null
  return {
    minX: Math.min(...pts.map((p) => p.x)),
    minY: Math.min(...pts.map((p) => p.y)),
    maxX: Math.max(...pts.map((p) => p.x)),
    maxY: Math.max(...pts.map((p) => p.y)),
  }
}
