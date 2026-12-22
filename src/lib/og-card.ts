// OG / social card renderer. Canvas and SVG output share the same layout rules.
// Layout scales from the 1200×630 base by min(w,h)/630 so every preset keeps the same proportions.

export type Template = 'editorial' | 'gradient-mesh' | 'dot-grid' | 'split-accent' | 'minimal-card' | 'terminal-dark'

export const TEMPLATES: { id: Template; name: string; description: string }[] = [
  { id: 'editorial', name: 'Editorial Headline', description: 'Clean publication layout & pill' },
  { id: 'gradient-mesh', name: 'Gradient Glow', description: 'Atmospheric radial orbs & frame' },
  { id: 'dot-grid', name: 'Dot Grid Tech', description: 'Developer grid & accent rule' },
  { id: 'split-accent', name: 'Split Showcase', description: 'Two-column hero & emblem panel' },
  { id: 'minimal-card', name: 'Floating Card', description: 'Elevated inset card frame' },
  { id: 'terminal-dark', name: 'Terminal Release', description: 'Monospace changelog header' },
]

export const PALETTES = [
  { name: 'Indigo Sky', accent: '#6366f1', secondary: '#0ea5e9' },
  { name: 'Emerald Teal', accent: '#10b981', secondary: '#06b6d4' },
  { name: 'Rose Amber', accent: '#f43f5e', secondary: '#f59e0b' },
  { name: 'Violet Pink', accent: '#8b5cf6', secondary: '#ec4899' },
]

export const SIZES = {
  og: { w: 1200, h: 630, label: 'OG 1200×630' },
  video: { w: 1280, h: 720, label: 'Video 1280×720' },
  square: { w: 1080, h: 1080, label: 'Square 1080' },
} as const
export type SizeKey = keyof typeof SIZES

export interface CardConfig {
  template: Template
  theme: 'dark' | 'light'
  size: SizeKey
  title: string
  subtitle: string
  domain: string
  badge: string
  author: string
  accentColor: string
  secondaryColor: string
  showPattern: boolean
}

export const DEFAULT_CONFIG: CardConfig = {
  template: 'gradient-mesh',
  theme: 'dark',
  size: 'og',
  title: 'Zero-Backend Privacy Tools Built Right Into Your Browser',
  subtitle: 'Generate wallpapers, grade photos with .cube 3D LUTs, rectify documents, and bundle SVG sprites 100% locally.',
  domain: 'gawe.kalabaru.id',
  badge: 'LOCAL-FIRST v2.0',
  author: '@gawe',
  accentColor: '#6366f1',
  secondaryColor: '#0ea5e9',
  showPattern: true,
}

const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif'
const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace'
const SERIF = 'Georgia, Cambria, "Times New Roman", serif'

