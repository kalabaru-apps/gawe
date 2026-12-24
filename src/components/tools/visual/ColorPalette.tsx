'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import chroma from 'chroma-js'
import { Dices, Pipette } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { cn } from '@/lib/utils'
import { Btn, CopyBtn, Section, Chip, Scroll, Column, Switch, Notice } from '@/components/domain/kit'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'

// ─── Types ────────────────────────────────────────────────────────────────────
type Harmony =
  | 'complementary' | 'analogous' | 'triadic' | 'split'
  | 'tetradic' | 'rectangle' | 'double-split' | 'monochromatic'

const HARMONIES: { id: Harmony; label: string; offsets: number[] }[] = [
  { id: 'complementary', label: 'Complementary',    offsets: [0, 180] },
  { id: 'analogous',     label: 'Analogous',        offsets: [-30, 0, 30] },
  { id: 'triadic',       label: 'Triadic',          offsets: [0, 120, 240] },
  { id: 'split',         label: 'Split-complementary', offsets: [0, 150, 210] },
  { id: 'tetradic',      label: 'Tetradic',         offsets: [0, 90, 180, 270] },
  { id: 'rectangle',     label: 'Rectangle',        offsets: [0, 60, 180, 240] },
  { id: 'double-split',  label: 'Double split',     offsets: [-30, 0, 30, 150, 180, 210] },
  { id: 'monochromatic', label: 'Monochromatic',    offsets: [0] },
]

const SHADE_LABELS = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900']
const SHADE_STOPS  = [0, 0.09, 0.2, 0.32, 0.44, 0.56, 0.68, 0.79, 0.89, 1.0]

// ─── Helpers: HSV ↔ HSL ───────────────────────────────────────────────────────
function hsvToHsl(h: number, s: number, v: number): [number, number, number] {
  const l = v * (1 - s / 2)
  const sl = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l)
  return [h, sl * 100, l * 100]
}
function hslToHsv(h: number, sl: number, l: number): [number, number, number] {
  const s = sl / 100, li = l / 100
  const v = li + s * Math.min(li, 1 - li)
  const sv = v === 0 ? 0 : 2 * (1 - li / v)
  return [h, sv * 100, v * 100]
}

// ─── Wheel geometry (CSS pixels) ──────────────────────────────────────────────
function wheelGeom(size: number) {
  const cx = size / 2, cy = size / 2
  const outerR = size / 2 - 6
  const ringW = Math.max(28, Math.round(size / 9))
  const innerR = outerR - ringW
  const sqHalf = (innerR / Math.SQRT2) * 0.93
  return { cx, cy, outerR, innerR, sqHalf }
}

