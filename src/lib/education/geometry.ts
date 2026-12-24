import type { Vec3 } from './orbit3d.ts'
export type { Vec3 }

const PI = Math.PI
export const rad = (d: number) => (d * PI) / 180
export const deg = (r: number) => (r * 180) / PI
const clamp1 = (x: number) => Math.max(-1, Math.min(1, x))

// ============================================================ Shapes
export interface Row { label: string; value: number; /** unit exponent: 1 length, 2 area, 3 volume, 0 unitless, 'deg' angle */ dim: 0 | 1 | 2 | 3 | 'deg'; formula: string }
export interface Input { key: string; label: string; def: number }
export interface Shape {
  id: string; label: string; dim: 2 | 3
  inputs: Input[]
  compute: (v: Record<string, number>) => Row[]
  /** polylines centred near the origin (2D shapes use z = 0) */
  wire: (v: Record<string, number>) => Vec3[][]
}

const ring = (r: number, y: number, n = 40, plane: 'xz' | 'xy' | 'yz' = 'xz'): Vec3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * 2 * PI, c = r * Math.cos(a), s = r * Math.sin(a)
    return plane === 'xz' ? [c, y, s] : plane === 'xy' ? [c, s, y] : [y, c, s]
  })
const polyRing = (n: number, R: number, y: number): Vec3[] => Array.from({ length: n + 1 }, (_, i) => { const a = ((i % n) / n) * 2 * PI; return [R * Math.cos(a), y, R * Math.sin(a)] as Vec3 })
const R = (name: string, value: number, dim: Row['dim'], formula: string): Row => ({ label: name, value, dim, formula })

const polyArea = (n: number, s: number) => (n * s * s) / (4 * Math.tan(PI / n))

/** Ramanujan II approximation of an ellipse perimeter. */
export const ellipsePerimeter = (a: number, b: number) => { const h = ((a - b) / (a + b)) ** 2; return PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h))) }

