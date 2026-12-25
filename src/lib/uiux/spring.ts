// Damped spring step response (closed form), CSS linear() easing, Framer Motion and SwiftUI params. Pure, no DOM.
// Model: m x'' = -k (x - 1) - c x', start at 0 at rest, target 1.

export interface Spring { mass: number; stiffness: number; damping: number }

export const SETTLE = 0.001 // envelope threshold for "settled"

/** Damping ratio zeta = c / (2 sqrt(k m)). 1 is critical, below 1 overshoots. */
export function dampingRatio(s: Spring): number {
  return s.damping / (2 * Math.sqrt(s.stiffness * s.mass))
}

/** Position at time t (seconds), 0 at t=0 and 1 at rest. */
export function springPosition(s: Spring, t: number): number {
  const w0 = Math.sqrt(s.stiffness / s.mass)
  const z = dampingRatio(s)
  if (z < 1) {
    const wd = w0 * Math.sqrt(1 - z * z)
    return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + ((z * w0) / wd) * Math.sin(wd * t))
  }
  if (z === 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t)
  const r1 = w0 * (-z + Math.sqrt(z * z - 1))
  const r2 = w0 * (-z - Math.sqrt(z * z - 1))
  return 1 - (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1)
}

/** Peak overshoot as a fraction of the step (0.25 = 25 percent past target). */
export function overshoot(s: Spring): number {
  const z = dampingRatio(s)
  if (z >= 1) return 0
  return Math.exp((-z * Math.PI) / Math.sqrt(1 - z * z))
}

/** Time until the envelope is inside SETTLE, in seconds. */
export function settleTime(s: Spring): number {
  const w0 = Math.sqrt(s.stiffness / s.mass)
  const z = dampingRatio(s)
  const rate = z < 1 ? z * w0 : w0 * (z - Math.sqrt(z * z - 1)) // slowest root magnitude
  return Math.log(1 / SETTLE) / rate
}

/** Sampled curve for CSS linear(): first point 0, last point 1, 4 decimals. */
export function linearEasing(s: Spring, points = 32): string {
  const T = settleTime(s)
  const vals: string[] = []
  for (let i = 0; i <= points; i++) {
    const v = i === 0 ? 0 : i === points ? 1 : springPosition(s, (i / points) * T)
    vals.push(String(Math.round(v * 1e4) / 1e4))
  }
  return `linear(${vals.join(', ')})`
}

/** Framer Motion spring props: the same three numbers. */
export function framerParams(s: Spring): string {
  return JSON.stringify({ type: 'spring', stiffness: s.stiffness, damping: s.damping, mass: s.mass })
}

/**
 * SwiftUI spring(response:dampingFraction:). Response is the period 2 pi / sqrt(k/m).
 * SwiftUI has no mass parameter, so the values describe the mass-normalised spring.
 */
export function swiftuiParams(s: Spring): { response: number; dampingFraction: number } {
  return {
    response: (2 * Math.PI) / Math.sqrt(s.stiffness / s.mass),
    dampingFraction: dampingRatio(s),
  }
}

export function swiftuiSnippet(s: Spring): string {
  const p = swiftuiParams(s)
  return `.spring(response: ${+p.response.toFixed(3)}, dampingFraction: ${+p.dampingFraction.toFixed(3)})`
}
