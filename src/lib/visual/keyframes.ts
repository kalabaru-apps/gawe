/** Keyframe animation + cubic-bezier logic. Pure. */

export interface Frame { id: number; at: number; tx: number; ty: number; scale: number; rotate: number; opacity: number; bg: string; radius: number }
export type Bezier = [number, number, number, number]

export const BASE_FRAME: Omit<Frame, 'id' | 'at'> = { tx: 0, ty: 0, scale: 1, rotate: 0, opacity: 1, bg: '#6366f1', radius: 12 }
export const mkFrame = (id: number, at: number, p: Partial<Frame> = {}): Frame => ({ ...BASE_FRAME, ...p, id, at })

export const clampStop = (n: number) => Math.min(100, Math.max(0, Math.round(Number.isFinite(n) ? n : 0)))

/** Sort by stop. */
export const sortFrames = (f: Frame[]) => [...f].sort((a, b) => a.at - b.at)

/** Sort and merge frames sharing a stop (the later entry in input order wins). */
export function mergeFrames(f: Frame[]): Frame[] {
  const m = new Map<number, Frame>()
  for (const fr of f) m.set(clampStop(fr.at), { ...fr, at: clampStop(fr.at) })
  return sortFrames([...m.values()])
}

export const TIMING_PRESETS: Record<string, Bezier> = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
}
const same = (a: Bezier, b: Bezier) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9)
const r3 = (n: number) => Math.round(n * 1000) / 1000

export function timingToString(b: Bezier): string {
  for (const [k, v] of Object.entries(TIMING_PRESETS)) if (same(b, v)) return k
  return `cubic-bezier(${b.map(r3).join(', ')})`
}

/** Parse a timing function or preset name. x values must be within 0..1 (CSS rule). */
export function parseBezier(s: string): Bezier | null {
  const t = s.trim().toLowerCase()
  if (TIMING_PRESETS[t]) return [...TIMING_PRESETS[t]] as Bezier
  const m = /^cubic-bezier\(\s*([^)]*)\)$/.exec(t)
  if (!m) return null
  const n = m[1].split(',').map((x) => x.trim())
  if (n.length !== 4 || n.some((x) => !/^-?\d*\.?\d+$/.test(x))) return null
  const v = n.map(Number) as Bezier
  if (v[0] < 0 || v[0] > 1 || v[2] < 0 || v[2] > 1) return null
  return v
}

/** Point on the bezier curve at parameter t (for drawing the mini curve). */
export function bezierPoint(b: Bezier, t: number): [number, number] {
  const u = 1 - t
  const f = (p1: number, p2: number) => 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t
  return [f(b[0], b[2]), f(b[1], b[3])]
}

export interface AnimSettings {
  duration: number; delay: number; iterations: string; direction: 'normal' | 'reverse' | 'alternate' | 'alternate-reverse'
  fill: 'none' | 'forwards' | 'backwards' | 'both'; timing: Bezier
}
export const DEFAULT_ANIM: AnimSettings = { duration: 1200, delay: 0, iterations: 'infinite', direction: 'normal', fill: 'both', timing: TIMING_PRESETS.ease }

/** Which property groups differ between frames (only those get emitted). */
export function activeProps(frames: Frame[]) {
  const a = frames[0]
  const diff = (k: keyof Frame) => frames.some((f) => f[k] !== a[k])
  return {
    transform: (['tx', 'ty', 'scale', 'rotate'] as const).some(diff),
    opacity: diff('opacity'), bg: diff('bg'), radius: diff('radius'),
  }
}

const num = (n: number) => String(Math.round(n * 1000) / 1000)
export function frameDecls(f: Frame, act: ReturnType<typeof activeProps>): [string, string][] {
  const d: [string, string][] = []
  if (act.transform) d.push(['transform', `translate(${num(f.tx)}px, ${num(f.ty)}px) scale(${num(f.scale)}) rotate(${num(f.rotate)}deg)`])
  if (act.opacity) d.push(['opacity', num(f.opacity)])
  if (act.bg) d.push(['background-color', f.bg])
  if (act.radius) d.push(['border-radius', `${num(f.radius)}px`])
  return d
}

export function keyframesCss(frames: Frame[], name = 'my-animation'): string {
  const fs = mergeFrames(frames)
  const act = activeProps(fs)
  const body = fs.map((f) => `  ${f.at}% {\n${frameDecls(f, act).map(([p, v]) => `    ${p}: ${v};`).join('\n')}\n  }`).join('\n')
  return `@keyframes ${name} {\n${body}\n}`
}

export function animRule(s: AnimSettings, name = 'my-animation'): string {
  const parts = [`${name}`, `${num(s.duration)}ms`, timingToString(s.timing)]
  if (s.delay) parts.push(`${num(s.delay)}ms`)
  parts.push(s.iterations)
  if (s.direction !== 'normal') parts.push(s.direction)
  if (s.fill !== 'none') parts.push(s.fill)
  return `.animated {\n  animation: ${parts.join(' ')};\n}`
}

export const fullCss = (frames: Frame[], s: AnimSettings, name = 'my-animation') =>
  `${keyframesCss(frames, name)}\n\n${animRule(s, name)}\n\n@media (prefers-reduced-motion: reduce) {\n  .animated { animation: none; }\n}`

/** Animation preview shorthand for a given element (no name interpolation needed in tests). */
export const animShorthand = (s: AnimSettings, name: string) => animRule(s, name).split('animation: ')[1].replace(/;\n\}$/, '')

let n = 0
const F = (at: number, p: Partial<Frame> = {}) => mkFrame(++n, at, p)
export const ANIM_PRESETS: { name: string; frames: () => Frame[]; settings?: Partial<AnimSettings> }[] = [
  { name: 'Bounce', frames: () => [F(0), F(40, { ty: -60 }), F(60, { ty: 0 }), F(80, { ty: -20 }), F(100)], settings: { timing: TIMING_PRESETS['ease-out'] } },
  { name: 'Pulse', frames: () => [F(0), F(50, { scale: 1.15, opacity: 0.8 }), F(100)], settings: { timing: TIMING_PRESETS['ease-in-out'] } },
  { name: 'Shake', frames: () => [F(0), F(20, { tx: -14 }), F(40, { tx: 14 }), F(60, { tx: -10 }), F(80, { tx: 10 }), F(100)], settings: { duration: 600, timing: TIMING_PRESETS.linear } },
  { name: 'Fade in up', frames: () => [F(0, { ty: 30, opacity: 0 }), F(100)], settings: { iterations: '1', timing: TIMING_PRESETS['ease-out'] } },
  { name: 'Spin', frames: () => [F(0, { radius: 24 }), F(100, { rotate: 360, radius: 24 })], settings: { timing: TIMING_PRESETS.linear } },
  { name: 'Wobble', frames: () => [F(0), F(25, { tx: -20, rotate: -6 }), F(50, { tx: 14, rotate: 4 }), F(75, { tx: -8, rotate: -2 }), F(100)], settings: { timing: TIMING_PRESETS['ease-in-out'] } },
]
