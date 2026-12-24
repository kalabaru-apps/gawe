/** Floor plan model. World unit = centimetres, y grows downwards. DOM-free. */
interface P { x: number; y: number }
interface Rect { x: number; y: number; w: number; h: number }
const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
let counter = 0
const uid = (prefix: string) => `${prefix}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`
const rectOfPoints = (pts: P[]): Rect => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y) }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

export type Unit = 'metric' | 'imperial'
export type FKind = 'bed' | 'sofa' | 'table' | 'chair' | 'desk' | 'wardrobe' | 'toilet' | 'sink' | 'stove' | 'fridge'
export interface Wall { id: string; a: P; b: P; t: number }
export interface Opening { id: string; wall: string; t: number; w: number; kind: 'door' | 'window'; flip: boolean }
export interface Furn { id: string; kind: FKind; x: number; y: number; w: number; d: number; rot: number }
export interface Label { id: string; x: number; y: number; text: string }
export interface Plan { walls: Wall[]; openings: Opening[]; furn: Furn[]; labels: Label[] }

export const FURNITURE: { kind: FKind; label: string; w: number; d: number }[] = [
  { kind: 'bed', label: 'Bed', w: 160, d: 200 },
  { kind: 'sofa', label: 'Sofa', w: 200, d: 90 },
  { kind: 'table', label: 'Table', w: 140, d: 80 },
  { kind: 'chair', label: 'Chair', w: 45, d: 45 },
  { kind: 'desk', label: 'Desk', w: 120, d: 60 },
  { kind: 'wardrobe', label: 'Wardrobe', w: 120, d: 55 },
  { kind: 'toilet', label: 'Toilet', w: 40, d: 70 },
  { kind: 'sink', label: 'Sink', w: 60, d: 45 },
  { kind: 'stove', label: 'Stove', w: 60, d: 60 },
  { kind: 'fridge', label: 'Fridge', w: 70, d: 70 },
]

export const WALL_T = 15
export const gridStep = (u: Unit) => (u === 'metric' ? 10 : 15.24)
export const snapTo = (v: number, step: number) => Math.round(v / step) * step
export const snapPt = (p: P, step: number): P => ({ x: snapTo(p.x, step), y: snapTo(p.y, step) })
const r1 = (v: number) => Math.round(v * 10) / 10

/** Snap a point relative to `from`: angle to the nearest `stepDeg`, length to the grid. */
export function snapAngle(from: P, to: P, stepDeg: number, grid: number): { pt: P; angle: number; length: number } {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy)
  if (len < 1e-6) return { pt: { ...from }, angle: 0, length: 0 }
  const ang = Math.round(Math.atan2(dy, dx) / ((stepDeg * Math.PI) / 180)) * ((stepDeg * Math.PI) / 180)
  const L = Math.max(grid, snapTo(len, grid))
  return { pt: { x: r1(from.x + Math.cos(ang) * L), y: r1(from.y + Math.sin(ang) * L) }, angle: (ang * 180) / Math.PI, length: L }
}

