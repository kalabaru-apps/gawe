// Billiards aim geometry: ghost ball, rail reflection, one equal-mass elastic collision. Pure.
// ponytail: straight-line aim and one equal-mass elastic hit; no spin, no friction, no speed decay, no cushion loss.
// Add a physics engine (spin, friction, cushion model) when shot-accurate prediction is needed.

export type V = [number, number]

/** Table is 2 wide by 1 high in table units. Ball radius is a fraction of table width. */
export const TABLE = { w: 2, h: 1 }
export const BALL_R = 0.025
export const MAX_PULL = 0.6 // pull distance at full power, table units

const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1]
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1]]
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1]]
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k]
const len = (a: V) => Math.hypot(a[0], a[1])
export const unit = (a: V): V => {
  const l = len(a)
  if (l === 0) throw new Error('Zero-length direction.')
  return [a[0] / l, a[1] / l]
}

/** Direction from an angle in degrees (0 = right, positive = down the screen, since y grows downward). */
export const dirFromDeg = (deg: number): V => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
export const degFromDir = (d: V): number => (Math.atan2(d[1], d[0]) * 180) / Math.PI

/** Cue direction from a pull: the cue goes opposite the pointer drag. Power is 0..1, capped. */
export function aimFromPull(cue: V, pull: V): { dir: V; power: number } | null {
  const d = sub(cue, pull)
  if (len(d) < 1e-6) return null
  return { dir: unit(d), power: Math.min(len(d), MAX_PULL) / MAX_PULL }
}

/** First object ball the cue hits along dir, with the cue centre at contact (ghost ball). */
export function firstHit(cue: V, dir: V, objects: V[], r = BALL_R): { index: number; t: number; ghost: V; normal: V } | null {
  const d = unit(dir)
  let best: { index: number; t: number; ghost: V; normal: V } | null = null
  objects.forEach((o, i) => {
    // solve |cue + t d - o| = 2r for the first positive t
    const f = sub(cue, o)
    const b = 2 * dot(f, d)
    const c = dot(f, f) - 4 * r * r
    const disc = b * b - 4 * c
    if (disc < 0) return
    const t = (-b - Math.sqrt(disc)) / 2
    if (t <= 0) return
    if (!best || t < best.t) {
      const ghost = add(cue, mul(d, t))
      best = { index: i, t, ghost, normal: unit(sub(o, ghost)) }
    }
  })
  return best
}

/** Reflect a direction off a surface with unit normal n. */
export function reflect(dir: V, n: V): V {
  return sub(dir, mul(n, 2 * dot(dir, n)))
}

/** Cue path with rail bounces, as a polyline. Ball centres stay r inside the rails. */
export function bankPath(from: V, dir: V, bounces = 2, r = BALL_R): V[] {
  const bounds = { minX: r, maxX: TABLE.w - r, minY: r, maxY: TABLE.h - r }
  const pts: V[] = [from]
  let p = from
  let d = unit(dir)
  for (let k = 0; k < bounces; k++) {
    // distance to each wall along d
    const ts: { t: number; n: V }[] = []
    if (d[0] > 1e-9) ts.push({ t: (bounds.maxX - p[0]) / d[0], n: [-1, 0] })
    if (d[0] < -1e-9) ts.push({ t: (bounds.minX - p[0]) / d[0], n: [1, 0] })
    if (d[1] > 1e-9) ts.push({ t: (bounds.maxY - p[1]) / d[1], n: [0, -1] })
    if (d[1] < -1e-9) ts.push({ t: (bounds.minY - p[1]) / d[1], n: [0, 1] })
    const hit = ts.sort((a, b) => a.t - b.t)[0]
    if (!hit) break
    p = add(p, mul(d, hit.t))
    pts.push(p)
    d = reflect(d, hit.n)
  }
  return pts
}

/** Equal-mass elastic collision, frictionless. Cue velocity v hits at contact normal n (unit, centre-to-centre).
 * The object takes the component along n; the cue keeps the perpendicular component. */
export function collideEqualMass(v: V, n: V): { cue: V; obj: V } {
  const along = dot(v, n)
  return {
    obj: mul(n, along),
    cue: sub(v, mul(n, along)),
  }
}

/** Angle between the aim line and the line of centres, in degrees. 0 = full hit. */
export function cutAngle(aim: V, normal: V): number {
  const c = Math.min(1, Math.abs(dot(unit(aim), unit(normal))))
  return (Math.acos(c) * 180) / Math.PI
}

/** Rule-of-thumb label for the cut angle. Approximate, not a physics result. */
export function cutLabel(deg: number): string {
  if (deg <= 5) return 'Full hit'
  if (deg <= 20) return 'Small cut, roughly 7/8 ball'
  if (deg <= 40) return 'Half ball, roughly 1/2 ball'
  if (deg <= 60) return 'Thin cut, roughly 1/4 ball'
  return 'Very thin cut, barely touching'
}

// Rack templates, returned as positions relative to a rack apex. Only the first 1 to 3 balls are used.
export type RackKind = 'triangle' | 'diamond' | 'free'
export function rack(kind: RackKind, count: number): V[] {
  const apex: V = [1.5, 0.5]
  const dx = Math.sqrt(3) * BALL_R // hex-packed row spacing: touching balls 2r apart, offset rows by sqrt(3) r
  const base: Record<Exclude<RackKind, 'free'>, V[]> = {
    triangle: [apex, [apex[0] + dx, apex[1] - BALL_R], [apex[0] + dx, apex[1] + BALL_R]],
    diamond: [apex, [apex[0] - dx, apex[1] - BALL_R], [apex[0] - dx, apex[1] + BALL_R]],
  }
  if (kind === 'free') return ([[1.2, 0.35], [1.2, 0.65], [1.6, 0.5]] as V[]).slice(0, count)
  return base[kind].slice(0, count)
}