export const SHAPES: Shape[] = [
  {
    id: 'circle', label: 'Circle', dim: 2, inputs: [{ key: 'r', label: 'radius r', def: 5 }],
    compute: ({ r }) => [R('Area', PI * r * r, 2, 'A = pi r^2'), R('Circumference', 2 * PI * r, 1, 'C = 2 pi r'), R('Diameter', 2 * r, 1, 'd = 2r')],
    wire: ({ r }) => [ring(r, 0, 60, 'xy')],
  },
  {
    id: 'ellipse', label: 'Ellipse', dim: 2, inputs: [{ key: 'a', label: 'semi-axis a', def: 6 }, { key: 'b', label: 'semi-axis b', def: 4 }],
    compute: ({ a, b }) => {
      const M = Math.max(a, b), m = Math.min(a, b)
      return [R('Area', PI * a * b, 2, 'A = pi a b'), R('Perimeter (approx.)', ellipsePerimeter(a, b), 1, 'Ramanujan: P ~ pi (a+b) (1 + 3h / (10 + sqrt(4 - 3h))), h = ((a-b)/(a+b))^2'), R('Eccentricity', Math.sqrt(1 - (m / M) ** 2), 0, 'e = sqrt(1 - (b/a)^2)')]
    },
    wire: ({ a, b }) => [Array.from({ length: 61 }, (_, i) => [a * Math.cos((i / 60) * 2 * PI), b * Math.sin((i / 60) * 2 * PI), 0] as Vec3)],
  },
  {
    id: 'polygon', label: 'Regular polygon', dim: 2, inputs: [{ key: 'n', label: 'sides n (3 or more)', def: 6 }, { key: 's', label: 'side length s', def: 4 }],
    compute: ({ n, s }) => {
      n = Math.round(n)
      return [
        R('Area', polyArea(n, s), 2, 'A = n s^2 / (4 tan(pi/n))'), R('Perimeter', n * s, 1, 'P = n s'),
        R('Apothem', s / (2 * Math.tan(PI / n)), 1, 'a = s / (2 tan(pi/n))'), R('Circumradius', s / (2 * Math.sin(PI / n)), 1, 'R = s / (2 sin(pi/n))'),
        R('Interior angle', ((n - 2) * 180) / n, 'deg', '(n - 2) x 180 / n'),
      ]
    },
    wire: ({ n, s }) => { const N = Math.round(n), Rr = s / (2 * Math.sin(PI / N)); return [Array.from({ length: N + 1 }, (_, i) => [Rr * Math.cos((i % N) / N * 2 * PI), Rr * Math.sin((i % N) / N * 2 * PI), 0] as Vec3)] },
  },
  {
    id: 'trapezoid', label: 'Trapezoid', dim: 2, inputs: [{ key: 'a', label: 'parallel side a', def: 8 }, { key: 'b', label: 'parallel side b', def: 5 }, { key: 'h', label: 'height h', def: 4 }, { key: 'c', label: 'leg c (for perimeter)', def: 4.5 }, { key: 'd', label: 'leg d (for perimeter)', def: 4.5 }],
    compute: ({ a, b, h, c, d }) => [R('Area', ((a + b) * h) / 2, 2, 'A = (a + b) h / 2'), R('Median', (a + b) / 2, 1, 'm = (a + b) / 2'), R('Perimeter', a + b + c + d, 1, 'P = a + b + c + d')],
    wire: ({ a, b, h }) => [[[-a / 2, -h / 2, 0], [a / 2, -h / 2, 0], [b / 2, h / 2, 0], [-b / 2, h / 2, 0], [-a / 2, -h / 2, 0]]],
  },
  {
    id: 'sector', label: 'Sector and segment', dim: 2, inputs: [{ key: 'r', label: 'radius r', def: 6 }, { key: 't', label: 'angle (degrees)', def: 80 }],
    compute: ({ r, t }) => {
      const th = rad(t)
      return [R('Arc length', r * th, 1, 's = r theta (theta in radians)'), R('Sector area', 0.5 * r * r * th, 2, 'A = r^2 theta / 2'), R('Chord', 2 * r * Math.sin(th / 2), 1, 'c = 2 r sin(theta/2)'), R('Segment area', 0.5 * r * r * (th - Math.sin(th)), 2, 'A = r^2 (theta - sin theta) / 2')]
    },
    wire: ({ r, t }) => [[[0, 0, 0], ...Array.from({ length: 41 }, (_, i) => [r * Math.cos(rad(t) * (i / 40) - rad(t) / 2), r * Math.sin(rad(t) * (i / 40) - rad(t) / 2), 0] as Vec3), [0, 0, 0]]],
  },
  {
    id: 'annulus', label: 'Annulus (ring)', dim: 2, inputs: [{ key: 'R', label: 'outer radius R', def: 6 }, { key: 'r', label: 'inner radius r', def: 3 }],
    compute: ({ R: O, r }) => [R('Area', PI * (O * O - r * r), 2, 'A = pi (R^2 - r^2)'), R('Outer circumference', 2 * PI * O, 1, '2 pi R'), R('Inner circumference', 2 * PI * r, 1, '2 pi r'), R('Width', O - r, 1, 'R - r')],
    wire: ({ R: O, r }) => [ring(O, 0, 60, 'xy'), ring(r, 0, 60, 'xy')],
  },
  // ---- solids
  {
    id: 'sphere', label: 'Sphere', dim: 3, inputs: [{ key: 'r', label: 'radius r', def: 3 }],
    compute: ({ r }) => [R('Volume', (4 / 3) * PI * r ** 3, 3, 'V = 4/3 pi r^3'), R('Surface area', 4 * PI * r * r, 2, 'A = 4 pi r^2')],
    wire: ({ r }) => [ring(r, 0), ring(r, 0, 40, 'xy'), ring(r, 0, 40, 'yz'), ...[-0.5, 0.5].map((f) => ring(r * Math.sqrt(1 - f * f), r * f))],
  },
  {
    id: 'cylinder', label: 'Cylinder', dim: 3, inputs: [{ key: 'r', label: 'radius r', def: 3 }, { key: 'h', label: 'height h', def: 6 }],
    compute: ({ r, h }) => [R('Volume', PI * r * r * h, 3, 'V = pi r^2 h'), R('Lateral area', 2 * PI * r * h, 2, 'A = 2 pi r h'), R('Surface area', 2 * PI * r * (r + h), 2, 'A = 2 pi r (r + h)')],
    wire: ({ r, h }) => [ring(r, -h / 2), ring(r, h / 2), ...[0, 1, 2, 3].map((i) => [[r * Math.cos((i * PI) / 2), -h / 2, r * Math.sin((i * PI) / 2)], [r * Math.cos((i * PI) / 2), h / 2, r * Math.sin((i * PI) / 2)]] as Vec3[])],
  },
  {
    id: 'cone', label: 'Cone', dim: 3, inputs: [{ key: 'r', label: 'base radius r', def: 3 }, { key: 'h', label: 'height h', def: 5 }],
    compute: ({ r, h }) => { const l = Math.hypot(r, h); return [R('Volume', (PI * r * r * h) / 3, 3, 'V = pi r^2 h / 3'), R('Slant height', l, 1, 'l = sqrt(r^2 + h^2)'), R('Lateral area', PI * r * l, 2, 'A = pi r l'), R('Surface area', PI * r * (r + l), 2, 'A = pi r (r + l)')] },
    wire: ({ r, h }) => [ring(r, -h / 2), ...[0, 1, 2, 3].map((i) => [[r * Math.cos((i * PI) / 2), -h / 2, r * Math.sin((i * PI) / 2)], [0, h / 2, 0]] as Vec3[])],
  },
  {
    id: 'frustum', label: 'Frustum', dim: 3, inputs: [{ key: 'r1', label: 'bottom radius r1', def: 4 }, { key: 'r2', label: 'top radius r2', def: 2 }, { key: 'h', label: 'height h', def: 5 }],
    compute: ({ r1, r2, h }) => { const l = Math.hypot(r1 - r2, h); return [R('Volume', (PI * h * (r1 * r1 + r1 * r2 + r2 * r2)) / 3, 3, 'V = pi h (r1^2 + r1 r2 + r2^2) / 3'), R('Slant height', l, 1, 'l = sqrt((r1 - r2)^2 + h^2)'), R('Lateral area', PI * (r1 + r2) * l, 2, 'A = pi (r1 + r2) l'), R('Surface area', PI * (r1 + r2) * l + PI * (r1 * r1 + r2 * r2), 2, 'A = pi (r1 + r2) l + pi (r1^2 + r2^2)')] },
    wire: ({ r1, r2, h }) => [ring(r1, -h / 2), ring(r2, h / 2), ...[0, 1, 2, 3].map((i) => [[r1 * Math.cos((i * PI) / 2), -h / 2, r1 * Math.sin((i * PI) / 2)], [r2 * Math.cos((i * PI) / 2), h / 2, r2 * Math.sin((i * PI) / 2)]] as Vec3[])],
  },
  {
    id: 'cuboid', label: 'Cuboid', dim: 3, inputs: [{ key: 'a', label: 'length a', def: 4 }, { key: 'b', label: 'width b', def: 3 }, { key: 'c', label: 'height c', def: 5 }],
    compute: ({ a, b, c }) => [R('Volume', a * b * c, 3, 'V = a b c'), R('Surface area', 2 * (a * b + b * c + a * c), 2, 'A = 2 (ab + bc + ac)'), R('Space diagonal', Math.sqrt(a * a + b * b + c * c), 1, 'd = sqrt(a^2 + b^2 + c^2)')],
    wire: ({ a, b, c }) => {
      const p = (i: number, j: number, k: number): Vec3 => [(i - 0.5) * a, (k - 0.5) * c, (j - 0.5) * b]
      const e: Vec3[][] = []
      for (const [i, j, k] of [[0, 0, 0], [0, 1, 0], [1, 0, 0], [1, 1, 0]]) { e.push([p(i, j, k), p(i, j, 1)]) }
      for (const k of [0, 1]) e.push([p(0, 0, k), p(1, 0, k), p(1, 1, k), p(0, 1, k), p(0, 0, k)])
      return e
    },
  },
  {
    id: 'prism', label: 'Regular prism', dim: 3, inputs: [{ key: 'n', label: 'base sides n', def: 6 }, { key: 's', label: 'base side s', def: 3 }, { key: 'h', label: 'height h', def: 6 }],
    compute: ({ n, s, h }) => { n = Math.round(n); const B = polyArea(n, s); return [R('Base area', B, 2, 'B = n s^2 / (4 tan(pi/n))'), R('Volume', B * h, 3, 'V = B h'), R('Lateral area', n * s * h, 2, 'L = n s h'), R('Surface area', 2 * B + n * s * h, 2, 'A = 2B + n s h')] },
    wire: ({ n, s, h }) => { const N = Math.round(n), Rr = s / (2 * Math.sin(PI / N)); return [polyRing(N, Rr, -h / 2), polyRing(N, Rr, h / 2), ...Array.from({ length: N }, (_, i) => [[Rr * Math.cos((i / N) * 2 * PI), -h / 2, Rr * Math.sin((i / N) * 2 * PI)], [Rr * Math.cos((i / N) * 2 * PI), h / 2, Rr * Math.sin((i / N) * 2 * PI)]] as Vec3[])] },
  },
  {
    id: 'pyramid', label: 'Regular pyramid', dim: 3, inputs: [{ key: 'n', label: 'base sides n', def: 4 }, { key: 's', label: 'base side s', def: 4 }, { key: 'h', label: 'height h', def: 5 }],
    compute: ({ n, s, h }) => {
      n = Math.round(n); const B = polyArea(n, s), ap = s / (2 * Math.tan(PI / n)), sl = Math.hypot(ap, h)
      return [R('Base area', B, 2, 'B = n s^2 / (4 tan(pi/n))'), R('Volume', (B * h) / 3, 3, 'V = B h / 3'), R('Slant height', sl, 1, 'l = sqrt(apothem^2 + h^2)'), R('Surface area', B + (n * s * sl) / 2, 2, 'A = B + n s l / 2')]
    },
    wire: ({ n, s, h }) => { const N = Math.round(n), Rr = s / (2 * Math.sin(PI / N)); return [polyRing(N, Rr, -h / 2), ...Array.from({ length: N }, (_, i) => [[Rr * Math.cos((i / N) * 2 * PI), -h / 2, Rr * Math.sin((i / N) * 2 * PI)], [0, h / 2, 0]] as Vec3[])] },
  },
  {
    id: 'torus', label: 'Torus', dim: 3, inputs: [{ key: 'R', label: 'major radius R (centre to tube)', def: 4 }, { key: 'r', label: 'tube radius r', def: 1.5 }],
    compute: ({ R: O, r }) => [R('Volume', 2 * PI * PI * O * r * r, 3, 'V = 2 pi^2 R r^2'), R('Surface area', 4 * PI * PI * O * r, 2, 'A = 4 pi^2 R r')],
    wire: ({ R: O, r }) => [ring(O + r, 0), ring(Math.max(0, O - r), 0), ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * 2 * PI; return Array.from({ length: 25 }, (_, j) => { const b = (j / 24) * 2 * PI; return [(O + r * Math.cos(b)) * Math.cos(a), r * Math.sin(b), (O + r * Math.cos(b)) * Math.sin(a)] as Vec3 }) })],
  },
]