export const wallLength = (w: Wall) => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y)
export const wallAngle = (w: Wall) => (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI

/* ---------- units ---------- */
const CM2_PER_FT2 = 929.0304
export function fmtLen(cm: number, unit: Unit): string {
  if (unit === 'metric') return cm < 100 ? `${Math.round(cm)} cm` : `${(cm / 100).toFixed(2)} m`
  let inches = Math.round(cm / 2.54)
  const ft = Math.floor(inches / 12)
  inches -= ft * 12
  return ft ? `${ft}' ${inches}"` : `${inches}"`
}
export function fmtArea(cm2: number, unit: Unit): string {
  return unit === 'metric' ? `${(cm2 / 10000).toFixed(2)} m\u00B2` : `${(cm2 / CM2_PER_FT2).toFixed(1)} ft\u00B2`
}
/** Parse typed length to cm. Metric default = metres, imperial default = feet. NaN when invalid. */
export function parseLen(text: string, unit: Unit): number {
  const s = text.trim().toLowerCase().replace(',', '.')
  if (!s) return NaN
  let m = s.match(/^(\d+(?:\.\d+)?)\s*(m|cm|mm)?$/)
  if (m && (m[2] || unit === 'metric')) {
    const v = parseFloat(m[1])
    return m[2] === 'cm' ? v : m[2] === 'mm' ? v / 10 : v * 100
  }
  m = s.match(/^(?:(\d+(?:\.\d+)?)\s*(?:'|ft|feet))?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)?)?$/)
  if (m && (m[1] || m[2])) {
    if (!m[1] && !/"|in/.test(s)) return parseFloat(m[2]) * 30.48 // bare number = feet
    return ((parseFloat(m[1] || '0') * 12) + parseFloat(m[2] || '0')) * 2.54
  }
  return NaN
}

/* ---------- geometry ---------- */
export const shoelace = (pts: P[]) => {
  let s = 0
  for (let i = 0; i < pts.length; i++) { const a = pts[i]; const b = pts[(i + 1) % pts.length]; s += a.x * b.y - b.x * a.y }
  return s / 2
}
const pointInPoly = (p: P, poly: P[]) => {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]; const b = poly[j]
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c
  }
  return c
}
const key = (p: P) => `${Math.round(p.x)},${Math.round(p.y)}`

export interface Room { pts: P[]; area: number; at: P }
/** Closed regions bounded by wall centre-lines (planar face walk). Area in cm2. */
export function findRooms(walls: Wall[]): Room[] {
  const vp = new Map<string, P>()
  const nb = new Map<string, Set<string>>()
  for (const w of walls) {
    const ka = key(w.a); const kb = key(w.b)
    if (ka === kb) continue
    vp.set(ka, { x: Math.round(w.a.x), y: Math.round(w.a.y) })
    vp.set(kb, { x: Math.round(w.b.x), y: Math.round(w.b.y) })
    ;(nb.get(ka) ?? nb.set(ka, new Set()).get(ka)!).add(kb)
    ;(nb.get(kb) ?? nb.set(kb, new Set()).get(kb)!).add(ka)
  }
  const sorted = new Map<string, string[]>()
  for (const [k, set] of nb) {
    const p = vp.get(k)!
    sorted.set(k, [...set].sort((x, y) => Math.atan2(vp.get(x)!.y - p.y, vp.get(x)!.x - p.x) - Math.atan2(vp.get(y)!.y - p.y, vp.get(y)!.x - p.x)))
  }
  const seen = new Set<string>()
  const rooms: Room[] = []
  for (const [u0, set] of nb) for (const v0 of set) {
    if (seen.has(`${u0}>${v0}`)) continue
    const loop: string[] = []
    let u = u0, v = v0
    let guard = 0
    while (!seen.has(`${u}>${v}`) && guard++ < 10000) {
      seen.add(`${u}>${v}`)
      loop.push(u)
      const list = sorted.get(v)!
      const i = list.indexOf(u)
      const w = list[(i - 1 + list.length) % list.length]
      u = v; v = w
    }
    const pts = loop.map((k) => vp.get(k)!)
    const a = shoelace(pts)
    if (a > 2500) rooms.push({ pts, area: a, at: roomPoint(pts) }) // positive = inner faces with this walk rule
  }
  return rooms
}
function roomPoint(pts: P[]): P {
  const r = rectOfPoints(pts)
  const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 }
  if (pointInPoly(c, pts)) return c
  for (let i = 1; i < 12; i++) {
    const q = { x: r.x + (r.w * i) / 12, y: c.y }
    if (pointInPoly(q, pts)) return q
  }
  return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length }
}

/* ---------- editing helpers (all return new plans) ---------- */
const same = (a: P, b: P) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5
const lerp = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

/** Split any wall that p lies inside of (T-junction) so rooms close properly. */
export function splitWallsAt(plan: Plan, p: P): Plan {
  let { walls, openings } = plan
  for (const w of plan.walls) {
    if (same(w.a, p) || same(w.b, p)) continue
    const len = wallLength(w)
    if (len < 1) continue
    const t = ((p.x - w.a.x) * (w.b.x - w.a.x) + (p.y - w.a.y) * (w.b.y - w.a.y)) / (len * len)
    if (t <= 0 || t >= 1 || Math.hypot(lerp(w.a, w.b, t).x - p.x, lerp(w.a, w.b, t).y - p.y) > 0.5) continue
    const w1: Wall = { ...w, b: { ...p } }
    const w2: Wall = { ...w, id: uid('w'), a: { ...p } }
    walls = walls.flatMap((x) => (x.id === w.id ? [w1, w2] : [x]))
    openings = openings.map((o) => (o.wall !== w.id ? o : o.t < t ? { ...o, t: o.t / t } : { ...o, wall: w2.id, t: (o.t - t) / (1 - t) }))
  }
  return { ...plan, walls, openings }
}

export function addWall(plan: Plan, a: P, b: P, t = WALL_T): Plan {
  if (Math.hypot(b.x - a.x, b.y - a.y) < 1) return plan
  let next = splitWallsAt(splitWallsAt(plan, a), b)
  next = { ...next, walls: [...next.walls, { id: uid('w'), a: { ...a }, b: { ...b }, t }] }
  return next
}

/** Move every wall end that sits at `from` to `to`. */
export function moveEndpoints(plan: Plan, from: P, to: P): Plan {
  return { ...plan, walls: plan.walls.map((w) => ({ ...w, a: same(w.a, from) ? { ...to } : w.a, b: same(w.b, from) ? { ...to } : w.b })) }
}

/** Set a wall to an exact length, moving its b end (and walls joined there). */
export function setWallLength(plan: Plan, id: string, cm: number): Plan {
  const w = plan.walls.find((x) => x.id === id)
  if (!w || !(cm >= 1)) return plan
  const len = wallLength(w)
  if (len < 1e-6) return plan
  const nb = { x: r1(w.a.x + ((w.b.x - w.a.x) / len) * cm), y: r1(w.a.y + ((w.b.y - w.a.y) / len) * cm) }
  return moveEndpoints(plan, w.b, nb)
}

export function nearestWall(plan: Plan, p: P, maxDist: number): { wall: Wall; t: number; dist: number } | null {
  let best: { wall: Wall; t: number; dist: number } | null = null
  for (const w of plan.walls) {
    const len = wallLength(w)
    if (len < 1) continue
    const t = Math.min(1, Math.max(0, ((p.x - w.a.x) * (w.b.x - w.a.x) + (p.y - w.a.y) * (w.b.y - w.a.y)) / (len * len)))
    const q = lerp(w.a, w.b, t)
    const dist = Math.hypot(q.x - p.x, q.y - p.y)
    if (dist <= maxDist && (!best || dist < best.dist)) best = { wall: w, t, dist }
  }
  return best
}

/** Keep an opening fully inside its wall. */
export function clampOpeningT(w: Wall, width: number, t: number): number {
  const half = width / 2 / Math.max(1, wallLength(w))
  return half >= 0.5 ? 0.5 : Math.min(1 - half, Math.max(half, t))
}

export function addOpening(plan: Plan, kind: 'door' | 'window', wall: Wall, t: number): Plan {
  const width = kind === 'door' ? 90 : 120
  return { ...plan, openings: [...plan.openings, { id: uid('o'), wall: wall.id, t: clampOpeningT(wall, width, t), w: width, kind, flip: false }] }
}

export function openingPose(plan: Plan, o: Opening): { x: number; y: number; angle: number; wall: Wall } | null {
  const w = plan.walls.find((x) => x.id === o.wall)
  if (!w) return null
  const p = lerp(w.a, w.b, o.t)
  return { x: p.x, y: p.y, angle: wallAngle(w), wall: w }
}

export function makeFurn(kind: FKind, x: number, y: number): Furn {
  const d = FURNITURE.find((f) => f.kind === kind) ?? FURNITURE[0]
  return { id: uid('f'), kind, x, y, w: d.w, d: d.d, rot: 0 }
}

export function furnCorners(f: Furn): P[] {
  const a = (f.rot * Math.PI) / 180
  const c = Math.cos(a); const s = Math.sin(a)
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => ({ x: f.x + (sx * f.w / 2) * c - (sy * f.d / 2) * s, y: f.y + (sx * f.w / 2) * s + (sy * f.d / 2) * c }))
}
export function pointInFurn(f: Furn, p: P): boolean {
  const a = (-f.rot * Math.PI) / 180
  const dx = p.x - f.x; const dy = p.y - f.y
  const lx = dx * Math.cos(a) - dy * Math.sin(a)
  const ly = dx * Math.sin(a) + dy * Math.cos(a)
  return Math.abs(lx) <= f.w / 2 && Math.abs(ly) <= f.d / 2
}

