/** Lo-fi wireframe model: blocks -> layout heights -> grayscale SVG / HTML. Pure, DOM-free. */

export type BlockType = 'navbar' | 'hero' | 'text' | 'cards' | 'split' | 'form' | 'pricing' | 'footer' | 'list' | 'gallery' | 'cta' | 'sidebar'

export interface Block { id: string; type: BlockType; title: string; count: number; buttons: number }

export interface BlockDef {
  type: BlockType
  label: string
  title: string // default title; '' = block has no title prop
  countLabel?: string
  count: [number, number, number] // min, max, default
  buttonsMax: number
  buttons: number
}

export const BLOCK_DEFS: BlockDef[] = [
  { type: 'navbar', label: 'Navbar', title: 'Brand', countLabel: 'Links', count: [0, 7, 4], buttonsMax: 2, buttons: 1 },
  { type: 'hero', label: 'Hero', title: 'A clear headline goes here', count: [0, 0, 0], buttonsMax: 3, buttons: 2 },
  { type: 'text', label: 'Text section', title: 'Section heading', countLabel: 'Lines', count: [1, 14, 6], buttonsMax: 0, buttons: 0 },
  { type: 'cards', label: 'Card grid', title: 'Features', countLabel: 'Cards', count: [2, 4, 3], buttonsMax: 0, buttons: 0 },
  { type: 'split', label: 'Image + text', title: 'Tell the story', countLabel: 'Lines', count: [1, 8, 4], buttonsMax: 2, buttons: 1 },
  { type: 'form', label: 'Form', title: 'Get in touch', countLabel: 'Fields', count: [1, 8, 3], buttonsMax: 2, buttons: 1 },
  { type: 'pricing', label: 'Pricing', title: 'Pricing', countLabel: 'Plans', count: [2, 4, 3], buttonsMax: 0, buttons: 0 },
  { type: 'footer', label: 'Footer', title: 'Brand', countLabel: 'Columns', count: [1, 5, 4], buttonsMax: 0, buttons: 0 },
  { type: 'list', label: 'List', title: 'Highlights', countLabel: 'Items', count: [1, 12, 5], buttonsMax: 0, buttons: 0 },
  { type: 'gallery', label: 'Gallery', title: 'Gallery', countLabel: 'Images', count: [2, 12, 6], buttonsMax: 0, buttons: 0 },
  { type: 'cta', label: 'CTA band', title: 'Ready to start?', count: [0, 0, 0], buttonsMax: 2, buttons: 1 },
  { type: 'sidebar', label: 'Sidebar layout', title: 'Content', countLabel: 'Menu items', count: [1, 10, 5], buttonsMax: 0, buttons: 0 },
]
export const defOf = (t: BlockType) => BLOCK_DEFS.find((d) => d.type === t)!

export const VIEWPORTS = { desktop: 1280, tablet: 768, mobile: 390 } as const
export type Viewport = keyof typeof VIEWPORTS

let seq = 0
export const newId = () => `b${Date.now().toString(36)}${(seq++).toString(36)}`

export function makeBlock(type: BlockType, id = newId()): Block {
  const d = defOf(type)
  return { id, type, title: d.title, count: d.count[2], buttons: d.buttons }
}

export const DEFAULT_BLOCKS = (): Block[] => (['navbar', 'hero', 'cards', 'split', 'cta', 'footer'] as BlockType[]).map((t, i) => makeBlock(t, `d${i}`))

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(n) ? n : lo)))
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Keep a block inside its definition's limits. */
export function normalize(b: Block): Block {
  const d = defOf(b.type)
  return { ...b, title: String(b.title ?? '').slice(0, 80), count: clamp(b.count, d.count[0], d.count[1]), buttons: clamp(b.buttons, 0, d.buttonsMax) }
}

export const serialize = (blocks: Block[], viewport: Viewport): string => JSON.stringify({ v: 1, viewport, blocks: blocks.map(({ type, title, count, buttons }) => ({ type, title, count, buttons })) })