/** Plain-word problem with the inputs, or null. Every dimension must be positive. */
export function validateShape(s: Shape, v: Record<string, number>): string | null {
  for (const i of s.inputs) if (!Number.isFinite(v[i.key]) || !(v[i.key] > 0)) return `${i.label} must be a number greater than 0.`
  if (s.id === 'polygon' && Math.round(v.n) < 3) return 'A polygon needs at least 3 sides.'
  if ((s.id === 'prism' || s.id === 'pyramid') && Math.round(v.n) < 3) return 'The base needs at least 3 sides.'
  if (s.id === 'annulus' && !(v.R > v.r)) return 'Outer radius R must be bigger than inner radius r.'
  if (s.id === 'torus' && !(v.R > v.r)) return 'Major radius R must be bigger than tube radius r, or the tube crosses itself.'
  if (s.id === 'sector' && v.t > 360) return 'Angle must be at most 360 degrees.'
  return null
}

// ============================================================ Triangle
export interface Tri { a: number; b: number; c: number; A: number; B: number; C: number; area: number; perimeter: number; inradius: number; circumradius: number }
export function triFromSides(a: number, b: number, c: number): Tri {
  const A = deg(Math.acos(clamp1((b * b + c * c - a * a) / (2 * b * c))))
  const B = deg(Math.acos(clamp1((a * a + c * c - b * b) / (2 * a * c))))
  const C = 180 - A - B
  const s = (a + b + c) / 2
  const area = Math.sqrt(Math.max(0, s * (s - a) * (s - b) * (s - c)))
  return { a, b, c, A, B, C, area, perimeter: a + b + c, inradius: area / s, circumradius: (a * b * c) / (4 * area) }
}
export type TriMode = 'SSS' | 'SAS' | 'ASA' | 'SSA'
export interface TriResult { solutions: Tri[]; ambiguous: boolean; error?: string }
/**
 * SSS: a,b,c.  SAS: a,b and included angle C.  ASA: A,B and side c between them.
 * SSA: a,b and angle A opposite a. Angles in degrees.
 */