export type Sel = { kind: 'wall' | 'opening' | 'furn' | 'label'; id: string }
/** What is under p (cm). tol in cm. */
export function hitTest(plan: Plan, p: P, tol: number): Sel | null {
  for (let i = plan.openings.length - 1; i >= 0; i--) {
    const o = plan.openings[i]
    const pose = openingPose(plan, o)
    if (pose && Math.hypot(pose.x - p.x, pose.y - p.y) <= Math.max(o.w / 2, tol)) return { kind: 'opening', id: o.id }
  }
  for (let i = plan.furn.length - 1; i >= 0; i--) if (pointInFurn(plan.furn[i], p)) return { kind: 'furn', id: plan.furn[i].id }
  for (let i = plan.labels.length - 1; i >= 0; i--) {
    const l = plan.labels[i]
    if (Math.abs(p.x - l.x) <= Math.max(tol, l.text.length * 8) && Math.abs(p.y - l.y) <= Math.max(tol, 18)) return { kind: 'label', id: l.id }
  }
  let best: Wall | null = null
  let bd = Infinity
  for (const w of plan.walls) {
    const n = nearestWall({ ...plan, walls: [w] }, p, w.t / 2 + tol)
    if (n && n.dist < bd) { bd = n.dist; best = w }
  }
  return best ? { kind: 'wall', id: best.id } : null
}

