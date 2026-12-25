// W3C Design Tokens (DTCG) file: parse, validate, alias resolution with cycle detection, and exporters. Pure, no DOM.
// Modes: the $value is the light value; a dark override lives in $extensions.modes.dark.
import { parseColor, oklchToHex, parseHex } from './oklch.ts'

export type Mode = 'light' | 'dark'
export type Tree = Record<string, unknown>

export interface Flat { path: string; type?: string; value: unknown; modes: Record<string, unknown> }
export interface Resolved { path: string; type?: string; value?: string; error?: string }
export interface Issue { path: string; message: string }

const ALIAS = /^\{([^{}]+)\}$/
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)

const stringify = (v: unknown): string => {
  if (isObj(v) && 'value' in v && 'unit' in v) return `${String(v.value)}${String(v.unit)}`
  return String(v)
}

/** Collects leaf tokens (objects with $value). Structural problems go to issues. */
export function flatten(tree: unknown): { tokens: Flat[]; issues: Issue[] } {
  const tokens: Flat[] = []
  const issues: Issue[] = []
  const walk = (node: unknown, path: string[], inherited?: string) => {
    const p = path.join('.') || '(root)'
    if (!isObj(node)) return issues.push({ path: p, message: 'Not a group or token object' })
    const type = typeof node.$type === 'string' ? node.$type : inherited
    if ('$value' in node) {
      if (node.$value === undefined || node.$value === '') issues.push({ path: p, message: 'Missing $value' })
      const ext = isObj(node.$extensions) && isObj(node.$extensions.modes) ? node.$extensions.modes : {}
      tokens.push({ path: p, type, value: node.$value, modes: ext })
      return
    }
    // a $type with no $value and no children is a broken token; with children it is just a typed group
    const hasChildren = Object.keys(node).some((k) => !k.startsWith('$'))
    if ('$type' in node && !hasChildren) issues.push({ path: p, message: 'Missing $value' })
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith('$')) continue
      walk(v, [...path, k], type)
    }
  }
  if (!isObj(tree)) return { tokens, issues: [{ path: '(root)', message: 'File must be a JSON object' }] }
  for (const [k, v] of Object.entries(tree)) {
    if (!k.startsWith('$')) walk(v, [k])
  }
  return { tokens, issues }
}

function resolveOne(map: Map<string, Flat>, path: string, mode: Mode, stack: string[]): { value?: string; error?: string } {
  const t = map.get(path)
  if (!t) return { error: `Unknown token {${path}}` }
  if (stack.includes(path)) return { error: `Cycle: ${[...stack, path].join(' -> ')}` }
  const raw = mode === 'dark' && t.modes.dark !== undefined ? t.modes.dark : t.value
  if (raw === undefined || raw === '') return { error: 'Missing value' }
  if (typeof raw === 'string' && ALIAS.test(raw)) {
    const target = raw.slice(1, -1)
    if (!map.has(target)) return { error: `Broken alias ${raw}` }
    return resolveOne(map, target, mode, [...stack, path])
  }
  return { value: stringify(raw) }
}

/** Resolves every token in one mode. Aliases follow the same mode, cycles and missing targets become errors. */
export function resolveAll(tokens: Flat[], mode: Mode): Resolved[] {
  const map = new Map(tokens.map((t) => [t.path, t]))
  return tokens.map((t) => ({ path: t.path, type: t.type, ...resolveOne(map, t.path, mode, []) }))
}

export function validate(tree: unknown): Issue[] {
  const { tokens, issues } = flatten(tree)
  const out = [...issues]
  for (const mode of ['light', 'dark'] as Mode[]) {
    for (const r of resolveAll(tokens, mode)) {
      if (r.error && !out.some((i) => i.path === r.path && i.message === r.error)) {
        out.push({ path: r.path, message: mode === 'dark' ? `${r.error} (dark)` : r.error })
      }
    }
  }
  return out
}

export function parseDtcg(text: string): { tree?: Tree; error?: string } {
  try {
    const v: unknown = JSON.parse(text)
    if (!isObj(v)) return { error: 'File must be a JSON object' }
    return { tree: v }
  } catch (e) {
    return { error: `Invalid JSON: ${(e as Error).message}` }
  }
}

/** Token path to a CSS/Sass name: color.brand.500 -> color-brand-500 */
export const toName = (path: string) =>
  path.split('.').map((p) => p.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).join('-')

const okRows = (rs: Resolved[]) => rs.filter((r): r is Resolved & { value: string } => r.value !== undefined)

export function cssVars(rs: Resolved[], selector = ':root'): string {
  const lines = okRows(rs).map((r) => `  --${toName(r.path)}: ${r.value};`)
  return `${selector} {\n${lines.join('\n')}\n}`
}

const TW_NS: Record<string, string> = { color: 'color', dimension: 'spacing', fontFamily: 'font', fontWeight: 'font-weight', shadow: 'shadow', borderRadius: 'radius' }

/** Tailwind v4 @theme block. Only types with a Tailwind namespace are emitted. */
export function tailwindTheme(rs: Resolved[]): string {
  const lines = okRows(rs)
    .filter((r) => r.type && TW_NS[r.type])
    .map((r) => {
      const ns = TW_NS[r.type as string]
      const name = toName(r.path)
      // color.brand.500 -> --color-brand-500, not --color-color-brand-500
      return `  --${ns}-${name.startsWith(`${ns}-`) ? name.slice(ns.length + 1) : name}: ${r.value};`
    })
  return `@theme {\n${lines.join('\n')}\n}`
}

export function scssVars(rs: Resolved[]): string {
  return okRows(rs).map((r) => `$${toName(r.path)}: ${r.value};`).join('\n')
}

/** Android colours: #AARRGGBB for alpha, sRGB hex from oklch(). Non-colour tokens are skipped. */
export function androidXml(rs: Resolved[]): string {
  const lines: string[] = []
  for (const r of okRows(rs)) {
    if (r.type !== 'color') continue
    const hex = androidHex(r.value)
    if (hex) lines.push(`    <color name="${toName(r.path).replace(/-/g, '_')}">${hex}</color>`)
  }
  return `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${lines.join('\n')}\n</resources>`
}

function androidHex(v: string): string | null {
  const m = /^#([0-9a-f]{8})$/i.exec(v.trim())
  if (m) return `#${m[1].slice(6, 8)}${m[1].slice(0, 6)}`.toUpperCase()
  const rgb = parseHex(v)
  if (rgb) return '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()
  const ok = parseColor(v)
  return ok ? oklchToHex(ok).toUpperCase() : null
}

export function dtcgJson(tree: Tree): string {
  return JSON.stringify(tree, null, 2)
}

export const SAMPLE_TOKENS: Tree = {
  color: {
    $type: 'color',
    brand: {
      500: { $value: '#3b82f6', $extensions: { modes: { dark: '#60a5fa' } } },
      600: { $value: '#2563eb' },
    },
    surface: { $value: '{color.neutral.0}', $extensions: { modes: { dark: '{color.neutral.900}' } } },
    text: { $value: '{color.neutral.900}', $extensions: { modes: { dark: '{color.neutral.0}' } } },
    neutral: {
      0: { $value: '#ffffff' },
      900: { $value: '#0f172a' },
    },
    accent: { $value: '{color.brand.500}' },
  },
  space: {
    $type: 'dimension',
    base: { $value: { value: 4, unit: 'px' } },
    md: { $value: { value: 16, unit: 'px' } },
  },
  font: {
    family: { $type: 'fontFamily', sans: { $value: 'Inter, system-ui, sans-serif' } },
  },
}