export function solveTriangle(mode: TriMode, v: { a?: number; b?: number; c?: number; A?: number; B?: number; C?: number }): TriResult {
  const bad = (m: string): TriResult => ({ solutions: [], ambiguous: false, error: m })
  const pos = (...xs: (number | undefined)[]) => xs.every((x) => x !== undefined && Number.isFinite(x) && x > 0)
  if (mode === 'SSS') {
    const { a, b, c } = v
    if (!pos(a, b, c)) return bad('All three sides must be numbers greater than 0.')
    if (a! + b! <= c! || a! + c! <= b! || b! + c! <= a!) return bad('These sides cannot close a triangle: each side must be shorter than the other two added together.')
    return { solutions: [triFromSides(a!, b!, c!)], ambiguous: false }
  }
  if (mode === 'SAS') {
    const { a, b, C } = v
    if (!pos(a, b, C) || C! >= 180) return bad('Give two sides and the angle between them (between 0 and 180 degrees).')
    const c = Math.sqrt(a! * a! + b! * b! - 2 * a! * b! * Math.cos(rad(C!)))
    return { solutions: [triFromSides(a!, b!, c)], ambiguous: false }
  }
  if (mode === 'ASA') {
    const { A, B, c } = v
    if (!pos(A, B, c)) return bad('Give two angles and the side between them, all greater than 0.')
    if (A! + B! >= 180) return bad('The two angles must add up to less than 180 degrees.')
    const C = 180 - A! - B!
    const a = (c! * Math.sin(rad(A!))) / Math.sin(rad(C)), b = (c! * Math.sin(rad(B!))) / Math.sin(rad(C))
    return { solutions: [triFromSides(a, b, c!)], ambiguous: false }
  }
  const { a, b, A } = v
  if (!pos(a, b, A) || A! >= 180) return bad('Give sides a and b and angle A opposite side a (angle between 0 and 180 degrees).')
  const sinB = (b! * Math.sin(rad(A!))) / a!
  if (sinB > 1 + 1e-12) return { solutions: [], ambiguous: false, error: 'No triangle: side a is too short to reach the other side.' }
  const out: Tri[] = []
  const make = (Bd: number) => {
    const C = 180 - A! - Bd
    if (C <= 1e-9) return
    out.push(triFromSides(a!, b!, (a! * Math.sin(rad(C))) / Math.sin(rad(A!))))
  }
  if (sinB >= 1 - 1e-12) make(90)
  else {
    const B1 = deg(Math.asin(sinB))
    make(B1)
    if (a! < b!) make(180 - B1)
  }
  return { solutions: out, ambiguous: out.length === 2 }
}
export const triRows = (t: Tri): Row[] => [
  R('Side a', t.a, 1, ''), R('Side b', t.b, 1, ''), R('Side c', t.c, 1, ''),
  R('Angle A', t.A, 'deg', 'law of cosines: cos A = (b^2 + c^2 - a^2) / 2bc'), R('Angle B', t.B, 'deg', 'cos B = (a^2 + c^2 - b^2) / 2ac'), R('Angle C', t.C, 'deg', 'C = 180 - A - B'),
  R('Area', t.area, 2, "Heron: sqrt(s (s-a)(s-b)(s-c)), s = (a+b+c)/2"), R('Perimeter', t.perimeter, 1, 'a + b + c'),
  R('Inradius', t.inradius, 1, 'r = area / s'), R('Circumradius', t.circumradius, 1, 'R = abc / (4 area)'),
]
export const triWire = (t: Tri): Vec3[][] => {
  const Cx = t.b * Math.cos(rad(t.A)), Cy = t.b * Math.sin(rad(t.A)), ox = (t.c + Cx) / 3, oy = Cy / 3
  return [[[-ox, -oy, 0], [t.c - ox, -oy, 0], [Cx - ox, Cy - oy, 0], [-ox, -oy, 0]]]
}