/* ---------- rendering ---------- */
const INK = '#1e293b'
const FS = '#475569'

/** Furniture drawn around (0,0), w across, d deep. Front of the item faces +y. */
export function furnSvg(kind: FKind, w: number, d: number): string {
  const x = -w / 2; const y = -d / 2
  const st = `fill="#ffffff" stroke="${FS}" stroke-width="2.5" stroke-linejoin="round"`
  const ln = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${FS}" stroke-width="2"/>`
  const box = `<rect x="${x}" y="${y}" width="${w}" height="${d}" rx="3" ${st}/>`
  switch (kind) {
    case 'bed': {
      const pw = w * 0.4
      return box + `<rect x="${x + w * 0.07}" y="${y + 6}" width="${pw}" height="${d * 0.14}" rx="4" ${st}/><rect x="${x + w * 0.53}" y="${y + 6}" width="${pw}" height="${d * 0.14}" rx="4" ${st}/>` + ln(x, y + d * 0.3, x + w, y + d * 0.3)
    }
    case 'sofa':
      return box + `<rect x="${x}" y="${y}" width="${w}" height="${d * 0.3}" rx="3" ${st}/><rect x="${x}" y="${y}" width="${w * 0.1}" height="${d}" rx="3" ${st}/><rect x="${x + w * 0.9}" y="${y}" width="${w * 0.1}" height="${d}" rx="3" ${st}/>` + ln(x + w / 2, y + d * 0.3, x + w / 2, y + d)
    case 'table':
      return `<rect x="${x}" y="${y}" width="${w}" height="${d}" rx="${Math.min(w, d) * 0.1}" ${st}/>`
    case 'chair':
      return box + `<rect x="${x}" y="${y}" width="${w}" height="${d * 0.22}" rx="3" ${st}/>`
    case 'desk':
      return box + `<rect x="${x + w * 0.62}" y="${y}" width="${w * 0.38}" height="${d}" ${st}/>` + ln(x + w * 0.62, y + d / 2, x + w, y + d / 2)
    case 'wardrobe':
      return box + ln(x + w / 2, y, x + w / 2, y + d) + ln(x, y, x + w / 2, y + d) + ln(x + w, y, x + w / 2, y + d)
    case 'toilet':
      return `<rect x="${x + w * 0.1}" y="${y}" width="${w * 0.8}" height="${d * 0.28}" rx="3" ${st}/><ellipse cx="0" cy="${y + d * 0.62}" rx="${w * 0.45}" ry="${d * 0.36}" ${st}/>`
    case 'sink':
      return box + `<ellipse cx="0" cy="${y + d * 0.58}" rx="${w * 0.34}" ry="${d * 0.3}" ${st}/><circle cx="0" cy="${y + d * 0.14}" r="${Math.min(w, d) * 0.06}" fill="${FS}"/>`
    case 'stove': {
      const r = Math.min(w, d) * 0.17
      return box + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => `<circle cx="${a * w * 0.22}" cy="${b * d * 0.22}" r="${r}" ${st}/>`).join('')
    }
    case 'fridge':
      return box + ln(x, y + d * 0.35, x + w, y + d * 0.35) + `<rect x="${x + w * 0.82}" y="${y + d * 0.1}" width="3" height="${d * 0.18}" fill="${FS}"/>`
  }
}