function drawWheel(canvas: HTMLCanvasElement, size: number, dpr: number, hue: number, sv: number, val: number, harmony: Harmony) {
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const { cx, cy, outerR, innerR, sqHalf } = wheelGeom(size)
  ctx.clearRect(0, 0, size, size)

  // Hue ring
  const cg = ctx.createConicGradient(-Math.PI / 2, cx, cy)
  for (let i = 0; i <= 6; i++) cg.addColorStop(i / 6, `hsl(${i * 60}, 100%, 50%)`)
  ctx.save()
  ctx.fillStyle = cg
  ctx.beginPath(); ctx.arc(cx, cy, outerR, 0, Math.PI * 2); ctx.fill()
  ctx.globalCompositeOperation = 'destination-out'
  ctx.beginPath(); ctx.arc(cx, cy, innerR, 0, Math.PI * 2); ctx.fill()
  ctx.restore()

  // Saturation/brightness square
  const sx = cx - sqHalf, sy = cy - sqHalf, sw = sqHalf * 2
  ctx.save()
  ctx.beginPath(); ctx.arc(cx, cy, innerR - 2, 0, Math.PI * 2); ctx.clip()
  ctx.fillStyle = `hsl(${hue}, 100%, 50%)`; ctx.fillRect(sx, sy, sw, sw)
  const wg = ctx.createLinearGradient(sx, 0, sx + sw, 0)
  wg.addColorStop(0, 'rgba(255,255,255,1)'); wg.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = wg; ctx.fillRect(sx, sy, sw, sw)
  const bg = ctx.createLinearGradient(0, sy, 0, sy + sw)
  bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(1, 'rgba(0,0,0,1)')
  ctx.fillStyle = bg; ctx.fillRect(sx, sy, sw, sw)
  ctx.restore()

  // Square handle
  const [, , lPct] = hsvToHsl(hue, sv / 100, val / 100)
  const shx = sx + (sv / 100) * sw
  const shy = sy + (1 - val / 100) * sw
  ctx.beginPath(); ctx.arc(shx, shy, 8, 0, Math.PI * 2)
  ctx.fillStyle = `hsl(${hue}, ${sv}%, ${lPct}%)`; ctx.fill()
  ctx.strokeStyle = lPct > 55 ? '#000' : '#fff'; ctx.lineWidth = 2.5; ctx.stroke()

  // Harmony markers on the ring; numbered so colour is not the only cue
  const def = HARMONIES.find(h => h.id === harmony)!
  const offsets = harmony === 'monochromatic' ? [0] : def.offsets
  const ringMid = (outerR + innerR) / 2
  offsets.forEach((off, i) => {
    const h = ((hue + off) % 360 + 360) % 360
    const angle = ((h - 90) * Math.PI) / 180
    const hx = cx + Math.cos(angle) * ringMid
    const hy = cy + Math.sin(angle) * ringMid
    const r = i === 0 ? 12 : 10
    ctx.beginPath(); ctx.arc(hx, hy, r + 2, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.5; ctx.stroke()
    ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2)
    ctx.fillStyle = `hsl(${h}, 100%, 50%)`; ctx.fill()
    ctx.strokeStyle = '#fff'; ctx.lineWidth = i === 0 ? 2.5 : 1.5; ctx.stroke()
    ctx.fillStyle = '#000'; ctx.font = 'bold 11px ui-sans-serif, system-ui, sans-serif'
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(String(i + 1), hx, hy + 0.5)
  })
}

// ─── Color generation ─────────────────────────────────────────────────────────
function buildColors(hue: number, sv: number, val: number, harmony: Harmony): string[] {
  const [, slPct, lPct] = hsvToHsl(hue, sv / 100, val / 100)
  const sl = slPct / 100, l = lPct / 100
  if (harmony === 'monochromatic') {
    return [0.1, 0.3, 0.5, 0.7, 0.9].map(lv => chroma.hsl(hue, sl, lv).hex())
  }
  return HARMONIES.find(h => h.id === harmony)!.offsets.map(off => {
    const h = ((hue + off) % 360 + 360) % 360
    return chroma.hsl(h, sl, l).hex()
  })
}

function colorLabel(i: number, harmony: Harmony): string {
  if (harmony === 'monochromatic') return ['100', '300', '500', '700', '900'][i] ?? `${i}`
  const names = ['primary', 'secondary', 'tertiary', 'quaternary', 'quinary', 'senary']
  return names[i] ?? `color-${i + 1}`
}

function generateShades(hex: string): { label: string; hex: string }[] {
  const light = chroma.mix(hex, 'white', 0.95, 'lab').hex()
  const dark  = chroma.mix(hex, 'black', 0.85, 'lab').hex()
  const scale = chroma.scale([light, hex, dark]).mode('lab')
  return SHADE_LABELS.map((label, i) => ({ label, hex: scale(SHADE_STOPS[i]).hex() }))
}

/** WCAG level for a contrast ratio. */
function wcag(r: number): string {
  return r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA large' : 'Fail'
}

function cssVars(colors: string[], harmony: Harmony, withTints: boolean): string {
  const lines: string[] = []
  colors.forEach((c, i) => {
    const n = colorLabel(i, harmony)
    lines.push(`  --color-${n}: ${c.toUpperCase()};`)
    if (withTints) generateShades(c).forEach(s => lines.push(`  --color-${n}-${s.label}: ${s.hex.toUpperCase()};`))
  })
  return `:root {\n${lines.join('\n')}\n}`
}