// ============================================================ Vectors
export const vadd = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const vsub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const vdot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const vcross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const vmag = (a: Vec3) => Math.hypot(a[0], a[1], a[2])
export const vscale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
/** Angle in degrees, or NaN when either vector is zero. */
export const vangle = (a: Vec3, b: Vec3) => { const d = vmag(a) * vmag(b); return d > 0 ? deg(Math.acos(clamp1(vdot(a, b) / d))) : NaN }
/** Projection of a onto b, or null when b is the zero vector. */
export const vproject = (a: Vec3, b: Vec3): Vec3 | null => { const bb = vdot(b, b); return bb > 0 ? vscale(b, vdot(a, b) / bb) : null }
export const vunit = (a: Vec3): Vec3 | null => { const m = vmag(a); return m > 0 ? vscale(a, 1 / m) : null }
export const triple = (a: Vec3, b: Vec3, c: Vec3) => vdot(a, vcross(b, c))

// ============================================================ Coordinate
export interface P2 { x: number; y: number }
export const distance = (p: P2, q: P2) => Math.hypot(q.x - p.x, q.y - p.y)
export const midpoint = (p: P2, q: P2): P2 => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })
export interface Line { vertical: boolean; slope: number; intercept: number; A: number; B: number; C: number }
/** Line through two points: Ax + By = C. null when the points coincide. */
export function lineThrough(p: P2, q: P2): Line | null {
  if (p.x === q.x && p.y === q.y) return null
  const A = q.y - p.y, B = p.x - q.x, C = A * p.x + B * p.y
  const vertical = p.x === q.x
  const slope = vertical ? Infinity : A / -B
  return { vertical, slope, intercept: vertical ? NaN : p.y - slope * p.x, A, B, C }
}
/** Circle through 3 points; null when they lie on one line. */
export function circumcircle(p: P2, q: P2, r: P2): { x: number; y: number; r: number } | null {
  const d = 2 * (p.x * (q.y - r.y) + q.x * (r.y - p.y) + r.x * (p.y - q.y))
  if (Math.abs(d) < 1e-12) return null
  const p2 = p.x * p.x + p.y * p.y, q2 = q.x * q.x + q.y * q.y, r2 = r.x * r.x + r.y * r.y
  const x = (p2 * (q.y - r.y) + q2 * (r.y - p.y) + r2 * (p.y - q.y)) / d
  const y = (p2 * (r.x - q.x) + q2 * (p.x - r.x) + r2 * (q.x - p.x)) / d
  return { x, y, r: Math.hypot(p.x - x, p.y - y) }
}
/** Shoelace: signed area (positive when counter-clockwise), perimeter, centroid of the vertices. */
export function polygonStats(pts: P2[]) {
  let s = 0, per = 0
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a.x * b.y - b.x * a.y; per += distance(a, b) }
  return { signedArea: s / 2, area: Math.abs(s) / 2, perimeter: per }
}
export function parsePoints(text: string): { pts: P2[]; error?: string } {
  const pts: P2[] = []
  const lines = text.split(/\n|;/).map((l) => l.trim()).filter(Boolean)
  for (let i = 0; i < lines.length; i++) {
    const n = lines[i].split(/[\s,]+/).filter(Boolean).map(Number)
    if (n.length !== 2 || n.some((x) => !Number.isFinite(x))) return { pts: [], error: `Line ${i + 1} ("${lines[i]}") should be two numbers like 3, 4.` }
    pts.push({ x: n[0], y: n[1] })
  }
  return { pts }
}

