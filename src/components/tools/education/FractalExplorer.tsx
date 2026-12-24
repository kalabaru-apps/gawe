'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Minus, Plus, RotateCcw } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, IconBtn, Notice, Field, Select, TextInput, Chip, CopyBtn } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { canvasToBlob, downloadBlob } from '@/lib/image/util'
import {
  BOOKMARKS, FRAG, HOME, KINDS, KIND_ID, MIN_SPAN, PALETTES, VERT, clampSpan, escapeTime, formatView, paletteBytes, parseView, toComplex, toPixel, zoomOf,
  type FView, type Kind, type PaletteId,
} from '@/lib/education/fractal'

interface Params { view: FView; kind: Kind; c: [number, number]; maxIter: number; cycle: number; palette: PaletteId }

function makeRenderer(canvas: HTMLCanvasElement, keep: boolean) {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: keep, antialias: false }) as WebGLRenderingContext | null
  if (!gl) return null
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
  const prog = gl.createProgram()!
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog)
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const tex = gl.createTexture()!
  let palId = ''
  const u = (n: string) => gl.getUniformLocation(prog, n)
  return {
    render(p: Params, w: number, h: number) {
      canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h)
      if (palId !== p.palette) {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, paletteBytes(p.palette))
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        palId = p.palette
      }
      gl.uniform2f(u('uRes'), w, h); gl.uniform2f(u('uCenter'), p.view.cx, p.view.cy); gl.uniform1f(u('uSpan'), p.view.span)
      gl.uniform2f(u('uC'), p.c[0], p.c[1]); gl.uniform1i(u('uKind'), KIND_ID[p.kind]); gl.uniform1i(u('uMax'), p.maxIter)
      gl.uniform1f(u('uCycle'), p.cycle); gl.uniform1i(u('uPal'), 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    lose() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}