// ─── Blob download ────────────────────────────────────────────────────────────
function dlBlob(content: string, filename: string, mime: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type: mime }))
  a.download = filename; a.click(); URL.revokeObjectURL(a.href)
}

// ─── Export functions ─────────────────────────────────────────────────────────
function exportImage(colors: string[], harmony: Harmony, withTints: boolean) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!

  if (!withTints) {
    const SW = 160, SH = 240
    canvas.width = SW * colors.length; canvas.height = SH
    ctx.fillStyle = '#09090b'; ctx.fillRect(0, 0, canvas.width, SH)
    colors.forEach((c, i) => {
      const ox = i * SW
      ctx.fillStyle = c; ctx.fillRect(ox + 8, 8, SW - 16, 180)
      ctx.fillStyle = '#fff'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center'
      ctx.fillText(colorLabel(i, harmony), ox + SW / 2, 210)
      ctx.fillStyle = '#a1a1aa'; ctx.font = '12px monospace'
      ctx.fillText(c.toUpperCase(), ox + SW / 2, 228)
    })
  } else {
    const TILE_W  = 120
    const BASE_H  = 140
    const BUMP_H  = 36
    const LABEL_H = 44
    const ROW_H   = BASE_H + BUMP_H + LABEL_H
    const MAIN_IDX = 5

    canvas.width = TILE_W * 10
    canvas.height = ROW_H * colors.length + 16
    ctx.fillStyle = '#09090b'; ctx.fillRect(0, 0, canvas.width, canvas.height)

    colors.forEach((baseHex, colorIdx) => {
      const shades = generateShades(baseHex)
      const rowY = 8 + colorIdx * ROW_H

      shades.forEach(({ hex }, si) => {
        const tx = si * TILE_W
        const isMain = si === MAIN_IDX
        const tileH = isMain ? BASE_H + BUMP_H : BASE_H

        ctx.fillStyle = hex
        ctx.fillRect(tx, rowY, TILE_W, tileH)

        const lum = chroma(hex).luminance()
        ctx.fillStyle = lum > 0.4 ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.55)'
        ctx.font = isMain ? 'bold 13px monospace' : '11px monospace'
        ctx.textAlign = 'center'
        ctx.fillText(SHADE_LABELS[si], tx + TILE_W / 2, rowY + BASE_H - 10)

        if (isMain) {
          ctx.beginPath()
          ctx.arc(tx + TILE_W / 2, rowY + BASE_H + BUMP_H / 2, 5, 0, Math.PI * 2)
          ctx.fillStyle = '#fff'
          ctx.fill()
        }
      })

      const labelY = rowY + BASE_H + BUMP_H
      ctx.fillStyle = '#27272a'
      ctx.fillRect(0, labelY, canvas.width, LABEL_H)

      ctx.fillStyle = '#e4e4e7'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'left'
      ctx.fillText(colorLabel(colorIdx, harmony).toUpperCase(), 12, labelY + 16)

      ctx.fillStyle = '#a1a1aa'; ctx.font = '11px monospace'
      ctx.fillText(baseHex.toUpperCase(), 12, labelY + 32)

      shades.forEach(({ hex }, si) => {
        const tx = si * TILE_W
        const isMain = si === MAIN_IDX
        if (isMain) {
          ctx.fillStyle = '#e4e4e7'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center'
          ctx.fillText(hex.toUpperCase(), tx + TILE_W / 2, labelY + 16)
          ctx.fillStyle = '#71717a'; ctx.font = '9px monospace'
          ctx.fillText('500 : base', tx + TILE_W / 2, labelY + 30)
        }
      })
    })
  }

  const a = document.createElement('a')
  a.href = canvas.toDataURL('image/png')
  a.download = `palette-${harmony}${withTints ? '-tints' : ''}.png`; a.click()
}