function openingSvg(plan: Plan, o: Opening): string {
  const pose = openingPose(plan, o)
  if (!pose) return ''
  const t = pose.wall.t
  const hw = o.w / 2
  let g = `<rect x="${-hw}" y="${-t / 2 - 1}" width="${o.w}" height="${t + 2}" fill="#ffffff"/>`
  if (o.kind === 'door') {
    const sgn = o.flip ? -1 : 1
    g += `<line x1="${-hw}" y1="0" x2="${-hw}" y2="${sgn * o.w}" stroke="${INK}" stroke-width="3"/><path d="M${hw} 0A${o.w} ${o.w} 0 0 ${o.flip ? 0 : 1} ${-hw} ${sgn * o.w}" fill="none" stroke="${FS}" stroke-width="1.5" stroke-dasharray="6 4"/>`
  } else {
    g += `<rect x="${-hw}" y="${-t / 2}" width="${o.w}" height="${t}" fill="#e0f2fe" stroke="${INK}" stroke-width="2"/><line x1="${-hw}" y1="0" x2="${hw}" y2="0" stroke="${INK}" stroke-width="1.5"/>`
  }
  return `<g transform="translate(${r1(pose.x)} ${r1(pose.y)}) rotate(${r1(pose.angle)})">${g}</g>`
}

export interface RenderOpts { unit: Unit; dims: boolean }
export function planInnerSvg(plan: Plan, opts: RenderOpts): string {
  const rooms = findRooms(plan.walls)
  let out = rooms.map((r) => `<polygon points="${r.pts.map((p) => `${p.x},${p.y}`).join(' ')}" fill="#f1f5f9"/>`).join('')
  out += plan.walls.map((w) => `<line x1="${w.a.x}" y1="${w.a.y}" x2="${w.b.x}" y2="${w.b.y}" stroke="${INK}" stroke-width="${w.t}" stroke-linecap="square"/>`).join('')
  out += plan.openings.map((o) => openingSvg(plan, o)).join('')
  out += plan.furn.map((f) => `<g transform="translate(${r1(f.x)} ${r1(f.y)}) rotate(${r1(f.rot)})">${furnSvg(f.kind, f.w, f.d)}</g>`).join('')
  const font = 'font-family="system-ui, sans-serif"'
  if (opts.dims) {
    for (const w of plan.walls) {
      const len = wallLength(w)
      if (len < 20) continue
      let ang = wallAngle(w)
      if (ang > 90 || ang <= -90) ang += 180
      const m = lerp(w.a, w.b, 0.5)
      out += `<text transform="translate(${r1(m.x)} ${r1(m.y)}) rotate(${r1(ang)}) translate(0 ${-(w.t / 2 + 8)})" text-anchor="middle" ${font} font-size="18" fill="#64748b">${escXml(fmtLen(len, opts.unit))}</text>`
    }
  }
  for (const r of rooms) {
    const lab = plan.labels.find((l) => pointInPoly({ x: l.x, y: l.y }, r.pts))
    const at = lab ? { x: lab.x, y: lab.y + 30 } : r.at
    out += `<text x="${r1(at.x)}" y="${r1(at.y)}" text-anchor="middle" ${font} font-size="20" fill="#475569">${escXml(fmtArea(r.area, opts.unit))}</text>`
  }
  out += plan.labels.map((l) => `<text x="${l.x}" y="${l.y}" text-anchor="middle" ${font} font-size="26" font-weight="600" fill="#0f172a">${escXml(l.text)}</text>`).join('')
  return out
}

export function planBounds(plan: Plan): Rect {
  const pts: P[] = [
    ...plan.walls.flatMap((w) => [w.a, w.b]),
    ...plan.furn.flatMap(furnCorners),
    ...plan.labels.flatMap((l) => [{ x: l.x - l.text.length * 7, y: l.y - 24 }, { x: l.x + l.text.length * 7, y: l.y + 40 }]),
  ]
  return pts.length ? rectOfPoints(pts) : { x: 0, y: 0, w: 600, h: 400 }
}

/** Scale bar: 1 m (metric) or 5 ft (imperial) with end ticks. */
export function scaleBarSvg(x: number, y: number, unit: Unit): string {
  const len = unit === 'metric' ? 100 : 152.4
  const label = unit === 'metric' ? '1 m' : '5 ft'
  return `<g stroke="#334155" stroke-width="3"><line x1="${x}" y1="${y}" x2="${x + len}" y2="${y}"/><line x1="${x}" y1="${y - 8}" x2="${x}" y2="${y + 8}"/><line x1="${x + len}" y1="${y - 8}" x2="${x + len}" y2="${y + 8}"/></g><text x="${x + len / 2}" y="${y - 14}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="20" fill="#334155">${label}</text>`
}