export function deserialize(src: unknown): { blocks: Block[]; viewport: Viewport } | null {
  try {
    const o = typeof src === 'string' ? JSON.parse(src) : src as { viewport?: string; blocks?: unknown }
    if (!o || !Array.isArray((o as { blocks?: unknown }).blocks)) return null
    const blocks: Block[] = []
    for (const raw of (o as { blocks: Record<string, unknown>[] }).blocks) {
      if (!raw || !BLOCK_DEFS.some((d) => d.type === raw.type)) continue
      blocks.push(normalize({ id: newId(), type: raw.type as BlockType, title: String(raw.title ?? ''), count: Number(raw.count), buttons: Number(raw.buttons) }))
    }
    const vp = (o as { viewport?: string }).viewport
    return { blocks, viewport: vp && vp in VIEWPORTS ? (vp as Viewport) : 'desktop' }
  } catch { return null }
}

// ---- drawing primitives (grayscale) ----
const INK = '#2b2b2b', MID = '#8a8a8a', LINE = '#bdbdbd', FILL = '#e6e6e6', PAPER = '#ffffff', BAND = '#d4d4d4'
const FONT = 'font-family="Helvetica, Arial, sans-serif"'

const rect = (x: number, y: number, w: number, h: number, fill = PAPER, stroke = LINE, r = 4) =>
  `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`
const text = (x: number, y: number, s: string, size = 16, weight = 400, fill = INK, anchor = 'start') =>
  `<text x="${x}" y="${y}" ${FONT} font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`
const bar = (x: number, y: number, w: number, h = 8) => `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${h}" rx="${h / 2}" fill="${LINE}"/>`
const lines = (x: number, y: number, w: number, n: number, gap = 18) => Array.from({ length: n }, (_, i) => bar(x, y + i * gap, i === n - 1 && n > 1 ? w * 0.6 : w)).join('')
const imgBox = (x: number, y: number, w: number, h: number) =>
  rect(x, y, w, h, FILL, LINE) + `<path d="M${x} ${y}L${x + w} ${y + h}M${x + w} ${y}L${x} ${y + h}" stroke="${LINE}" stroke-width="1.5"/>`
const button = (x: number, y: number, label: string, primary = true, w = 120) =>
  rect(x, y, w, 40, primary ? INK : PAPER, primary ? INK : MID, 6) + text(x + w / 2, y + 25, label, 14, 600, primary ? PAPER : INK, 'middle')

interface Ctx { W: number; pad: number; cw: number; narrow: boolean; mid: boolean }
const ctxFor = (W: number): Ctx => {
  const pad = W < 500 ? 16 : W < 900 ? 32 : 64
  return { W, pad, cw: W - pad * 2, narrow: W < 500, mid: W < 900 }
}
const btnLabels = ['Get started', 'Learn more', 'Contact']

interface Drawn { h: number; svg: string }