function exportDocument(colors: string[], harmony: Harmony, withTints: boolean) {
  const label = HARMONIES.find(h => h.id === harmony)?.label ?? harmony
  const lines = [`Color Palette : ${label}`, '═'.repeat(44), '']
  colors.forEach((c, i) => {
    const [ch, cs, cl] = chroma(c).hsl()
    const rgb = chroma(c).rgb().map(Math.round)
    lines.push(
      colorLabel(i, harmony).toUpperCase(),
      `  HEX : ${c.toUpperCase()}`,
      `  RGB : rgb(${rgb.join(', ')})`,
      `  HSL : hsl(${Math.round(ch ?? 0)}, ${Math.round((cs ?? 0) * 100)}%, ${Math.round((cl ?? 0) * 100)}%)`,
    )
    if (withTints) {
      lines.push('  Shades:')
      generateShades(c).forEach(({ label: sl, hex }) => {
        lines.push(`    ${sl.padStart(3)} : ${hex.toUpperCase()}`)
      })
    }
    lines.push('')
  })
  dlBlob(lines.join('\n'), `palette-${harmony}${withTints ? '-tints' : ''}.txt`, 'text/plain')
}

function exportTailwind(colors: string[], harmony: Harmony, withTints: boolean) {
  const obj: Record<string, unknown> = {}
  colors.forEach((c, i) => {
    const name = colorLabel(i, harmony)
    if (withTints) {
      obj[name] = Object.fromEntries(generateShades(c).map(({ label: sl, hex }) => [sl, hex]))
    } else {
      obj[name] = c
    }
  })
  const inner = JSON.stringify(obj, null, 2).replace(/^/gm, '      ').trimStart()
  const config = `/** @type {import('tailwindcss').Config} */\nmodule.exports = {\n  theme: {\n    extend: {\n      colors: {\n        // ${harmony} palette\n        ${inner}\n      }\n    }\n  }\n}\n`
  dlBlob(config, `tailwind-${harmony}${withTints ? '-tints' : ''}.config.js`, 'text/javascript')
}

function exportFigma(colors: string[], harmony: Harmony, withTints: boolean) {
  const tokens: Record<string, unknown> = {}
  colors.forEach((c, i) => {
    const name = colorLabel(i, harmony)
    if (withTints) {
      tokens[name] = Object.fromEntries(
        generateShades(c).map(({ label: sl, hex }) => [sl, { value: hex.toUpperCase(), type: 'color' }])
      )
    } else {
      tokens[name] = { value: c.toUpperCase(), type: 'color' }
    }
  })
  dlBlob(JSON.stringify({ [harmony]: tokens }, null, 2), `figma-${harmony}${withTints ? '-tints' : ''}.json`, 'application/json')
}

// ─── Components ───────────────────────────────────────────────────────────────
function textOn(bg: string): string {
  return chroma.contrast(bg, '#ffffff') >= chroma.contrast(bg, '#000000') ? '#ffffff' : '#000000'
}