export function planToSvg(plan: Plan, opts: RenderOpts, pad = 80): { svg: string; w: number; h: number } {
  const b = planBounds(plan)
  const x0 = b.x - pad; const y0 = b.y - pad
  const wCm = Math.max(b.w + pad * 2, 320)
  const hCm = b.h + pad * 2 + 50
  const k = Math.min(1, 4000 / Math.max(wCm, hCm)) * 0.5 // 0.5 px per cm: 1 m = 50 px
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(wCm * k)}" height="${Math.ceil(hCm * k)}" viewBox="${x0} ${y0} ${wCm} ${hCm}"><rect x="${x0}" y="${y0}" width="${wCm}" height="${hCm}" fill="#ffffff"/>${planInnerSvg(plan, opts)}${scaleBarSvg(x0 + pad, y0 + hCm - 36, opts.unit)}</svg>`
  return { svg, w: Math.ceil(wCm * k), h: Math.ceil(hCm * k) }
}

export const SAMPLE_PLAN: Plan = (() => {
  const w = (id: string, ax: number, ay: number, bx: number, by: number): Wall => ({ id, a: { x: ax, y: ay }, b: { x: bx, y: by }, t: WALL_T })
  const walls = [w('r0', 0, 0, 300, 0), w('r0b', 300, 0, 500, 0), w('r1', 500, 0, 500, 400), w('r2b', 500, 400, 300, 400), w('r2', 300, 400, 0, 400), w('r3', 0, 400, 0, 0), w('mid', 300, 0, 300, 400)]
  return {
    walls,
    openings: [
      { id: 'od', wall: 'mid', t: 0.7, w: 90, kind: 'door', flip: false },
      { id: 'od2', wall: 'r2', t: 0.75, w: 90, kind: 'door', flip: true },
      { id: 'ow', wall: 'r0', t: 0.35, w: 120, kind: 'window', flip: false },
    ],
    furn: [
      { ...makeFurn('bed', 90, 120), id: 'fb' },
      { ...makeFurn('wardrobe', 230, 33), id: 'fw' },
      { ...makeFurn('desk', 100, 360), id: 'fd', rot: 180 },
      { ...makeFurn('sofa', 400, 330), id: 'fs' },
      { ...makeFurn('table', 400, 160), id: 'ft' },
    ],
    labels: [{ id: 'l1', x: 150, y: 250, text: 'Bedroom' }, { id: 'l2', x: 400, y: 260, text: 'Living' }],
  }
})()

export function serializePlan(plan: Plan): string {
  return JSON.stringify({ app: 'gawe-floorplan', v: 1, unit: 'cm', ...plan }, null, 2)
}

const n = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const pt = (v: unknown): P | null => {
  const o = v as { x?: unknown; y?: unknown }
  return o && typeof o.x === 'number' && typeof o.y === 'number' && Number.isFinite(o.x) && Number.isFinite(o.y) ? { x: o.x, y: o.y } : null
}
export function parsePlan(text: string): Plan | null {
  let raw: Record<string, unknown>
  try { raw = JSON.parse(text) } catch { return null }
  if (!raw || !Array.isArray(raw.walls)) return null
  const walls: Wall[] = []
  for (const w of raw.walls as Record<string, unknown>[]) {
    const a = pt(w?.a); const b = pt(w?.b)
    if (!a || !b || typeof w.id !== 'string') return null
    walls.push({ id: w.id, a, b, t: Math.min(60, Math.max(5, n(w.t, WALL_T))) })
  }
  const ids = new Set(walls.map((w) => w.id))
  const kinds = FURNITURE.map((f) => f.kind)
  const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]).slice(0, 2000) : [])
  return {
    walls,
    openings: arr(raw.openings).filter((o) => typeof o.id === 'string' && ids.has(o.wall as string)).map((o) => ({
      id: o.id as string, wall: o.wall as string, t: Math.min(1, Math.max(0, n(o.t, 0.5))), w: Math.min(400, Math.max(30, n(o.w, 90))), kind: o.kind === 'window' ? 'window' : 'door', flip: !!o.flip,
    })),
    furn: arr(raw.furn).filter((f) => typeof f.id === 'string' && kinds.includes(f.kind as FKind)).map((f) => ({
      id: f.id as string, kind: f.kind as FKind, x: n(f.x), y: n(f.y), w: Math.min(1000, Math.max(10, n(f.w, 100))), d: Math.min(1000, Math.max(10, n(f.d, 100))), rot: n(f.rot),
    })),
    labels: arr(raw.labels).filter((l) => typeof l.id === 'string').map((l) => ({ id: l.id as string, x: n(l.x), y: n(l.y), text: typeof l.text === 'string' ? l.text.slice(0, 80) : '' })),
  }
}