function draw(b: Block, c: Ctx): Drawn {
  const { W, pad, cw, narrow, mid } = c
  const n = b.count
  switch (b.type) {
    case 'navbar': {
      let s = rect(0, 0, W, 64, PAPER, LINE, 0) + rect(pad, 20, 24, 24, FILL, MID, 4) + text(pad + 34, 38, b.title || 'Brand', 17, 700)
      if (narrow) s += [0, 1, 2].map((i) => `<rect x="${W - pad - 24}" y="${24 + i * 8}" width="24" height="3" rx="1.5" fill="${INK}"/>`).join('')
      else {
        let x = W - pad
        for (let i = 0; i < b.buttons; i++) { x -= 108; s += button(x, 12, btnLabels[i % 3], i === b.buttons - 1, 100); x -= 8 }
        const links = mid ? Math.min(n, 3) : n
        for (let i = 0; i < links; i++) { x -= 70; s += text(x, 37, `Link ${i + 1}`, 14, 400, MID) }
      }
      return { h: 64, svg: s }
    }
    case 'hero': {
      const h = narrow ? 540 : mid ? 440 : 440
      const split = !narrow && !mid
      const tw = split ? cw * 0.5 : cw
      let s = rect(0, 0, W, h, '#f2f2f2', LINE, 0)
      const ty = 90
      s += text(pad, ty, b.title || 'Headline', narrow ? 28 : 40, 700) + lines(pad, ty + 28, tw * 0.9, 3)
      for (let i = 0; i < b.buttons; i++) s += button(pad + i * 136, ty + 110, btnLabels[i % 3], i === 0)
      s += split ? imgBox(pad + cw * 0.55, 60, cw * 0.45, h - 120) : imgBox(pad, ty + 170, cw, h - ty - 190)
      return { h, svg: s }
    }
    case 'text': {
      const h = 72 + n * 18 + 40
      return { h, svg: text(pad, 52, b.title || 'Heading', 24, 700) + lines(pad, 76, cw * 0.85, n) }
    }
    case 'cards': {
      const cols = narrow ? 1 : mid ? Math.min(2, n) : n
      const gap = 20, cardW = (cw - gap * (cols - 1)) / cols, cardH = 230
      const rows = Math.ceil(n / cols)
      let s = text(pad, 52, b.title || 'Cards', 24, 700)
      for (let i = 0; i < n; i++) {
        const x = pad + (i % cols) * (cardW + gap), y = 76 + Math.floor(i / cols) * (cardH + gap)
        s += rect(x, y, cardW, cardH, PAPER, LINE, 8) + imgBox(x + 12, y + 12, cardW - 24, 110) + bar(x + 12, y + 140, cardW * 0.5, 10) + lines(x + 12, y + 164, cardW - 24, 2, 16)
      }
      return { h: 76 + rows * (cardH + gap) + 24, svg: s }
    }
    case 'split': {
      const stack = narrow || mid
      const imgW = stack ? cw : cw * 0.45, imgH = stack ? 220 : 280
      const tx = stack ? pad : pad + cw * 0.5, tw = stack ? cw : cw * 0.5
      const textH = 62 + n * 18 + (b.buttons ? 64 : 0)
      const top = 40
      let s = imgBox(pad, top, imgW, imgH)
      const ty = stack ? top + imgH + 40 : top + Math.max(0, (imgH - textH) / 2) + 24
      s += text(tx, ty, b.title || 'Title', 24, 700) + lines(tx, ty + 24, tw * 0.9, n)
      for (let i = 0; i < b.buttons; i++) s += button(tx + i * 136, ty + 24 + n * 18 + 12, btnLabels[i % 3], i === 0)
      const h = stack ? top + imgH + 40 + textH + 20 : top + imgH + 40
      return { h, svg: s }
    }
    case 'form': {
      const fw = Math.min(cw, 560), x = narrow ? pad : (W - fw) / 2
      let s = text(x, 52, b.title || 'Form', 24, 700)
      for (let i = 0; i < n; i++) s += bar(x, 78 + i * 72, 90, 8) + rect(x, 92 + i * 72, fw, 40, PAPER, MID, 6)
      const by = 92 + n * 72
      for (let i = 0; i < b.buttons; i++) s += button(x + i * 136, by, btnLabels[i % 3] === 'Get started' ? 'Submit' : btnLabels[i % 3], i === 0)
      return { h: by + (b.buttons ? 40 : 0) + 40, svg: s }
    }
    case 'pricing': {
      const cols = narrow ? 1 : mid ? Math.min(2, n) : n
      const gap = 20, cw2 = (cw - gap * (cols - 1)) / cols, ch = 300
      let s = text(W / 2, 52, b.title || 'Pricing', 24, 700, INK, 'middle')
      for (let i = 0; i < n; i++) {
        const x = pad + (i % cols) * (cw2 + gap), y = 76 + Math.floor(i / cols) * (ch + gap), hi = i === Math.floor(n / 2)
        s += rect(x, y, cw2, ch, hi ? FILL : PAPER, hi ? INK : LINE, 8) + text(x + 20, y + 36, `Plan ${i + 1}`, 16, 700) + text(x + 20, y + 80, '$00', 32, 700) + lines(x + 20, y + 112, cw2 - 40, 4, 22) + button(x + 20, y + ch - 60, 'Choose', hi, cw2 - 40)
      }
      return { h: 76 + Math.ceil(n / cols) * (ch + gap) + 24, svg: s }
    }
    case 'footer': {
      const cols = narrow ? Math.min(2, n) : n
      const rows = Math.ceil(n / cols)
      const colW = cw / cols
      let s = rect(0, 0, W, 60 + rows * 130 + 50, BAND, LINE, 0)
      for (let i = 0; i < n; i++) {
        const x = pad + (i % cols) * colW, y = 44 + Math.floor(i / cols) * 130
        s += (i === 0 ? text(x, y + 12, b.title || 'Brand', 17, 700) + lines(x, y + 30, colW * 0.7, 2) : bar(x, y, 70, 10) + lines(x, y + 24, colW * 0.6, 4, 20))
      }
      const h = 60 + rows * 130 + 50
      return { h, svg: s + text(pad, h - 20, '(c) Brand', 12, 400, MID) }
    }
    case 'list': {
      const rowH = 56
      let s = text(pad, 52, b.title || 'List', 24, 700)
      for (let i = 0; i < n; i++) {
        const y = 76 + i * rowH
        s += `<circle cx="${pad + 14}" cy="${y + 20}" r="12" fill="${FILL}" stroke="${LINE}" stroke-width="1.5"/>` + bar(pad + 40, y + 10, cw * 0.4, 10) + bar(pad + 40, y + 28, cw * 0.65, 7) + `<path d="M${pad} ${y + rowH - 4}H${pad + cw}" stroke="${FILL}" stroke-width="1.5"/>`
      }
      return { h: 76 + n * rowH + 24, svg: s }
    }
    case 'gallery': {
      const cols = narrow ? 2 : mid ? 3 : Math.min(4, Math.max(3, Math.ceil(n / 2)))
      const gap = 12, sz = (cw - gap * (cols - 1)) / cols
      let s = text(pad, 52, b.title || 'Gallery', 24, 700)
      for (let i = 0; i < n; i++) s += imgBox(pad + (i % cols) * (sz + gap), 76 + Math.floor(i / cols) * (sz + gap), sz, sz)
      return { h: 76 + Math.ceil(n / cols) * (sz + gap) + 24, svg: s }
    }
    case 'cta': {
      const h = narrow ? 200 : 180
      let s = rect(0, 0, W, h, BAND, LINE, 0) + text(W / 2, 72, b.title || 'Call to action', narrow ? 22 : 28, 700, INK, 'middle') + bar(W / 2 - 120, 92, 240, 8)
      const bw = b.buttons * 128 - 8
      for (let i = 0; i < b.buttons; i++) s += button(W / 2 - bw / 2 + i * 128, 120, btnLabels[i % 3], i === 0, 120)
      return { h, svg: s }
    }
    case 'sidebar': {
      const sw = narrow ? 0 : 220
      const h = Math.max(320, 80 + n * 36 + 40)
      let s = ''
      if (!narrow) {
        s += rect(pad, 24, sw, h - 48, '#f2f2f2', LINE, 6) + text(pad + 16, 56, b.title || 'Menu', 15, 700)
        for (let i = 0; i < n; i++) s += bar(pad + 16, 80 + i * 36, sw - 60, 10)
      }
      const x = pad + (narrow ? 0 : sw + 24), w = cw - (narrow ? 0 : sw + 24)
      s += text(x, 56, 'Page title', 24, 700) + lines(x, 80, w * 0.9, 5) + imgBox(x, 190, w, Math.max(80, h - 190 - 30))
      return { h, svg: s }
    }
  }
}

