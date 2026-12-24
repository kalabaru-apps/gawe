// Waves, interference, refraction, thin lens, 2D finite-difference ripple tank. SI units.

export interface Wave { A: number; f: number; phase: number; dir: 1 | -1 }
/** y = A sin(k x - dir*omega*t + phase), k = 2 pi f / v. dir=+1 travels toward +x. phase in radians. */
export function waveY(w: Wave, v: number, x: number, t: number): number {
  const k = (2 * Math.PI * w.f) / v
  return w.A * Math.sin(k * x - w.dir * 2 * Math.PI * w.f * t + w.phase)
}
export const superpose = (a: Wave, b: Wave, v: number, x: number, t: number) => waveY(a, v, x, t) + waveY(b, v, x, t)

// ---- double slit ----
const sinc = (x: number) => (Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x)
/** Normalised intensity (1 at centre) at screen position y. d slit separation, a slit width, L screen distance, lambda: all metres. */
export function doubleSlit(y: number, lambda: number, d: number, a: number, L: number): number {
  const s = y / Math.hypot(y, L)
  const beta = (Math.PI * a * s) / lambda, alpha = (Math.PI * d * s) / lambda
  const env = sinc(beta)
  return Math.cos(alpha) ** 2 * env * env
}
export const singleSlit = (y: number, lambda: number, a: number, L: number) => {
  const beta = (Math.PI * a * (y / Math.hypot(y, L))) / lambda
  return sinc(beta) ** 2
}
export const fringeSpacing = (lambda: number, d: number, L: number) => (lambda * L) / d
/** Position of the first single-slit minimum on the screen, or null if lambda > a (no minimum). */
export function firstMinimum(lambda: number, a: number, L: number): { theta: number; y: number } | null {
  const s = lambda / a
  if (!(s < 1)) return null
  const theta = Math.asin(s)
  return { theta, y: L * Math.tan(theta) }
}

/** Approximate visible wavelength (nm) to sRGB. */
export function wavelengthRGB(nm: number): [number, number, number] {
  let r = 0, g = 0, b = 0
  if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1 }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1 }
  else if (nm < 510) { g = 1; b = -(nm - 510) / 20 }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1 }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65 }
  else if (nm <= 780) { r = 1 }
  let f = 1
  if (nm >= 380 && nm < 420) f = 0.3 + (0.7 * (nm - 380)) / 40
  else if (nm > 700 && nm <= 780) f = 0.3 + (0.7 * (780 - nm)) / 80
  else if (nm < 380 || nm > 780) f = 0
  const c = (v: number) => Math.round(255 * Math.pow(Math.max(0, v * f), 0.8))
  return [c(r), c(g), c(b)]
}

// ---- refraction ----
export interface Refraction { tir: boolean; theta2: number | null; critical: number | null }
/** Angles in degrees from the normal. */
export function snell(theta1Deg: number, n1: number, n2: number): Refraction {
  const critical = n1 > n2 ? (Math.asin(n2 / n1) * 180) / Math.PI : null
  const s = (n1 * Math.sin((theta1Deg * Math.PI) / 180)) / n2
  if (Math.abs(s) > 1) return { tir: true, theta2: null, critical }
  return { tir: false, theta2: (Math.asin(s) * 180) / Math.PI, critical }
}

/** Thin lens: 1/f = 1/do + 1/di (real-is-positive). Returns null if image at infinity (do = f). */
export function thinLens(f: number, dObj: number): { di: number; m: number; real: boolean; upright: boolean } | null {
  if (!Number.isFinite(f) || !(dObj > 0) || f === 0 || Math.abs(dObj - f) < 1e-12) return null
  const di = (f * dObj) / (dObj - f)
  const m = -di / dObj
  return { di, m, real: di > 0, upright: m > 0 }
}

// ---- 2D ripple tank ----
export interface Tank { nx: number; ny: number; u: Float32Array; p: Float32Array; n: Float32Array; wall: Uint8Array }
export const MAX_COURANT = 0.7 // 2D CFL limit is 1/sqrt(2) = 0.7071
export function createTank(nx: number, ny: number): Tank {
  const n = nx * ny
  return { nx, ny, u: new Float32Array(n), p: new Float32Array(n), n: new Float32Array(n), wall: new Uint8Array(n) }
}
export function clearTank(t: Tank) { t.u.fill(0); t.p.fill(0); t.n.fill(0) }
export function dropRipple(t: Tank, cx: number, cy: number, amp = 1, radius = 3) {
  const r = Math.ceil(radius * 3)
  for (let j = Math.max(1, Math.floor(cy) - r); j <= Math.min(t.ny - 2, Math.floor(cy) + r); j++) {
    for (let i = Math.max(1, Math.floor(cx) - r); i <= Math.min(t.nx - 2, Math.floor(cx) + r); i++) {
      const k = j * t.nx + i
      if (t.wall[k]) continue
      const d2 = (i - cx) ** 2 + (j - cy) ** 2
      t.u[k] += amp * Math.exp(-d2 / (2 * radius * radius))
      t.p[k] = t.u[k]
    }
  }
}
export type Barrier = 'none' | 'single' | 'double'
export function setBarrier(t: Tank, kind: Barrier, slitWidth = 6, sep = 24) {
  t.wall.fill(0)
  if (kind === 'none') return
  const x = Math.round(t.nx * 0.3)
  const cy = t.ny / 2
  for (let j = 0; j < t.ny; j++) {
    const open = kind === 'single' ? Math.abs(j - cy) <= slitWidth / 2 : Math.abs(Math.abs(j - cy) - sep / 2) <= slitWidth / 2
    if (open) continue
    for (let i = x - 1; i <= x + 1; i++) { const k = j * t.nx + i; t.wall[k] = 1; t.u[k] = 0; t.p[k] = 0 }
  }
}
/** One leapfrog step. courant = c dt/dx (clamped to MAX_COURANT), damping 0..0.2; a sponge layer absorbs at edges. */
export function stepTank(t: Tank, courant: number, damping: number) {
  const { nx, ny, u, p, n, wall } = t
  const C2 = Math.min(Math.max(courant, 0), MAX_COURANT) ** 2
  const sponge = 14
  for (let j = 1; j < ny - 1; j++) {
    for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i
      if (wall[k]) { n[k] = 0; continue }
      const lap = u[k - 1] + u[k + 1] + u[k - nx] + u[k + nx] - 4 * u[k]
      const e = Math.min(i, nx - 1 - i, j, ny - 1 - j)
      const g = damping + (e < sponge ? 0.25 * ((sponge - e) / sponge) ** 2 : 0)
      n[k] = (2 * u[k] - (1 - g) * p[k] + C2 * lap) / (1 + g)
    }
  }
  t.p = u; t.u = n; t.n = p
}

// ---- seeded helper not needed here ----
