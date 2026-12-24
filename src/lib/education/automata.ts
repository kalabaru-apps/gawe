// Cellular automata: life-like 2D rules (B/S), Brian's Brain, Wolfram 1D rules, RLE. Pure logic.

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface LifeRule { birth: number; survive: number; brain: boolean } // bitmasks over neighbour counts 0..8

export function parseRule(src: string): LifeRule | { error: string } {
  const s = src.trim().toUpperCase().replace(/\s+/g, '')
  if (s === 'BRAIN' || s === "BRIAN'SBRAIN" || s === '/2/3' || s === '2/3') return { birth: 1 << 2, survive: 0, brain: true }
  const m = /^B([0-8]*)\/S([0-8]*)$/.exec(s)
  const legacy = /^([0-8]*)\/([0-8]*)$/.exec(s) // old "S/B" notation such as 23/3
  if (!m && !legacy) return { error: 'Use the form B3/S23: B = neighbour counts that give birth, S = counts that survive (digits 0-8).' }
  const digits = (t: string) => t.split('').reduce((a, d) => a | (1 << Number(d)), 0)
  return m ? { birth: digits(m[1]), survive: digits(m[2]), brain: false } : { birth: digits((legacy as RegExpExecArray)[2]), survive: digits((legacy as RegExpExecArray)[1]), brain: false }
}

export function ruleString(r: LifeRule): string {
  if (r.brain) return "Brian's Brain"
  const d = (m: number) => [...Array(9).keys()].filter((i) => (m >> i) & 1).join('')
  return `B${d(r.birth)}/S${d(r.survive)}`
}

export const RULES: { label: string; rule: string }[] = [
  { label: 'Conway Life', rule: 'B3/S23' },
  { label: 'HighLife', rule: 'B36/S23' },
  { label: 'Seeds', rule: 'B2/S' },
  { label: 'Day & Night', rule: 'B3678/S34678' },
  { label: "Brian's Brain", rule: 'Brain' },
]

/** State per cell: 0 dead, 1 alive, 2 dying (Brian's Brain only). */
export function stepLife(g: Uint8Array, w: number, h: number, r: LifeRule, wrap: boolean, out?: Uint8Array): Uint8Array {
  const next = out && out.length === g.length ? out : new Uint8Array(g.length)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let n = 0
      for (let dy = -1; dy <= 1; dy++) {
        let yy = y + dy
        if (yy < 0 || yy >= h) { if (!wrap) continue; yy = (yy + h) % h }
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue
          let xx = x + dx
          if (xx < 0 || xx >= w) { if (!wrap) continue; xx = (xx + w) % w }
          if (g[yy * w + xx] === 1) n++
        }
      }
      const i = y * w + x
      const s = g[i]
      if (r.brain) next[i] = s === 1 ? 2 : s === 2 ? 0 : (r.birth >> n) & 1 ? 1 : 0
      else next[i] = s === 1 ? (((r.survive >> n) & 1) ? 1 : 0) : ((r.birth >> n) & 1) ? 1 : 0
    }
  }
  return next
}

export const population = (g: Uint8Array) => { let c = 0; for (let i = 0; i < g.length; i++) if (g[i] === 1) c++; return c }

export function randomFill(w: number, h: number, density: number, seed: number): Uint8Array {
  const rnd = mulberry32(seed)
  const g = new Uint8Array(w * h)
  for (let i = 0; i < g.length; i++) g[i] = rnd() < density ? 1 : 0
  return g
}

// ---- RLE
export interface Rle { w: number; h: number; cells: [number, number][]; rule?: string }

export function parseRle(text: string): Rle | { error: string } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'))
  let rule: string | undefined
  let body = ''
  for (const l of lines) {
    const t = l.trim()
    if (/^x\s*=/i.test(t)) { const m = /rule\s*=\s*([^\s,]+)/i.exec(t); if (m) rule = m[1]; continue }
    body += t
  }
  if (!body) return { error: 'No pattern found. Paste Golly-style RLE such as  bob$2bo$3o!' }
  const cells: [number, number][] = []
  let x = 0
  let y = 0
  let maxX = 0
  let run = ''
  for (const ch of body) {
    if (ch === '!') break
    if (/\d/.test(ch)) { run += ch; continue }
    const n = run ? Number(run) : 1
    run = ''
    if (n > 100000) return { error: 'Run length too large.' }
    if (ch === 'b' || ch === '.') x += n
    else if (ch === 'o' || ch === 'O' || /[A-Z]/.test(ch)) { for (let k = 0; k < n; k++) cells.push([x + k, y]); x += n; maxX = Math.max(maxX, x) }
    else if (ch === '$') { y += n; x = 0 }
    else if (/\s/.test(ch)) continue
    else return { error: `Unexpected "${ch}" in RLE. Only b, o, $, digits and ! are understood.` }
  }
  if (cells.length > 200000) return { error: 'Pattern too large.' }
  const maxY = cells.reduce((m, c) => Math.max(m, c[1]), 0)
  return { w: maxX, h: cells.length ? maxY + 1 : 0, cells, rule }
}

