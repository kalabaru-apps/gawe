'use client'

/** Spirograph & Guilloche Studio. Curves and SVG come from @/lib/visual/spiro. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Play, Pause, Shuffle, Download, FileCode2, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Stage, Scroll, Column, Btn, Seg, Switch, Chip, Field, TextInput, Notice } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, canvasToBlob, formatBytes } from '@/lib/image/util'
import { DEFAULT_CONFIG, MAX_LAYERS, PRESETS, layoutPolylines, randomConfig, spiroSvg, tileOffsets, turns, type Layer, type Poly, type SpiroConfig } from '@/lib/visual/spiro'

const PREVIEW = 1000
const TILE_PREVIEW = 500
const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

function sanitize(raw: unknown): SpiroConfig | null {
  const c = raw as Partial<SpiroConfig> | undefined
  if (!c || !Array.isArray(c.layers) || !c.layers.length) return null
  const layers = c.layers.slice(0, MAX_LAYERS).map((l: Partial<Layer>): Layer => ({
    kind: l.kind === 'epi' ? 'epi' : 'hypo', R: n(l.R, 90), r: Math.max(1, n(l.r, 30)), d: n(l.d, 50), scale: n(l.scale, 1), rot: n(l.rot, 0),
    color: typeof l.color === 'string' && /^#[0-9a-f]{6}$/i.test(l.color) ? l.color : '#f4a261', width: n(l.width, 1.4), opacity: n(l.opacity, 0.9),
  }))
  return {
    mode: c.mode === 'guilloche' ? 'guilloche' : 'spiro', phase: n(c.phase, 12), tile: !!c.tile, tileFill: n(c.tileFill, 0.8),
    bg: typeof c.bg === 'string' && /^#[0-9a-f]{6}$/i.test(c.bg) ? c.bg : '#0f1020', layers,
  }
}

function paint(ctx: CanvasRenderingContext2D, size: number, cfg: SpiroConfig, polys: Poly[], p: number) {
  ctx.fillStyle = cfg.bg
  ctx.fillRect(0, 0, size, size)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.save()
  if (cfg.tile) { ctx.beginPath(); ctx.rect(0, 0, size, size); ctx.clip() }
  const k = size / 1000
  for (const [ox, oy] of cfg.tile ? tileOffsets(size) : [[0, 0]]) {
    ctx.save()
    ctx.translate(ox, oy)
    for (const poly of polys) {
      const l = cfg.layers[poly.layer], pts = poly.pts, cnt = Math.max(2, Math.floor((pts.length / 2) * p))
      ctx.beginPath()
      ctx.moveTo(pts[0], pts[1])
      for (let i = 1; i < cnt; i++) ctx.lineTo(pts[i * 2], pts[i * 2 + 1])
      if (p >= 1) ctx.closePath()
      ctx.strokeStyle = l.color
      ctx.globalAlpha = l.opacity
      ctx.lineWidth = l.width * k
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.restore()
}

export default function SpirographStudio({ onOutput, initialState }: ToolProps) {
  const [cfg, setCfg] = useState<SpiroConfig>(() => sanitize(initialState?.cfg) ?? DEFAULT_CONFIG)
  const [seed, setSeed] = useState(() => n(initialState?.seed, 7))
  const [sel, setSel] = useState(0)
  const [playing, setPlaying] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [speed, setSpeed] = useState<'0.5' | '1' | '2'>('1')
  const [scale, setScale] = useState<'1' | '2' | '4'>('2')
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const prog = useRef(0)

  const layer = cfg.layers[Math.min(sel, cfg.layers.length - 1)]
  const li = Math.min(sel, cfg.layers.length - 1)
  const setLayer = (patch: Partial<Layer>) => setCfg((c) => ({ ...c, layers: c.layers.map((l, i) => (i === li ? { ...l, ...patch } : l)) }))
  const patch = (p: Partial<SpiroConfig>) => setCfg((c) => ({ ...c, ...p }))

  const polys = useMemo(() => layoutPolylines(cfg, cfg.tile ? TILE_PREVIEW : PREVIEW), [cfg])

  const draw = useCallback((p: number) => {
    const c = canvas.current, ctx = c?.getContext('2d')
    if (!c || !ctx) return
    if (cfg.tile) {
      const t = document.createElement('canvas')
      t.width = t.height = TILE_PREVIEW
      paint(t.getContext('2d')!, TILE_PREVIEW, cfg, polys, p)
      for (const [x, y] of [[0, 0], [TILE_PREVIEW, 0], [0, TILE_PREVIEW], [TILE_PREVIEW, TILE_PREVIEW]]) ctx.drawImage(t, x, y)
    } else paint(ctx, PREVIEW, cfg, polys, p)
  }, [cfg, polys])

  useEffect(() => {
    if (!playing) { prog.current = 1; draw(1); return }
    let raf = 0, last = performance.now()
    const loop = (now: number) => {
      prog.current += ((now - last) / 7000) * Number(speed)
      last = now
      if (prog.current > 1.25) prog.current = 0
      draw(Math.min(1, prog.current))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, draw])

  useEffect(() => { onOutput({ cfg, seed }, { layers: cfg.layers.length, mode: cfg.mode }) }, [cfg, seed, onOutput])

  const total = polys.reduce((s, p) => s + p.pts.length / 2, 0)
  const size = cfg.tile ? 1024 : 1000

  const exportSvg = () => { setErr(''); downloadBlob(new Blob([spiroSvg(cfg, size)], { type: 'image/svg+xml' }), cfg.tile ? 'spirograph-tile.svg' : 'spirograph.svg') }
  const exportPng = async () => {
    setErr(''); setInfo('')
    try {
      const px = (cfg.tile ? 512 : 1000) * Number(scale), c = document.createElement('canvas')
      c.width = c.height = px
      paint(c.getContext('2d')!, px, cfg, layoutPolylines(cfg, px), 1)
      const blob = await canvasToBlob(c, 'image/png')
      if (!blob) throw new Error('encode')
      downloadBlob(blob, cfg.tile ? 'spirograph-tile.png' : 'spirograph.png')
      setInfo(`${px} x ${px} px, ${formatBytes(blob.size)}`)
    } catch { setErr('Could not create the PNG. Try a smaller size.') }
  }
  const randomize = () => { const s = Math.floor(Math.random() * 1e6); setSeed(s); setCfg(randomConfig(s)); setSel(0) }

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header>
            <h1 className="font-serif text-3xl font-semibold">Spirograph &amp; Guilloche Studio</h1>
            <p className="mt-1 text-sm text-d-muted">Stack up to six spirograph curves, add a guilloche partner, or make a tile that repeats without seams. It draws curves only, it does not trace images.</p>
          </header>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Btn size="sm" variant="primary" onClick={() => setPlaying((v) => !v)}>{playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}{playing ? 'Pause' : 'Play drawing'}</Btn>
                <Seg label="Speed" value={speed} onChange={setSpeed} options={[{ value: '0.5', label: '0.5x' }, { value: '1', label: '1x' }, { value: '2', label: '2x' }]} />
                <span className="ml-auto text-xs text-d-muted">{total.toLocaleString()} points{layer ? `, layer ${li + 1} closes after ${turns(layer.R, layer.r)} turns` : ''}</span>
              </div>
              <canvas ref={canvas} width={PREVIEW} height={PREVIEW} role="img" aria-label="Spirograph preview" className="aspect-square w-full max-w-[44rem] self-center rounded-d border border-d-border" />
              {cfg.tile && <p className="text-xs text-d-muted">Preview shows the tile repeated 2 x 2. The export is a single tile.</p>}
            </div>
            <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4" aria-label="Options">
              <div>
                <p className="mb-2 text-sm font-semibold">Presets</p>
                <div className="flex flex-wrap gap-1.5">
                  {PRESETS.map((p) => <Chip key={p.name} on={false} onClick={() => { setCfg(p.cfg); setSel(0) }}>{p.name}</Chip>)}
                </div>
                <div className="mt-2 flex items-end gap-2">
                  <Field id="spi-seed" label="Seed" className="w-28"><TextInput id="spi-seed" type="number" value={seed} onChange={(e) => { const s = Math.floor(Number(e.target.value) || 0); setSeed(s); setCfg(randomConfig(s)); setSel(0) }} mono /></Field>
                  <Btn size="sm" onClick={randomize}><Shuffle className="h-3.5 w-3.5" aria-hidden />Randomise</Btn>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Mode</p>
                <Seg label="Mode" value={cfg.mode} onChange={(mode) => patch({ mode })} options={[{ value: 'spiro', label: 'Spirograph' }, { value: 'guilloche', label: 'Guilloche' }]} />
                {cfg.mode === 'guilloche' && <NumberSlider label="Rosette phase" value={cfg.phase} onChange={(phase) => patch({ phase })} min={1} max={90} unit="deg" showLabel />}
                <Switch checked={cfg.tile} onChange={(tile) => patch({ tile })} label="Seamless tile" />
                {cfg.tile && <NumberSlider label="Tile fill" value={cfg.tileFill} onChange={(tileFill) => patch({ tileFill })} min={0.3} max={1.4} step={0.05} showLabel />}
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between"><p className="text-sm font-semibold">Layers</p>
                  <div className="flex gap-1">
                    <Btn size="sm" variant="quiet" disabled={cfg.layers.length >= MAX_LAYERS} onClick={() => { setCfg((c) => ({ ...c, layers: [...c.layers, { ...c.layers[c.layers.length - 1], scale: Math.max(0.2, c.layers[c.layers.length - 1].scale * 0.75), color: '#48dbfb' }] })); setSel(cfg.layers.length) }}><Plus className="h-3.5 w-3.5" aria-hidden />Add</Btn>
                    <Btn size="sm" variant="quiet" disabled={cfg.layers.length <= 1} onClick={() => { setCfg((c) => ({ ...c, layers: c.layers.filter((_, i) => i !== li) })); setSel(0) }}><Trash2 className="h-3.5 w-3.5" aria-hidden />Remove</Btn>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">{cfg.layers.map((l, i) => <Chip key={i} on={i === li} onClick={() => setSel(i)}><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: l.color }} />Layer {i + 1}</Chip>)}</div>
                <Seg label="Curve type" value={layer.kind} onChange={(kind) => setLayer({ kind })} options={[{ value: 'hypo', label: 'Inside (hypo)' }, { value: 'epi', label: 'Outside (epi)' }]} />
                <NumberSlider label="Big circle R" value={layer.R} onChange={(R) => setLayer({ R })} min={10} max={200} showLabel />
                <NumberSlider label="Small circle r" value={layer.r} onChange={(r) => setLayer({ r })} min={1} max={150} showLabel />
                <NumberSlider label="Pen offset d" value={layer.d} onChange={(d) => setLayer({ d })} min={0} max={200} showLabel />
                <NumberSlider label="Size" value={layer.scale} onChange={(scale) => setLayer({ scale })} min={0.1} max={1} step={0.05} showLabel />
                <NumberSlider label="Rotation" value={layer.rot} onChange={(rot) => setLayer({ rot })} min={0} max={360} unit="deg" showLabel />
                <NumberSlider label="Line width" value={layer.width} onChange={(width) => setLayer({ width })} min={0.3} max={8} step={0.1} showLabel />
                <NumberSlider label="Opacity" value={layer.opacity} onChange={(opacity) => setLayer({ opacity })} min={0.1} max={1} step={0.05} showLabel />
                <div className="flex items-center gap-3 text-sm">
                  <label className="flex items-center gap-2">Line colour<input type="color" value={layer.color} onChange={(e) => setLayer({ color: e.target.value })} className="h-9 w-12 cursor-pointer rounded-d border border-d-border bg-transparent p-1" /></label>
                  <label className="flex items-center gap-2">Background<input type="color" value={cfg.bg} onChange={(e) => patch({ bg: e.target.value })} className="h-9 w-12 cursor-pointer rounded-d border border-d-border bg-transparent p-1" /></label>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Export</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Seg label="PNG size" value={scale} onChange={setScale} options={[{ value: '1', label: '1x' }, { value: '2', label: '2x' }, { value: '4', label: '4x' }]} />
                  <span className="text-xs text-d-muted">{(cfg.tile ? 512 : 1000) * Number(scale)} px</span>
                </div>
                <div className="flex gap-2"><Btn variant="primary" onClick={exportPng}><Download className="h-4 w-4" aria-hidden />PNG</Btn><Btn onClick={exportSvg}><FileCode2 className="h-4 w-4" aria-hidden />SVG</Btn></div>
                {info && <p className="text-xs text-d-muted">{info}</p>}
                {err && <Notice tone="error">{err}</Notice>}
              </div>
            </aside>
          </div>
        </Column>
      </Scroll>
    </Stage>
  )
}