// ============================================================ Trig
const REF: Record<number, [string, string, string]> = { 0: ['0', '1', '0'], 30: ['1/2', 'sqrt(3)/2', 'sqrt(3)/3'], 45: ['sqrt(2)/2', 'sqrt(2)/2', '1'], 60: ['sqrt(3)/2', '1/2', 'sqrt(3)'], 90: ['1', '0', 'undefined'] }
/** Exact sin, cos, tan for multiples of 30 and 45 degrees, else null. */
export function exactTrig(d: number): { sin: string; cos: string; tan: string } | null {
  const a = (((Math.round(d * 1e9) / 1e9) % 360) + 360) % 360
  const q = Math.floor(a / 90), r = a - q * 90
  const ref = REF[q % 2 === 0 ? r : 90 - r]
  if (!ref) return null
  const neg = (s: string, n: boolean) => (n && s !== '0' ? '-' + s : s)
  const sinNeg = q >= 2, cosNeg = q === 1 || q === 2
  const sin = neg(ref[0], sinNeg), cos = neg(ref[1], cosNeg)
  const tan = cos === '0' ? 'undefined' : sin === '0' ? '0' : neg(ref[2], sinNeg !== cosNeg)
  return { sin, cos, tan }
}
export const trig = (d: number) => { const r = rad(d), c = Math.cos(r); return { sin: Math.sin(r), cos: c, tan: Math.abs(c) < 1e-12 ? NaN : Math.tan(r) } }
