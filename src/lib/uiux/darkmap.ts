// Light palette to dark counterparts: OKLCH lightness inversion, pushed until a WCAG contrast target holds. Pure, no DOM.
import { hexToOklch, oklchToHex, parseHex } from './oklch.ts'

export interface RoleColour { role: string; hex: string }
export interface Mapped { role: string; from: string; to: string; fromRatio: number | null; ratio: number; target: number; ok: boolean }

/** WCAG 2.x relative luminance. */
export function luminance(hex: string): number | null {
  const rgb = parseHex(hex)
  if (!rgb) return null
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio, 1 to 21. Null when either colour is not hex. */
export function contrastRatio(a: string, b: string): number | null {
  const la = luminance(a)
  const lb = luminance(b)
  if (la === null || lb === null) return null
  const hi = Math.max(la, lb)
  const lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * Inverts OKLCH lightness, then steps it toward white (dark background) or black (light background)
 * in 0.005 steps until the contrast target holds. Hue and chroma are kept, gamut-mapped to sRGB.
 */
export function mapToDark(hex: string, bgHex: string, target = 4.5): { to: string; ratio: number; ok: boolean } | null {
  const c = hexToOklch(hex)
  const bg = hexToOklch(bgHex)
  if (!c || !bg) return null
  const dir = bg.l < 0.5 ? 1 : -1
  let l = 1 - c.l
  for (let i = 0; i <= 200; i++) {
    const to = oklchToHex({ ...c, l: Math.min(1, Math.max(0, l)) })
    const ratio = contrastRatio(to, bgHex) ?? 0
    if (ratio >= target) return { to, ratio, ok: true }
    if ((dir > 0 && l >= 1) || (dir < 0 && l <= 0)) break
    l += dir * 0.005
  }
  // ponytail: no hue or chroma compensation at the extreme; reports ok:false instead. Add a chroma taper when mid-tones look grey.
  const to = oklchToHex({ ...c, l: dir > 0 ? 1 : 0 })
  return { to, ratio: contrastRatio(to, bgHex) ?? 0, ok: false }
}

export function mapPalette(palette: RoleColour[], bgHex: string, target = 4.5): Mapped[] {
  const out: Mapped[] = []
  for (const p of palette) {
    const m = mapToDark(p.hex, bgHex, target)
    if (!m) continue
    out.push({ role: p.role, from: p.hex, to: m.to, fromRatio: contrastRatio(p.hex, bgHex), ratio: m.ratio, target, ok: m.ok })
  }
  return out
}

/** Lines: "role #hex", "#hex role" or "role: #hex". Unnamed colours get color-N. */
export function parsePalette(text: string): { colours: RoleColour[]; errors: string[] } {
  const colours: RoleColour[] = []
  const errors: string[] = []
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim()
    if (!line) return
    const m = /#[0-9a-f]{3,8}\b/i.exec(line)
    if (!m || !parseHex(m[0])) return errors.push(`Line ${i + 1}: no valid hex colour`)
    const role = line.replace(m[0], '').replace(/[:=\-\s]+/g, ' ').trim() || `color-${colours.length + 1}`
    colours.push({ role, hex: m[0].toLowerCase() })
  })
  return { colours, errors }
}

export const cssSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'color'

/** CSS for light values, a prefers-color-scheme dark block, and a data-theme="dark" block. */
export function darkCss(light: RoleColour[], dark: { role: string; to: string }[]): string {
  const rows = (pairs: { name: string; value: string }[]) => pairs.map((p) => `  --color-${p.name}: ${p.value};`).join('\n')
  const lightRows = light.map((c) => ({ name: cssSlug(c.role), value: c.hex }))
  const darkRows = dark.map((c) => ({ name: cssSlug(c.role), value: c.to }))
  return [
    `:root {\n${rows(lightRows)}\n}`,
    `@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {\n${rows(darkRows).replace(/^/gm, '  ')}\n  }\n}`,
    `:root[data-theme="dark"] {\n${rows(darkRows)}\n}`,
  ].join('\n\n')
}