/** Greedy word wrap. Last allowed line gets an ellipsis when text is cut. Long words break by character. */
export function wrapText(measure: (s: string) => number, text: string, maxW: number, maxLines = 4): string[] {
  const clean = text.trim().replace(/\s+/g, ' ')
  if (!clean) return []
  const lines: string[] = []
  const truncate = () => {
    const last = lines[maxLines - 1]
    lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -1)}…` : last
    return lines
  }
  let cur = ''
  for (const word of clean.split(' ')) {
    const cand = cur ? `${cur} ${word}` : word
    if (measure(cand) <= maxW) {
      cur = cand
      continue
    }
    if (cur) {
      lines.push(cur)
      if (lines.length >= maxLines) return truncate()
      cur = word
    } else {
      let part = ''
      for (const ch of word) {
        if (measure(part + ch) <= maxW) {
          part += ch
        } else {
          lines.push(part)
          if (lines.length >= maxLines) return lines
          part = ch
        }
      }
      cur = part
    }
  }
  if (cur) {
    lines.push(cur)
    if (lines.length > maxLines) return truncate()
  }
  return lines
}

export interface Layout {
  w: number
  h: number
  k: number
  padX: number
  padY: number
  titleSize: number
  subtitleSize: number
  contentMaxW: number
  logo: { x: number; y: number; size: number }
}

export function layoutFor(cfg: CardConfig): Layout {
  const { w, h } = SIZES[cfg.size]
  const k = Math.min(w, h) / 630
  const len = cfg.title.trim().length
  const base = len > 78 ? 50 : len > 52 ? 58 : len > 32 ? 66 : 74
  const minimal = cfg.template === 'minimal-card'
  const split = cfg.template === 'split-accent'
  const padX = (minimal ? 110 : 84) * k
  const padY = (minimal ? 96 : 72) * k
  return {
    w, h, k, padX, padY,
    titleSize: base * k,
    subtitleSize: (cfg.subtitle.trim().length > 110 ? 24 : 28) * k,
    // Non-split templates reserve room for the corner logo so the headline never runs under it.
    contentMaxW: split ? w * 0.567 : w - padX * 2 - (88 + 40) * k,
    logo: split
      ? { x: w * 0.771, y: h * 0.357, size: w * 0.125 }
      : { x: w - padX - 88 * k, y: padY, size: 88 * k },
  }
}

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16)
  if (Number.isNaN(n)) return `rgba(99, 102, 241, ${a})`
  return `rgba(${n >> 16 & 255}, ${n >> 8 & 255}, ${n & 255}, ${a})`
}

function roundPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
  ctx.lineTo(x + w, y + h - rr)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  ctx.lineTo(x + rr, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
  ctx.lineTo(x, y + rr)
  ctx.quadraticCurveTo(x, y, x + rr, y)
  ctx.closePath()
}

/** Default emblem: a rounded square with a chevron-like mark. Used when no logo is uploaded. */
function drawEmblem(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, a: string, b: string) {
  ctx.save()
  const g = ctx.createLinearGradient(x, y, x + s, y + s)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  roundPath(ctx, x, y, s, s, s * 0.24)
  ctx.fillStyle = g
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  const d = s * 0.26, u = s - d * 2
  ctx.beginPath()
  ctx.moveTo(x + d, y + d)
  ctx.lineTo(x + d + u, y + d)
  ctx.lineTo(x + d + u * 0.65, y + d + u * 0.45)
  ctx.lineTo(x + d + u * 0.35, y + d + u * 0.45)
  ctx.lineTo(x + d + u * 0.35, y + d + u)
  ctx.lineTo(x + d, y + d + u)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

export function drawCard(ctx: CanvasRenderingContext2D, cfg: CardConfig, logo: CanvasImageSource | null) {
  const L = layoutFor(cfg)
  const { w: W, h: H, k } = L
  const dark = cfg.theme === 'dark' || cfg.template === 'terminal-dark'
  const bgColor = dark ? '#0b1020' : '#f8fafc'
  const ink = dark ? '#f8fafc' : '#0f172a'
  const muted = dark ? '#94a3b8' : '#475569'
  const line = dark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.12)'
  const sans = SANS
  const { accentColor: acc, secondaryColor: sec, template: t } = cfg

  ctx.save()
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = bgColor
  ctx.fillRect(0, 0, W, H)

  if (t === 'gradient-mesh' || t === 'editorial') {
    const g1 = ctx.createRadialGradient(W * 0.183, H * 0.19, 20 * k, W * 0.183, H * 0.19, W * 0.467)
    g1.addColorStop(0, rgba(acc, dark ? 0.42 : 0.22))
    g1.addColorStop(1, rgba(acc, 0))
    ctx.fillStyle = g1
    ctx.fillRect(0, 0, W, H)
    const g2 = ctx.createRadialGradient(W * 0.85, H * 0.857, 20 * k, W * 0.85, H * 0.857, W * 0.433)
    g2.addColorStop(0, rgba(sec, dark ? 0.38 : 0.2))
    g2.addColorStop(1, rgba(sec, 0))
    ctx.fillStyle = g2
    ctx.fillRect(0, 0, W, H)
  }

  if (cfg.showPattern && (t === 'dot-grid' || t === 'terminal-dark')) {
    ctx.fillStyle = dark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(15, 23, 42, 0.12)'
    const step = 32 * k
    for (let y = 24 * k; y < H; y += step) {
      for (let x = 24 * k; x < W; x += step) {
        ctx.beginPath()
        ctx.arc(x, y, 1.5 * k, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else if (cfg.showPattern && t === 'editorial') {
    ctx.strokeStyle = line
    ctx.lineWidth = k
    ctx.strokeRect(40 * k, 40 * k, W - 80 * k, H - 80 * k)
  }

  if (t === 'minimal-card') {
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, rgba(acc, dark ? 0.28 : 0.18))
    g.addColorStop(1, rgba(sec, dark ? 0.28 : 0.18))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    roundPath(ctx, 56 * k, 48 * k, W - 112 * k, H - 96 * k, 32 * k)
    ctx.fillStyle = dark ? '#11182c' : '#ffffff'
    ctx.fill()
    ctx.strokeStyle = line
    ctx.lineWidth = 2 * k
    ctx.stroke()
  }

  if (t === 'split-accent') {
    const g = ctx.createLinearGradient(W * 0.683, 0, W, H)
    g.addColorStop(0, acc)
    g.addColorStop(1, sec)
    ctx.fillStyle = g
    ctx.fillRect(W * 0.683, 0, W * 0.317, H)
  }

  if (t === 'dot-grid') {
    ctx.fillStyle = acc
    ctx.fillRect(0, 0, 14 * k, H)
  }

  const { x: lx, y: ly, size: ls } = L.logo
  if (logo) {
    ctx.save()
    roundPath(ctx, lx, ly, ls, ls, ls * 0.2)
    ctx.clip()
    ctx.drawImage(logo, lx, ly, ls, ls)
    ctx.restore()
  } else {
    drawEmblem(ctx, lx, ly, ls, acc, sec)
  }

  // Pill / badge
  const pillText = t === 'terminal-dark' ? `> ${cfg.badge || 'RELEASE'}` : (cfg.badge || 'FEATURE').toUpperCase()
  ctx.font = `700 ${19 * k}px ${t === 'terminal-dark' ? MONO : sans}`
  const pillW = Math.min(480 * k, ctx.measureText(pillText).width + 36 * k)
  roundPath(ctx, L.padX, L.padY, pillW, 42 * k, 21 * k)
  ctx.fillStyle = rgba(acc, dark ? 0.22 : 0.14)
  ctx.fill()
  ctx.strokeStyle = rgba(acc, 0.55)
  ctx.lineWidth = 1.5 * k
  ctx.stroke()
  ctx.fillStyle = dark ? '#e0e7ff' : acc
  ctx.textBaseline = 'middle'
  ctx.fillText(pillText, L.padX + 18 * k, L.padY + 22 * k)

  // Title
  const titleFont = t === 'editorial' ? SERIF : t === 'terminal-dark' ? MONO : sans
  ctx.font = `800 ${L.titleSize}px ${titleFont}`
  ctx.fillStyle = ink
  ctx.textBaseline = 'top'
  const titleLines = wrapText((s) => ctx.measureText(s).width, cfg.title || 'Your Headline Here', L.contentMaxW, 3)
  const lineH = Math.round(L.titleSize * 1.14)
  let y = L.padY + 68 * k
  for (const l of titleLines) {
    ctx.fillText(l, L.padX, y)
    y += lineH
  }

  // Subtitle
  if (cfg.subtitle.trim()) {
    ctx.font = `400 ${L.subtitleSize}px ${sans}`
    ctx.fillStyle = muted
    const subLines = wrapText((s) => ctx.measureText(s).width, cfg.subtitle, L.contentMaxW, 3)
    y += 16 * k
    const subH = Math.round(L.subtitleSize * 1.38)
    for (const l of subLines) {
      ctx.fillText(l, L.padX, y)
      y += subH
    }
  }

  // Footer rule, domain, author
  const footY = H - L.padY - 30 * k
  const ruleEnd = t === 'split-accent' ? W * 0.633 : W - L.padX
  ctx.strokeStyle = line
  ctx.lineWidth = 1.5 * k
  ctx.beginPath()
  ctx.moveTo(L.padX, footY - 22 * k)
  ctx.lineTo(ruleEnd, footY - 22 * k)
  ctx.stroke()
  ctx.font = `700 ${24 * k}px ${MONO}`
  ctx.fillStyle = ink
  ctx.textBaseline = 'middle'
  ctx.fillText(cfg.domain || 'example.local', L.padX, footY + 8 * k)
  if (cfg.author.trim()) {
    ctx.font = `500 ${22 * k}px ${sans}`
    ctx.fillStyle = muted
    const aw = ctx.measureText(cfg.author).width
    ctx.fillText(cfg.author, ruleEnd - aw, footY + 8 * k)
  }
  ctx.restore()
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Vector twin of drawCard. Text width is estimated (no canvas in SVG), so wrapping is approximate. */
export function cardSvg(cfg: CardConfig): string {
  const L = layoutFor(cfg)
  const { w: W, h: H, k } = L
  const dark = cfg.theme === 'dark' || cfg.template === 'terminal-dark'
  const bg = dark ? '#0b1020' : '#f8fafc'
  const ink = dark ? '#f8fafc' : '#0f172a'
  const muted = dark ? '#94a3b8' : '#475569'
  const t = cfg.template
  const measure = (size: number) => (s: string) => s.length * size * 0.56
  const titleLines = wrapText(measure(L.titleSize), cfg.title || 'Your Headline Here', L.contentMaxW, 3)
  const lineH = Math.round(L.titleSize * 1.14)
  const subLines = cfg.subtitle.trim() ? wrapText(measure(L.subtitleSize), cfg.subtitle, L.contentMaxW, 2) : []
  const subTop = L.padY + 68 * k + titleLines.length * lineH + 16 * k
  const subH = Math.round(L.subtitleSize * 1.3)

  let decor = `<circle cx="${W * 0.183}" cy="${H * 0.19}" r="${W * 0.3}" fill="${esc(cfg.accentColor)}" fill-opacity="0.24"/>
  <circle cx="${W * 0.85}" cy="${H * 0.857}" r="${W * 0.283}" fill="${esc(cfg.secondaryColor)}" fill-opacity="0.22"/>`
  if (t === 'split-accent') {
    decor = `<rect x="0" y="0" width="20" height="${H}" fill="${esc(cfg.accentColor)}"/>
  <rect x="${W - W * 0.183}" y="0" width="${W * 0.183}" height="${H}" fill="${esc(cfg.secondaryColor)}" fill-opacity="0.14"/>`
  } else if (t === 'terminal-dark') {
    decor = `<rect x="${44 * k}" y="${34 * k}" width="${W - 88 * k}" height="${H - 68 * k}" rx="${18 * k}" fill="#0f172a" stroke="${esc(cfg.accentColor)}" stroke-opacity="0.35"/>`
  } else if (t === 'minimal-card' || t === 'dot-grid') {
    decor = `<rect x="${24 * k}" y="${24 * k}" width="${W - 48 * k}" height="${H - 48 * k}" rx="${16 * k}" fill="none" stroke="${esc(cfg.accentColor)}" stroke-opacity="0.25" stroke-width="${2 * k}"/>`
  }
  const titleFamily = t === 'editorial' ? 'Georgia, serif' : t === 'terminal-dark' ? 'monospace' : 'system-ui, sans-serif'
  const titleText = titleLines.map((l, i) =>
    `<text x="${L.padX}" y="${L.padY + 120 * k + i * lineH}" font-family="${titleFamily}" font-size="${L.titleSize}" font-weight="800" fill="${ink}">${esc(l)}</text>`,
  ).join('\n  ')
  const subText = subLines.map((l, i) =>
    `<text x="${L.padX}" y="${subTop + i * subH}" font-family="system-ui, sans-serif" font-size="${L.subtitleSize}" fill="${muted}">${esc(l)}</text>`,
  ).join('\n  ')
  const footY = H - L.padY

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="${bg}"/>
  ${decor}
  <rect x="${L.padX}" y="${L.padY}" width="260" height="${42 * k}" rx="${21 * k}" fill="${esc(cfg.accentColor)}" fill-opacity="0.2" stroke="${esc(cfg.accentColor)}"/>
  <text x="${L.padX + 20 * k}" y="${L.padY + 27 * k}" font-family="system-ui, sans-serif" font-size="${18 * k}" font-weight="700" fill="${ink}">${esc(cfg.badge)}</text>
  ${titleText}
  ${subText}
  <text x="${L.padX}" y="${footY}" font-family="monospace" font-size="${24 * k}" font-weight="700" fill="${ink}">${esc(cfg.domain)}</text>
  <text x="${W - L.padX}" y="${footY}" text-anchor="end" font-family="system-ui, sans-serif" font-size="${22 * k}" fill="${muted}">${esc(cfg.author)}</text>
</svg>`
}
