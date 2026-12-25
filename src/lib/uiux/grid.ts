// Spacing scale, column grid maths, breakpoint table and CSS/Tailwind exports. Pure, no DOM.

export interface Breakpoint { name: string; min: number }
export const BREAKPOINTS_DEFAULT: Breakpoint[] = [
  { name: 'sm', min: 640 },
  { name: 'md', min: 768 },
  { name: 'lg', min: 1024 },
  { name: 'xl', min: 1280 },
  { name: '2xl', min: 1536 },
]

const MULTIPLIERS = [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24]

export interface SpaceStep { key: string; px: number }

/** Multiples of the base unit, or a modular scale base * ratio^i. Modular steps start one below base. */
export function spacingScale(base: number, mode: 'multiples' | 'modular', ratio = 1.5, count = 12): SpaceStep[] {
  if (mode === 'multiples') {
    return MULTIPLIERS.slice(0, count).map((k) => ({ key: String(k), px: base * k }))
  }
  // ponytail: modular steps rounded to 0.1 px, no optical rounding; add when text sits off the grid.
  return Array.from({ length: count }, (_, i) => {
    const px = Math.round(base * ratio ** (i - 1) * 10) / 10
    return { key: `m${i - 1}`, px }
  })
}

export interface GridSpec { width: number; columns: number; gutter: number; margin: number; maxWidth: number }
export interface GridColumn { index: number; left: number; width: number }

/** Textbook column grid. Content box is min(width, maxWidth) minus margins, centred in the viewport. */
export function columnGrid(g: GridSpec): { error?: string; contentWidth?: number; columnWidth?: number; columns?: GridColumn[] } {
  if (![g.width, g.columns, g.gutter, g.margin, g.maxWidth].every(Number.isFinite)) return { error: 'input' }
  if (!Number.isInteger(g.columns) || g.columns < 1) return { error: 'columns' }
  if (g.width <= 0 || g.gutter < 0 || g.margin < 0) return { error: 'range' }
  const frame = Math.min(g.width, g.maxWidth)
  const contentWidth = frame - 2 * g.margin
  if (contentWidth <= 0) return { error: 'margin' }
  const columnWidth = (contentWidth - g.gutter * (g.columns - 1)) / g.columns
  if (columnWidth <= 0) return { error: 'gutter' }
  const start = (g.width - frame) / 2 + g.margin
  const columns = Array.from({ length: g.columns }, (_, i) => ({ index: i + 1, left: start + i * (columnWidth + g.gutter), width: columnWidth }))
  return { contentWidth, columnWidth, columns }
}

export function spacingCss(scale: SpaceStep[]): string {
  return `:root {\n${scale.map((s) => `  --space-${s.key.replace('.', '_')}: ${s.px}px;`).join('\n')}\n}`
}

export function tailwindSpacing(scale: SpaceStep[]): string {
  return `spacing: {\n${scale.map((s) => `  "${s.key}": "${s.px}px",`).join('\n')}\n}`
}

export function breakpointCss(bps: Breakpoint[]): string {
  return `:root {\n${bps.map((b) => `  --breakpoint-${b.name}: ${b.min}px;`).join('\n')}\n}`
}