export function toRle(g: Uint8Array, w: number, h: number, rule = 'B3/S23'): string {
  let x0 = w, x1 = -1, y0 = h, y1 = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y * w + x] === 1) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  if (x1 < 0) return `x = 0, y = 0, rule = ${rule}\n!`
  let out = ''
  let gap = 0
  for (let y = y0; y <= y1; y++) {
    let x = x0
    let line = ''
    while (x <= x1) {
      const v = g[y * w + x] === 1
      let n = 0
      while (x <= x1 && (g[y * w + x] === 1) === v) { x++; n++ }
      if (v || x <= x1) line += (n > 1 ? n : '') + (v ? 'o' : 'b') // trailing dead run is dropped
    }
    if (line === '') { gap++; continue }
    if (out !== '') out += (gap + 1 > 1 ? gap + 1 : '') + '$'
    gap = 0
    out += line
  }
  return `x = ${x1 - x0 + 1}, y = ${y1 - y0 + 1}, rule = ${rule}\n${out}!`
}

/** Place cells (relative coordinates) centred on a w*h grid. */
export function placeCentered(g: Uint8Array, w: number, h: number, rle: Rle, offX = 0, offY = 0) {
  const ox = Math.floor((w - rle.w) / 2) + offX
  const oy = Math.floor((h - rle.h) / 2) + offY
  for (const [x, y] of rle.cells) {
    const xx = ox + x
    const yy = oy + y
    if (xx >= 0 && xx < w && yy >= 0 && yy < h) g[yy * w + xx] = 1
  }
}

export const PATTERNS: { id: string; label: string; rle: string }[] = [
  { id: 'glider', label: 'Glider', rle: 'bob$2bo$3o!' },
  { id: 'lwss', label: 'Spaceship', rle: 'bo2bo$o4b$o3bo$4o!' },
  { id: 'pulsar', label: 'Pulsar', rle: '2b3o3b3o2$o4bobo4bo$o4bobo4bo$o4bobo4bo$2b3o3b3o2$2b3o3b3o$o4bobo4bo$o4bobo4bo$o4bobo4bo2$2b3o3b3o!' },
  { id: 'gun', label: 'Glider gun', rle: '24bo$22bobo$12b2o6b2o12b2o$11bo3bo4b2o12b2o$2o8bo5bo3b2o$2o8bo3bob2o4bobo$10bo5bo7bo$11bo3bo$12b2o!' },
  { id: 'rpent', label: 'R-pentomino', rle: 'b2o$2ob$bo!' },
  { id: 'acorn', label: 'Acorn', rle: 'bo5b$3bo3b$2o2b3o!' },
]

// ---- Wolfram elementary automata
export function wolframNext(row: Uint8Array, rule: number, wrap = true): Uint8Array {
  const w = row.length
  const out = new Uint8Array(w)
  for (let i = 0; i < w; i++) {
    const l = i > 0 ? row[i - 1] : wrap ? row[w - 1] : 0
    const r = i < w - 1 ? row[i + 1] : wrap ? row[0] : 0
    out[i] = (rule >> ((l << 2) | (row[i] << 1) | r)) & 1
  }
  return out
}

/** `steps` rows including the first. Row 0 is a single centre cell or seeded random. */
export function wolfram(rule: number, width: number, steps: number, init: 'single' | 'random', seed = 1, wrap = true): Uint8Array[] {
  let row: Uint8Array = new Uint8Array(width)
  if (init === 'single') row[Math.floor(width / 2)] = 1
  else { const r = mulberry32(seed); for (let i = 0; i < width; i++) row[i] = r() < 0.5 ? 1 : 0 }
  const rows: Uint8Array[] = [row]
  for (let s = 1; s < steps; s++) { row = wolframNext(row, rule, wrap); rows.push(row) }
  return rows
}

/** [pattern, result] pairs for the rule table, in the usual 111..000 order. */
export function ruleTable(rule: number): { pattern: string; out: number }[] {
  return [7, 6, 5, 4, 3, 2, 1, 0].map((k) => ({ pattern: k.toString(2).padStart(3, '0'), out: (rule >> k) & 1 }))
}