export interface Layout { width: number; height: number; items: { block: Block; y: number; h: number; svg: string }[] }

export function layout(blocks: Block[], viewport: Viewport): Layout {
  const c = ctxFor(VIEWPORTS[viewport])
  let y = 0
  const items = blocks.map((b) => {
    const d = draw(normalize(b), c)
    const it = { block: b, y, h: d.h, svg: d.svg }
    y += d.h
    return it
  })
  return { width: c.W, height: Math.max(y, 120), items }
}

export function toSvg(blocks: Block[], viewport: Viewport): string {
  const L = layout(blocks, viewport)
  const body = L.items.map((i) => `<g data-block="${esc(i.block.id)}" data-type="${i.block.type}" transform="translate(0 ${i.y})">${i.svg}</g>`).join('\n')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${L.width}" height="${L.height}" viewBox="0 0 ${L.width} ${L.height}">\n<rect width="${L.width}" height="${L.height}" fill="${PAPER}"/>\n${body}\n</svg>`
}

export function toHtml(blocks: Block[]): string {
  const t = (b: Block) => esc(b.title)
  const btns = (b: Block) => Array.from({ length: b.buttons }, (_, i) => `<button>${btnLabels[i % 3]}</button>`).join(' ')
  const li = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i + 1)).join('')
  const out = blocks.map((raw) => {
    const b = normalize(raw), n = b.count
    switch (b.type) {
      case 'navbar': return `<header>\n  <strong>${t(b)}</strong>\n  <nav>${li(n, (i) => `<a href="#">Link ${i}</a> `)}</nav>\n  ${btns(b)}\n</header>`
      case 'hero': return `<section class="hero">\n  <h1>${t(b)}</h1>\n  <p>Supporting text.</p>\n  ${btns(b)}\n  <img alt="" src="placeholder.jpg">\n</section>`
      case 'text': return `<section>\n  <h2>${t(b)}</h2>\n  <p>${li(n, () => 'Lorem ipsum. ')}</p>\n</section>`
      case 'cards': return `<section>\n  <h2>${t(b)}</h2>\n  <div class="grid cols-${n}">${li(n, (i) => `\n    <article><img alt="" src="placeholder.jpg"><h3>Card ${i}</h3><p>Text.</p></article>`)}\n  </div>\n</section>`
      case 'split': return `<section class="split">\n  <img alt="" src="placeholder.jpg">\n  <div><h2>${t(b)}</h2><p>${li(n, () => 'Lorem ipsum. ')}</p>${btns(b)}</div>\n</section>`
      case 'form': return `<form>\n  <h2>${t(b)}</h2>${li(n, (i) => `\n  <label>Field ${i} <input></label>`)}\n  ${btns(b) || '<button>Submit</button>'}\n</form>`
      case 'pricing': return `<section>\n  <h2>${t(b)}</h2>${li(n, (i) => `\n  <article><h3>Plan ${i}</h3><p>$00</p><button>Choose</button></article>`)}\n</section>`
      case 'footer': return `<footer>\n  <strong>${t(b)}</strong>${li(n, (i) => `\n  <nav><a href="#">Column ${i}</a></nav>`)}\n</footer>`
      case 'list': return `<section>\n  <h2>${t(b)}</h2>\n  <ul>${li(n, (i) => `<li>Item ${i}</li>`)}</ul>\n</section>`
      case 'gallery': return `<section>\n  <h2>${t(b)}</h2>\n  <div class="gallery">${li(n, () => '<img alt="" src="placeholder.jpg">')}</div>\n</section>`
      case 'cta': return `<section class="cta">\n  <h2>${t(b)}</h2>\n  ${btns(b)}\n</section>`
      case 'sidebar': return `<div class="layout">\n  <aside><strong>${t(b)}</strong><ul>${li(n, (i) => `<li><a href="#">Item ${i}</a></li>`)}</ul></aside>\n  <main><h1>Page title</h1><p>Content.</p></main>\n</div>`
    }
  })
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Wireframe</title>\n</head>\n<body>\n${out.join('\n')}\n</body>\n</html>\n`
}