const hasWebGL = () => { try { const c = document.createElement('canvas'); const g = c.getContext('webgl'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g } catch { return false } }
const fmt = (n: number) => (Math.abs(n) < 1e-3 && n !== 0 ? n.toExponential(6) : n.toPrecision(10).replace(/\.?0+$/, ''))
const gradient = (id: PaletteId) => `linear-gradient(90deg, ${(PALETTES.find((p) => p.id === id) ?? PALETTES[0]).stops.map((s) => `rgb(${s.join(',')})`).join(',')})`
const MINI: FView = { cx: -0.5, cy: 0, span: 2.6 }
const MW = 200, MH = 150

export default function FractalExplorer({ onOutput, initialState }: ToolProps) {
  const [ok] = useState(hasWebGL)
  const initKind: Kind = KINDS.some((k) => k.id === initialState?.kind) ? (initialState!.kind as Kind) : 'mandelbrot'
  const [kind, setKind] = useState<Kind>(initKind)
  const [view, setView] = useState<FView>(() => (typeof initialState?.view === 'string' ? parseView(initialState.view) : null) ?? HOME[initKind])
  const [c, setC] = useState<[number, number]>(Array.isArray(initialState?.c) && initialState.c.length === 2 && initialState.c.every((n: unknown) => typeof n === 'number' && Number.isFinite(n)) ? [initialState.c[0], initialState.c[1]] : [-0.8, 0.156])
  const [maxIter, setMaxIter] = useState(typeof initialState?.maxIter === 'number' ? Math.min(2000, Math.max(20, initialState.maxIter)) : 200)
  const [cycle, setCycle] = useState(typeof initialState?.cycle === 'number' ? Math.min(200, Math.max(8, initialState.cycle)) : 40)
  const [palette, setPalette] = useState<PaletteId>(PALETTES.some((p) => p.id === initialState?.palette) ? (initialState!.palette as PaletteId) : 'classic')
  const [expSize, setExpSize] = useState<'1x' | '2x' | '4k'>('2x')
  const [size, setSize] = useState({ w: 640, h: 400 })
  const [hover, setHover] = useState<[number, number] | null>(null)
  const [busy, setBusy] = useState(false)

  const cv = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const mini = useRef<HTMLCanvasElement>(null)
  const rend = useRef<ReturnType<typeof makeRenderer>>(null)
  const sizeRef = useRef(size)
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef(0)
  const lastTap = useRef({ t: 0, x: 0, y: 0 })

  useEffect(() => { onOutput({ kind, view: formatView(view), c, maxIter, cycle, palette }, { zoom: zoomOf(view) }) }, [kind, view, c, maxIter, cycle, palette, onOutput])

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const f = () => { const w = Math.max(240, el.clientWidth); const s = { w, h: Math.round(Math.min(560, Math.max(260, w * 0.62))) }; sizeRef.current = s; setSize(s) }
    const ro = new ResizeObserver(f); ro.observe(el); f()
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (!ok || !cv.current) return
    if (!rend.current) rend.current = makeRenderer(cv.current, false)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    rend.current?.render({ view, kind, c, maxIter, cycle, palette }, Math.round(size.w * dpr), Math.round(size.h * dpr))
  }, [ok, view, kind, c, maxIter, cycle, palette, size])

  // static Mandelbrot preview used to pick the Julia constant
  useEffect(() => {
    if (kind !== 'julia') return
    const m = mini.current, ctx = m?.getContext('2d')
    if (!m || !ctx) return
    const img = ctx.createImageData(MW, MH)
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const [re, im] = toComplex(MINI, x, y, MW, MH)
      const e = escapeTime('mandelbrot', re, im, 0, 0, 60, 256)
      const v = e.inside ? 20 : 255 - Math.min(215, Math.round(e.smooth * 7))
      const i = (y * MW + x) * 4
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
  }, [kind])

  const zoomAt = useCallback((f: number, px: number, py: number) => {
    setView((v) => {
      const { w, h } = sizeRef.current
      const [zx, zy] = toComplex(v, px, py, w, h)
      const span = clampSpan(v.span * f)
      return { span, cx: zx - ((px - w / 2) / h) * span, cy: zy + ((py - h / 2) / h) * span }
    })
  }, [])
  const panPx = useCallback((dx: number, dy: number) => {
    setView((v) => ({ ...v, cx: v.cx - (dx / sizeRef.current.h) * v.span, cy: v.cy + (dy / sizeRef.current.h) * v.span }))
  }, [])
  useEffect(() => {
    const el = cv.current
    if (!el) return
    const onWheel = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); zoomAt(Math.exp(e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top) }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  const local = (e: React.PointerEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const dist = () => { const a = [...pts.current.values()]; return a.length === 2 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0 }

  const exportPng = async () => {
    setBusy(true)
    try {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const [w, h] = expSize === '4k' ? [3840, 2160] : expSize === '2x' ? [Math.round(size.w * dpr * 2), Math.round(size.h * dpr * 2)] : [Math.round(size.w * dpr), Math.round(size.h * dpr)]
      const t = document.createElement('canvas')
      const r = makeRenderer(t, true)
      if (!r) return
      r.render({ view, kind, c, maxIter, cycle, palette }, w, h)
      const b = await canvasToBlob(t, 'image/png')
      r.lose()
      if (b) downloadBlob(b, `fractal-${kind}-${w}x${h}.png`)
    } finally { setBusy(false) }
  }

  const home = HOME[kind]
  const [mx, my] = toPixel(MINI, c[0], c[1], MW, MH)
  const setCx = (i: 0 | 1, s: string) => { const n = Number(s); if (s.trim() !== '' && Number.isFinite(n)) setC((p) => (i ? [p[0], n] : [n, p[1]])) }
  const setMini = (e: React.PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); const [re, im] = toComplex(MINI, ((e.clientX - r.left) * MW) / r.width, ((e.clientY - r.top) * MH) / r.height, MW, MH); setC([+re.toFixed(5), +im.toFixed(5)]) }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Explore escape-time fractals on your graphics card: drag to pan, scroll or pinch to zoom, double-tap to zoom in.
          It uses single-precision GPU numbers, so it stops at about {MIN_SPAN.toExponential(0)} wide; it cannot do deep zooms.
        </p>
        {!ok && <Notice tone="error">This browser has no WebGL, so the fractal cannot be drawn. Try a current Chrome, Firefox, Edge or Safari with hardware acceleration on.</Notice>}
        <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-5">
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
            <Section title="Fractal">
              <Field id="fx-kind" label="Type">
                <Select id="fx-kind" value={kind} onChange={(e) => { const k = e.target.value as Kind; setKind(k); setView(HOME[k]) }}>
                  {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                </Select>
              </Field>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Interesting places">
                {BOOKMARKS.map((b) => <Chip key={b.id} on={false} onClick={() => { setKind(b.kind); setView(b.view); if (b.c) setC(b.c) }}>{b.label}</Chip>)}
              </div>
            </Section>
            {kind === 'julia' && (
              <Section title="Julia constant c">
                <div
                  className="relative touch-none self-start rounded-d border border-d-border outline-none focus-visible:ring-2 focus-visible:ring-d-accent"
                  style={{ width: MW, height: MH }}
                  tabIndex={0}
                  role="group"
                  aria-label="Pick c on the Mandelbrot set. Arrow keys nudge it; Shift moves ten times further."
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setMini(e) }}
                  onPointerMove={(e) => { if (e.buttons) setMini(e) }}
                  onKeyDown={(e) => {
                    const s = e.shiftKey ? 0.1 : 0.01
                    const d = ({ ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] } as Record<string, [number, number]>)[e.key]
                    if (!d) return
                    e.preventDefault(); setC((p) => [+(p[0] + d[0]).toFixed(5), +(p[1] + d[1]).toFixed(5)])
                  }}
                >
                  <canvas ref={mini} width={MW} height={MH} className="block h-full w-full rounded-d" />
                  <span className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-red-500 bg-white/60" style={{ left: mx, top: my }} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field id="fx-cr" label="Real part"><TextInput id="fx-cr" type="number" step="0.001" value={c[0]} onChange={(e) => setCx(0, e.target.value)} /></Field>
                  <Field id="fx-ci" label="Imaginary part"><TextInput id="fx-ci" type="number" step="0.001" value={c[1]} onChange={(e) => setCx(1, e.target.value)} /></Field>
                </div>
              </Section>
            )}
            <Section title="Detail and colour">
              <NumberSlider showLabel label="Max iterations" value={maxIter} onChange={(v) => setMaxIter(Math.round(v))} min={20} max={2000} step={10} />
              {kind !== 'newton' && <NumberSlider showLabel label="Colour cycle length" value={cycle} onChange={setCycle} min={8} max={200} unit="iter" />}
              <Field id="fx-pal" label="Palette">
                <Select id="fx-pal" value={palette} onChange={(e) => setPalette(e.target.value as PaletteId)}>
                  {PALETTES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </Select>
              </Field>
              <div aria-hidden className="h-3 rounded-d border border-d-border" style={{ background: gradient(palette) }} />
            </Section>
            <Section title="Save">
              <Seg label="Export size" value={expSize} onChange={setExpSize} options={[{ value: '1x', label: '1x' }, { value: '2x', label: '2x' }, { value: '4k', label: '4K' }]} />
              <Btn variant="primary" disabled={!ok || busy} onClick={exportPng}><Download className="h-4 w-4" aria-hidden />{busy ? 'Rendering' : 'Save PNG'}</Btn>
              <p className="text-xs text-d-muted">4K with high iterations can take a few seconds.</p>
            </Section>
          </div>
          <div className="mt-4 flex min-w-0 flex-col gap-2 lg:mt-0">
            <div ref={wrap} className="w-full">
              <canvas
                ref={cv}
                role="img"
                aria-label={`${KINDS.find((k) => k.id === kind)?.label} fractal. Drag or arrow keys to pan, plus and minus or scroll to zoom, 0 to reset, double-tap to zoom in.`}
                tabIndex={0}
                style={{ width: size.w, height: size.h }}
                className="block cursor-grab touch-none rounded-d border border-d-border bg-black outline-none focus-visible:ring-2 focus-visible:ring-d-accent active:cursor-grabbing"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  const p = local(e); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch.current = dist()
                  const now = e.timeStamp, lt = lastTap.current
                  if (now - lt.t < 350 && Math.hypot(p.x - lt.x, p.y - lt.y) < 30 && pts.current.size === 1) { zoomAt(0.4, p.x, p.y); lastTap.current = { t: 0, x: 0, y: 0 } }
                  else lastTap.current = { t: now, x: p.x, y: p.y }
                }}
                onPointerMove={(e) => {
                  const p = local(e); setHover(toComplex(view, p.x, p.y, size.w, size.h))
                  const prev = pts.current.get(e.pointerId)
                  if (!prev) return
                  pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
                  if (pts.current.size === 2) { const d = dist(); if (pinch.current > 0 && d > 0) zoomAt(pinch.current / d, p.x, p.y); pinch.current = d }
                  else panPx(e.clientX - prev.x, e.clientY - prev.y)
                }}
                onPointerUp={(e) => { pts.current.delete(e.pointerId); pinch.current = 0 }}
                onPointerCancel={(e) => { pts.current.delete(e.pointerId); pinch.current = 0 }}
                onPointerLeave={() => setHover(null)}
                onKeyDown={(e) => {
                  const s = e.shiftKey ? 0.5 : 0.1, { w, h } = size
                  if (e.key === 'ArrowLeft') panPx(h * s, 0)
                  else if (e.key === 'ArrowRight') panPx(-h * s, 0)
                  else if (e.key === 'ArrowUp') panPx(0, h * s)
                  else if (e.key === 'ArrowDown') panPx(0, -h * s)
                  else if (e.key === '+' || e.key === '=') zoomAt(0.7, w / 2, h / 2)
                  else if (e.key === '-') zoomAt(1 / 0.7, w / 2, h / 2)
                  else if (e.key === '0') setView(home)
                  else return
                  e.preventDefault()
                }}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <IconBtn label="Zoom in" onClick={() => zoomAt(0.5, size.w / 2, size.h / 2)} className="h-10 w-10 border border-d-border sm:h-8 sm:w-8"><Plus className="h-4 w-4" aria-hidden /></IconBtn>
              <IconBtn label="Zoom out" onClick={() => zoomAt(2, size.w / 2, size.h / 2)} className="h-10 w-10 border border-d-border sm:h-8 sm:w-8"><Minus className="h-4 w-4" aria-hidden /></IconBtn>
              <Btn size="sm" onClick={() => setView(home)}><RotateCcw className="h-3.5 w-3.5" aria-hidden />Reset view</Btn>
              <CopyBtn value={`${kind}${kind === 'julia' ? ` c=${c[0]}${c[1] < 0 ? '' : '+'}${c[1]}i` : ''} centre=${view.cx}${view.cy < 0 ? '' : '+'}${view.cy}i span=${view.span}`} label="Copy location" />
            </div>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-0.5 font-mono text-xs text-d-muted sm:grid-cols-2">
              <div>Centre: {fmt(view.cx)} {view.cy < 0 ? '-' : '+'} {fmt(Math.abs(view.cy))}i</div>
              <div>Zoom: {zoomOf(view) < 1000 ? zoomOf(view).toFixed(2) : zoomOf(view).toExponential(2)}x (width {fmt(view.span * size.w / size.h)})</div>
              <div className="sm:col-span-2">Pointer: {hover ? `${fmt(hover[0])} ${hover[1] < 0 ? '-' : '+'} ${fmt(Math.abs(hover[1]))}i` : 'move over the image'}</div>
            </dl>
            {view.span < 1e-4 && <Notice tone={view.span <= MIN_SPAN * 1.01 ? 'error' : 'info'}>{view.span <= MIN_SPAN * 1.01 ? 'Zoom limit reached: GPU numbers cannot go deeper.' : 'Close to the precision limit of GPU numbers; the image will turn blocky soon.'}</Notice>}
            <details className="text-sm">
              <summary className="cursor-pointer text-d-muted">Show working</summary>
              <p className="mt-2 text-d-muted">
                For each pixel (a complex number) the loop z becomes z squared plus c repeats. Mandelbrot: z starts at 0 and c is the pixel. Julia: z starts at the pixel and c is fixed.
                Burning Ship takes the absolute value of z{"'"}s parts first; Tricorn flips the sign of the imaginary part. A pixel is coloured by how many steps it takes for the size of z to pass a limit; black means it never did within the max iterations.
                Smooth colour uses n - log2(ln|z| / ln R) so bands blend. Newton colours each pixel by which cube root of 1 the Newton steps z - (z^3 - 1) / (3 z^2) settle on.
              </p>
            </details>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
