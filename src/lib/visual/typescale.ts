/** Modular type scale + font pairing logic. Pure. */

export interface ScaleStep { step: number; px: number; rem: number }
export const roundTo = (n: number, d: number) => { const k = 10 ** d; return Math.round(n * k) / k }
export const stepName = (n: number) => (n < 0 ? `m${-n}` : String(n))

export function modularScale(base: number, ratio: number, from: number, to: number): ScaleStep[] {
  const out: ScaleStep[] = []
  for (let n = from; n <= to; n++) {
    const px = base * ratio ** n
    out.push({ step: n, px: roundTo(px, 2), rem: roundTo(px / 16, 3) })
  }
  return out
}

export type Unit = 'rem' | 'px'
const val = (s: ScaleStep, u: Unit) => (u === 'rem' ? `${s.rem}rem` : `${s.px}px`)

export interface Pairing { name: string; heading: string; body: string; mono: string; note: string }
export const SERIF = 'Georgia, "Times New Roman", Times, serif'
export const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
export const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
export const PAIRINGS: Pairing[] = [
  { name: 'Serif + Sans', heading: SERIF, body: SANS, mono: MONO, note: 'Classic editorial: serif headlines, sans body.' },
  { name: 'Sans + Sans', heading: SANS, body: SANS, mono: MONO, note: 'One family, contrast by weight.' },
  { name: 'Sans + Serif', heading: SANS, body: SERIF, mono: MONO, note: 'Modern headlines over a readable serif body.' },
  { name: 'Humanist', heading: '"Trebuchet MS", "Segoe UI", sans-serif', body: 'Georgia, serif', mono: MONO, note: 'Warm and friendly.' },
  { name: 'Technical', heading: MONO, body: SANS, mono: MONO, note: 'Monospace accents for developer docs.' },
]

export function cssVars(steps: ScaleStep[], u: Unit, p: Pairing, lh: number, ls: number): string {
  const lines = steps.map((s) => `  --step-${stepName(s.step)}: ${val(s, u)};`)
  return `:root {\n${lines.join('\n')}\n  --font-heading: ${p.heading};\n  --font-body: ${p.body};\n  --font-mono: ${p.mono};\n  --leading: ${lh};\n  --tracking: ${ls}em;\n}`
}
export function tailwindTheme(steps: ScaleStep[], u: Unit, p: Pairing): string {
  const lines = steps.map((s) => `  --text-step-${stepName(s.step)}: ${val(s, u)};`)
  return `@theme {\n${lines.join('\n')}\n  --font-heading: ${p.heading};\n  --font-body: ${p.body};\n  --font-mono: ${p.mono};\n}`
}
export function scaleJson(steps: ScaleStep[], u: Unit, p: Pairing, lh: number, ls: number): string {
  return JSON.stringify({
    fontSize: Object.fromEntries(steps.map((s) => [`step-${stepName(s.step)}`, val(s, u)])),
    fontFamily: { heading: p.heading, body: p.body, mono: p.mono },
    lineHeight: lh, letterSpacing: `${ls}em`,
  }, null, 2)
}