function Swatch({ color, index, harmony, onCopy }: { color: string; index: number; harmony: Harmony; onCopy: (hex: string) => void }) {
  const [ch, cs, cl] = chroma(color).hsl()
  const rgb = chroma(color).rgb().map(Math.round)
  const fg = textOn(color)
  const ratio = chroma.contrast(color, fg)
  return (
    <div className="overflow-hidden rounded-d border border-d-border bg-d-surface">
      <div className="flex h-20 items-end justify-between p-2.5" style={{ backgroundColor: color, color: fg }}>
        <span className="text-xs font-semibold capitalize">{index + 1}. {colorLabel(index, harmony)}</span>
        <span className="text-lg font-semibold leading-none" title={`${ratio.toFixed(1)}:1 ${wcag(ratio)}`}>Aa</span>
      </div>
      <div className="space-y-1.5 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-sm font-semibold">{color.toUpperCase()}</span>
          <CopyBtn value={color.toUpperCase()} size="sm" />
        </div>
        <p className="font-mono text-xs text-d-muted">rgb({rgb.join(', ')})</p>
        <p className="font-mono text-xs text-d-muted">hsl({Math.round(ch ?? 0)}, {Math.round((cs ?? 0) * 100)}%, {Math.round((cl ?? 0) * 100)}%)</p>
        <div className="flex overflow-hidden rounded-d border border-d-border" role="group" aria-label={`Shades of ${color.toUpperCase()}`}>
          {generateShades(color).map(({ label, hex }) => (
            <button key={label} type="button" onClick={() => onCopy(hex.toUpperCase())}
              aria-label={`Copy shade ${label} ${hex.toUpperCase()}`} title={`${label}  ${hex.toUpperCase()}`}
              className="h-10 min-w-0 flex-1 cursor-pointer outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-d-accent focus-visible:ring-inset sm:h-8"
              style={{ backgroundColor: hex }} />
          ))}
        </div>
        <div className="flex justify-between font-mono text-[10px] text-d-muted" aria-hidden><span>50</span><span>500</span><span>900</span></div>
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function ColorPalette({ onOutput, initialState }: ToolProps) {
  const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
  const [hue, setHue] = useState(() => num(initialState?.hue, 239, 0, 359))
  const [sv, setSv] = useState(() => num(initialState?.sv, 62, 0, 100))
  const [val, setVal] = useState(() => num(initialState?.val, 95, 0, 100))
  const [harmony, setHarmony] = useState<Harmony>(() => HARMONIES.some(h => h.id === initialState?.harmony) ? (initialState?.harmony as Harmony) : 'complementary')
  const [hexDraft, setHexDraft] = useState<string | null>(null)
  const [size, setSize] = useState(280)
  const [withTints, setWithTints] = useState(false)
  const [note, setNote] = useState('')

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const dragging = useRef<'ring' | 'sq' | null>(null)
  const noteTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const [, slPct, lPct] = hsvToHsl(hue, sv / 100, val / 100)
  const currentHex = chroma.hsl(hue, slPct / 100, lPct / 100).hex()
  const colors = buildColors(hue, sv, val, harmony)
  const hasEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window

  useEffect(() => {
    const el = boxRef.current; if (!el) return
    const ro = new ResizeObserver(([e]) => setSize(Math.max(200, Math.min(Math.floor(e.contentRect.width), 340))))
    ro.observe(el); return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(size * dpr); canvas.height = Math.round(size * dpr)
    drawWheel(canvas, size, dpr, hue, sv, val, harmony)
  }, [hue, sv, val, harmony, size])

  useEffect(() => {
    onOutput({ hue, sv, val, harmony }, { colors: buildColors(hue, sv, val, harmony) })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hue, sv, val, harmony])

  useEffect(() => () => clearTimeout(noteTimer.current), [])

  const say = useCallback((m: string) => {
    setNote(m); clearTimeout(noteTimer.current)
    noteTimer.current = setTimeout(() => setNote(''), 2000)
  }, [])

  const handlePointer = useCallback((clientX: number, clientY: number, start: boolean) => {
    const canvas = canvasRef.current; if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = (clientX - rect.left) * (size / rect.width)
    const y = (clientY - rect.top) * (size / rect.height)
    const { cx, cy, outerR, innerR, sqHalf } = wheelGeom(size)
    const dx = x - cx, dy = y - cy
    const dist = Math.hypot(dx, dy)
    if (start) dragging.current = dist >= innerR - 4 && dist <= outerR + 6 ? 'ring' : dist < innerR ? 'sq' : null
    if (dragging.current === 'ring') {
      setHue(Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360) % 360)
    } else if (dragging.current === 'sq') {
      const sx = cx - sqHalf, sy = cy - sqHalf, sw = sqHalf * 2
      setSv(Math.round(Math.max(0, Math.min(100, ((x - sx) / sw) * 100))))
      setVal(Math.round(Math.max(0, Math.min(100, (1 - (y - sy) / sw) * 100))))
    }
  }, [size])

  function applyHex(hex: string) {
    if (!chroma.valid(hex)) return false
    const [ch, cs, cl] = chroma(hex).hsl()
    const [nh, ns, nv] = hslToHsv(ch || 0, (cs || 0) * 100, (cl || 0) * 100)
    setHue(Math.round(nh) % 360); setSv(Math.round(ns)); setVal(Math.round(nv))
    return true
  }

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); say(`Copied ${text}`) } catch { say('Copy was blocked by the browser') }
    analytics.buttonClick('color-palette', 'copy_swatch')
  }

  async function pick() {
    try {
      const EyeDropperCtor = (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper
      const r = await new EyeDropperCtor().open()
      applyHex(r.sRGBHex); setHexDraft(null)
    } catch { /* cancelled */ }
  }

  const onKey = (e: React.KeyboardEvent) => {
    const s = e.shiftKey ? 10 : 1
    const clamp = (v: number) => Math.max(0, Math.min(100, v))
    if (e.key === 'ArrowLeft') setHue(h => (h - s + 360) % 360)
    else if (e.key === 'ArrowRight') setHue(h => (h + s) % 360)
    else if (e.key === 'ArrowUp') { if (e.altKey) setSv(v => clamp(v + s)); else setVal(v => clamp(v + s)) }
    else if (e.key === 'ArrowDown') { if (e.altKey) setSv(v => clamp(v - s)); else setVal(v => clamp(v - s)) }
    else return
    e.preventDefault()
  }

  const css = cssVars(colors, harmony, withTints)
  const lightOn = '#ffffff', darkOn = '#000000'

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          Pick a base colour and a harmony rule to get a matching palette with shades, contrast ratios and export. It suggests colours by geometry on the wheel; it does not judge taste or brand fit.
        </p>

        <div className="gap-5 space-y-5 lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:space-y-0">
          {/* Picker */}
          <div className="space-y-4 rounded-d border border-d-border bg-d-surface p-4 lg:sticky lg:top-4">
            <div ref={boxRef} className="flex justify-center">
              <canvas
                ref={canvasRef}
                tabIndex={0}
                role="application"
                aria-label={`Colour wheel. Current colour ${currentHex.toUpperCase()}. Left and right arrows change hue, up and down change brightness, Alt with up or down changes saturation, Shift moves ten steps.`}
                style={{ width: size, height: size }}
                className="cursor-crosshair touch-none rounded-d outline-none focus-visible:ring-2 focus-visible:ring-d-accent"
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); handlePointer(e.clientX, e.clientY, true) }}
                onPointerMove={(e) => { if (dragging.current) handlePointer(e.clientX, e.clientY, false) }}
                onPointerUp={() => { dragging.current = null }}
                onPointerCancel={() => { dragging.current = null }}
                onKeyDown={onKey}
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="h-11 w-11 shrink-0 rounded-d border border-d-border sm:h-9 sm:w-9" style={{ backgroundColor: currentHex }} aria-hidden />
              <input
                aria-label="Hex colour"
                value={hexDraft ?? currentHex.toUpperCase()}
                onChange={(e) => { setHexDraft(e.target.value); applyHex(e.target.value.trim()) }}
                onBlur={() => setHexDraft(null)}
                spellCheck={false}
                placeholder="#6366F1"
                className="h-11 min-w-0 flex-1 rounded-d border border-d-border bg-d-raised px-3 font-mono text-sm outline-none focus-visible:border-d-accent sm:h-9"
              />
              <CopyBtn value={currentHex.toUpperCase()} size="md" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn variant="secondary" size="md"
                onClick={() => { setHue(Math.floor(Math.random() * 360)); setSv(40 + Math.floor(Math.random() * 55)); setVal(55 + Math.floor(Math.random() * 45)); setHexDraft(null) }}>
                <Dices className="h-4 w-4" aria-hidden /> Random colour
              </Btn>
              {hasEyeDropper && (
                <Btn variant="secondary" size="md" onClick={pick}><Pipette className="h-4 w-4" aria-hidden /> Pick from screen</Btn>
              )}
            </div>
            {hexDraft !== null && !chroma.valid(hexDraft.trim()) && hexDraft.trim() !== '' && <Notice tone="error">Not a colour yet. Try #6366F1, rgb(99,102,241) or a name like teal.</Notice>}

            <div className="space-y-1">
              <NumberSlider showLabel label="Hue" value={hue} onChange={(v) => { setHue(v % 360); setHexDraft(null) }} min={0} max={359} unit="°" />
              <NumberSlider showLabel label="Saturation" value={sv} onChange={(v) => { setSv(v); setHexDraft(null) }} min={0} max={100} unit="%" />
              <NumberSlider showLabel label="Brightness" value={val} onChange={(v) => { setVal(v); setHexDraft(null) }} min={0} max={100} unit="%" />
            </div>
            <p className="text-xs text-d-muted">Drag the ring for hue and the square for saturation and brightness. Numbered dots on the ring match the palette order.</p>
          </div>

          {/* Palette */}
          <div className="min-w-0 space-y-6">
            <Section title="Harmony rule">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Harmony rule">
                {HARMONIES.map(h => <Chip key={h.id} on={harmony === h.id} onClick={() => setHarmony(h.id)}>{h.label}</Chip>)}
              </div>
            </Section>

            <Section title={`${HARMONIES.find(h => h.id === harmony)?.label} palette`}
              actions={<CopyBtn value={colors.map(c => c.toUpperCase()).join(', ')} label="Copy all" size="sm" />}>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {colors.map((c, i) => <Swatch key={i} color={c} index={i} harmony={harmony} onCopy={copy} />)}
              </div>
              <div role="status" aria-live="polite" className="h-4 text-xs text-d-muted">{note}</div>
            </Section>

            <Section title="Contrast (WCAG)">
              <p className="text-sm text-d-muted">Text colour on background colour. AA needs 4.5:1 for normal text and 3:1 for large text; AAA needs 7:1.</p>
              <div className="overflow-x-auto rounded-d border border-d-border">
                <table className="w-full min-w-max border-collapse text-xs">
                  <caption className="sr-only">Contrast ratio of each text colour on each background colour</caption>
                  <thead>
                    <tr className="bg-d-raised">
                      <th scope="col" className="p-2 text-left font-medium text-d-muted">Background \ Text</th>
                      <th scope="col" className="p-2 font-medium">White</th>
                      <th scope="col" className="p-2 font-medium">Black</th>
                      {colors.map((c, i) => <th key={i} scope="col" className="p-2 font-mono font-medium capitalize">{i + 1}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {colors.map((bg, r) => (
                      <tr key={r} className="border-t border-d-border">
                        <th scope="row" className="p-2 text-left">
                          <span className="inline-flex items-center gap-2">
                            <span className="h-4 w-4 rounded-sm border border-d-border" style={{ backgroundColor: bg }} aria-hidden />
                            <span className="font-mono">{r + 1} {bg.toUpperCase()}</span>
                          </span>
                        </th>
                        {[lightOn, darkOn, ...colors].map((fg, k) => {
                          const same = k >= 2 && k - 2 === r
                          const ratio = chroma.contrast(bg, fg)
                          return (
                            <td key={k} className="p-0">
                              {same ? <div className="p-2 text-center text-d-muted" aria-label="same colour">-</div> : (
                                <div className="flex flex-col items-center px-2 py-1.5" style={{ backgroundColor: bg, color: fg }}>
                                  <span className="text-sm font-semibold leading-none">Aa</span>
                                  <span className="font-mono">{ratio.toFixed(1)} {wcag(ratio)}</span>
                                </div>
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            <Section title="Export" actions={<Switch checked={withTints} onChange={setWithTints} label="Include shades" />}>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Btn variant="secondary" size="md" onClick={() => exportImage(colors, harmony, withTints)}>PNG image</Btn>
                <Btn variant="secondary" size="md" onClick={() => exportDocument(colors, harmony, withTints)}>Text (.txt)</Btn>
                <Btn variant="secondary" size="md" onClick={() => exportTailwind(colors, harmony, withTints)}>Tailwind config</Btn>
                <Btn variant="secondary" size="md" onClick={() => exportFigma(colors, harmony, withTints)}>Figma tokens</Btn>
              </div>
              <div className="relative">
                <pre className={cn('max-h-56 overflow-auto rounded-d border border-d-border bg-d-raised p-3 pr-20 font-mono text-xs')} tabIndex={0} aria-label="CSS variables">{css}</pre>
                <div className="absolute right-2 top-2"><CopyBtn value={css} label="Copy CSS" size="sm" /></div>
              </div>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
