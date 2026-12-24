'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileCode2, Pause, Play, Square as StopIcon } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, Chip, CopyBtn, Notice, Section, Seg, Stat, TextArea, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { canvasToBlob, downloadBlob } from '@/lib/image/util'
import { Solver, nailPositions, sequenceText, toDarkness, toSvg, type Shape } from '@/lib/visual/stringart'

const WORK = 300
const OUT = 800
type Source = 'heart' | 'star' | 'gradient' | 'initials' | 'photo'
type Thread = 'black' | 'white'
interface Settings { source: Source; initials: string; nails: number; shape: Shape; threads: number; contrast: number; thread: Thread; opacity: number; width: number; board: number }
const DEFAULTS: Settings = { source: 'heart', initials: 'AB', nails: 200, shape: 'circle', threads: 1800, contrast: 1.4, thread: 'black', opacity: 0.35, width: 0.8, board: 50 }
const SOURCES: Source[] = ['heart', 'star', 'gradient', 'initials', 'photo']
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)

function restore(st?: Record<string, unknown>): Settings {
  const o = (st?.settings ?? {}) as Record<string, unknown>
  return {
    source: SOURCES.includes(o.source as Source) && o.source !== 'photo' ? (o.source as Source) : DEFAULTS.source,
    initials: typeof o.initials === 'string' ? o.initials.slice(0, 3) : DEFAULTS.initials,
    nails: Math.round(num(o.nails, DEFAULTS.nails, 100, 360)),
    shape: o.shape === 'square' ? 'square' : 'circle',
    threads: Math.round(num(o.threads, DEFAULTS.threads, 500, 4000)),
    contrast: num(o.contrast, DEFAULTS.contrast, 0.5, 3),
    thread: o.thread === 'white' ? 'white' : 'black',
    opacity: num(o.opacity, DEFAULTS.opacity, 0.1, 1),
    width: num(o.width, DEFAULTS.width, 0.3, 3),
    board: num(o.board, DEFAULTS.board, 10, 300),
  }
}

function heartPath(ctx: CanvasRenderingContext2D, s: number) {
  const c = s / 2
  const k = s / 100
  ctx.beginPath()
  ctx.moveTo(c, c + 34 * k)
  ctx.bezierCurveTo(c - 52 * k, c - 4 * k, c - 36 * k, c - 44 * k, c - 14 * k, c - 36 * k)
  ctx.bezierCurveTo(c - 6 * k, c - 33 * k, c - 1 * k, c - 27 * k, c, c - 22 * k)
  ctx.bezierCurveTo(c + 1 * k, c - 27 * k, c + 6 * k, c - 33 * k, c + 14 * k, c - 36 * k)
  ctx.bezierCurveTo(c + 36 * k, c - 44 * k, c + 52 * k, c - 4 * k, c, c + 34 * k)
  ctx.closePath()
}

/** Paint the chosen template or photo into a WORK x WORK canvas and return RGBA. */
function paintSource(cfg: Settings, photo: ImageBitmap | null): Uint8ClampedArray | null {
  const c = document.createElement('canvas')
  c.width = c.height = WORK
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const fg = cfg.thread === 'black' ? '#000' : '#fff'
  const bg = cfg.thread === 'black' ? '#fff' : '#000'
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, WORK, WORK)
  if (cfg.source === 'photo') {
    if (!photo) return null
    const side = Math.min(photo.width, photo.height)
    ctx.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, 0, 0, WORK, WORK)
  } else if (cfg.source === 'heart') {
    ctx.fillStyle = fg
    heartPath(ctx, WORK)
    ctx.fill()
  } else if (cfg.source === 'star') {
    ctx.fillStyle = fg
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2
      const r = (i % 2 ? 0.2 : 0.46) * WORK
      ctx.lineTo(WORK / 2 + Math.cos(a) * r, WORK / 2 + Math.sin(a) * r)
    }
    ctx.closePath()
    ctx.fill()
  } else if (cfg.source === 'gradient') {
    const g = ctx.createRadialGradient(WORK / 2, WORK / 2, 0, WORK / 2, WORK / 2, WORK / 2)
    g.addColorStop(0, fg)
    g.addColorStop(1, bg)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, WORK, WORK)
  } else {
    ctx.fillStyle = fg
    ctx.font = `800 ${WORK * (cfg.initials.length > 2 ? 0.42 : 0.55)}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(cfg.initials || 'A', WORK / 2, WORK / 2 + WORK * 0.03)
  }
  return ctx.getImageData(0, 0, WORK, WORK).data
}

export default function StringArt({ onOutput, initialState }: ToolProps) {
  const [s, setS] = useState<Settings>(() => restore(initialState))
  const [live, setLive] = useState(s)
  const [photo, setPhoto] = useState<ImageBitmap | null>(null)
  const [photoName, setPhotoName] = useState('')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [scale, setScale] = useState<1 | 2 | 4>(2)
  const [seq, setSeq] = useState<number[]>([0])
  const done = seq.length - 1
  const canvas = useRef<HTMLCanvasElement>(null)
  const solver = useRef<Solver | null>(null)
  const stop = useRef(false)
  const patch = (p: Partial<Settings>) => setS((c) => ({ ...c, ...p }))

  useEffect(() => {
    const t = setTimeout(() => setLive(s), 350)
    return () => clearTimeout(t)
  }, [s])
  useEffect(() => { onOutput({ settings: s }, {}) }, [s, onOutput])
  useEffect(() => () => photo?.close(), [photo])

  const pos = useMemo(() => nailPositions(live.nails, live.shape, OUT), [live.nails, live.shape])

  /** Paint threads 1..upTo on top of whatever the canvas holds (from index `from`). */
  const drawRange = (ctx: CanvasRenderingContext2D, seq: number[], from: number, upTo: number, cfg: Settings, scaleK = 1, p = pos) => {
    ctx.strokeStyle = cfg.thread === 'black' ? '#000' : '#fff'
    ctx.globalAlpha = cfg.opacity
    ctx.lineWidth = cfg.width * scaleK
    ctx.lineCap = 'round'
    ctx.beginPath()
    for (let i = Math.max(1, from); i <= upTo && i < seq.length; i++) {
      const a = p[seq[i - 1]]
      const b = p[seq[i]]
      ctx.moveTo(a.x * scaleK, a.y * scaleK)
      ctx.lineTo(b.x * scaleK, b.y * scaleK)
    }
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  const clearCanvas = (ctx: CanvasRenderingContext2D, cfg: Settings, w = OUT) => {
    ctx.fillStyle = cfg.thread === 'black' ? '#fff' : '#000'
    ctx.fillRect(0, 0, w, w)
  }

  // Solve in time-boxed chunks; preview grows as threads are placed.
  useEffect(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const rgba = paintSource(live, photo)
    let raf = 0
    stop.current = false
    if (!rgba) {
      raf = requestAnimationFrame(() => { setBusy(false); clearCanvas(ctx, live) })
      return () => cancelAnimationFrame(raf)
    }
    const target = toDarkness(rgba, WORK, { invert: live.thread === 'white', contrast: live.contrast, shape: live.shape })
    const sv = new Solver(target, WORK, live.nails, live.shape, 0.16)
    solver.current = sv
    clearCanvas(ctx, live)
    let drawn = 0
    const run = () => {
      const t0 = performance.now()
      let more = true
      while (sv.sequence.length - 1 < live.threads && performance.now() - t0 < 12) {
        if (!sv.step()) { more = false; break }
      }
      drawRange(ctx, sv.sequence, drawn + 1, sv.sequence.length - 1, live)
      drawn = sv.sequence.length - 1
      setProgress(drawn / live.threads)
      setSeq(sv.sequence.slice())
      if (more && drawn < live.threads && !stop.current) raf = requestAnimationFrame(run)
      else setBusy(false)
    }
    raf = requestAnimationFrame(() => { setBusy(true); setProgress(0); run() })
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.source, live.initials, live.nails, live.shape, live.threads, live.contrast, live.thread, photo])

  // Appearance-only changes redraw the finished sequence without re-solving.
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    const sv = solver.current
    if (!ctx || !sv || busy || playing) return
    clearCanvas(ctx, live)
    drawRange(ctx, sv.sequence, 1, sv.sequence.length - 1, live)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.opacity, live.width, busy])

  // Replay animation.
  useEffect(() => {
    if (!playing) return
    const ctx = canvas.current?.getContext('2d')
    const sv = solver.current
    if (!ctx || !sv) return
    const seq = sv.sequence
    clearCanvas(ctx, live)
    let i = 0
    let raf = 0
    const per = Math.max(2, Math.ceil(seq.length / 360))
    const tickFn = () => {
      const next = Math.min(seq.length - 1, i + per)
      drawRange(ctx, seq, i + 1, next, live)
      i = next
      if (i < seq.length - 1) raf = requestAnimationFrame(tickFn)
      else setPlaying(false)
    }
    raf = requestAnimationFrame(tickFn)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  const onPhoto = async (files: File[]) => {
    setError('')
    try {
      const bmp = await createImageBitmap(files[0], { imageOrientation: 'from-image' })
      if (bmp.width * bmp.height > 40e6) { bmp.close(); setError('That photo is over 40 megapixels. Resize it first.'); return }
      setPhoto(bmp)
      setPhotoName(files[0].name)
      patch({ source: 'photo' })
    } catch {
      setError('Could not read that image. Try a JPEG, PNG or WebP file.')
    }
  }

  const seqCsv = useMemo(() => sequenceText(seq, 'csv'), [seq])
  const seqTxt = useMemo(() => sequenceText(seq, 'txt'), [seq])
  const lengthM = useMemo(() => {
    let t = 0
    for (let i = 1; i < seq.length; i++) t += Math.hypot(pos[seq[i]].x - pos[seq[i - 1]].x, pos[seq[i]].y - pos[seq[i - 1]].y)
    return (t / OUT) * (s.board / 100)
  }, [seq, pos, s.board])

  const exportPng = async () => {
    const c = document.createElement('canvas')
    c.width = c.height = OUT * scale
    const ctx = c.getContext('2d')
    if (!ctx) return
    clearCanvas(ctx, live, c.width)
    drawRange(ctx, seq, 1, seq.length - 1, live, scale)
    const b = await canvasToBlob(c, 'image/png')
    if (b) downloadBlob(b, `string-art-${live.nails}nails-${c.width}px.png`)
  }

  return (
    <div className="flex h-full flex-col gap-3 overflow-auto p-4 sm:p-5">
      <p className="text-sm text-d-muted">
        Turns a photo or a template into a nail-and-thread plan: a greedy search picks the chord that darkens the picture most, step by step. It is a plain heuristic, so expect a soft, high-contrast look; it does not guarantee a likeness.
      </p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col items-center gap-2">
          <div className="relative w-full max-w-[min(100%,70vh)] overflow-hidden rounded-d border border-d-border" style={{ aspectRatio: '1 / 1' }}>
            <canvas ref={canvas} width={OUT} height={OUT} className="block h-full w-full" aria-label="String art preview" />
            {busy && <div className="absolute inset-x-0 bottom-0 h-1 bg-d-border"><div className="h-full bg-d-accent" style={{ width: `${progress * 100}%` }} /></div>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn size="sm" disabled={busy || seq.length < 2} onClick={() => setPlaying((p) => !p)}>
              {playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />} {playing ? 'Stop replay' : 'Replay'}
            </Btn>
            {busy && <Btn size="sm" variant="danger" onClick={() => { stop.current = true }}><StopIcon className="h-3.5 w-3.5" aria-hidden /> Stop here</Btn>}
            <span className="font-mono text-xs text-d-muted">{done} threads, {live.nails} nails</span>
          </div>
        </div>

        <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 lg:self-start">
          <Section title="Picture">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Template">
              {(['heart', 'star', 'gradient', 'initials'] as Source[]).map((k) => <Chip key={k} on={s.source === k} onClick={() => patch({ source: k })}>{k === 'gradient' ? 'glow' : k}</Chip>)}
              <Chip on={s.source === 'photo'} onClick={() => photo && patch({ source: 'photo' })} title={photo ? 'Use your photo' : 'Upload a photo first'}>photo</Chip>
            </div>
            {s.source === 'initials' && <TextInput aria-label="Initials" maxLength={3} value={s.initials} onChange={(e) => patch({ initials: e.target.value.toUpperCase() })} />}
            <FilePicker accept="image/*" onFiles={(f) => void onPhoto(f)} label="Choose a photo" hint={photoName ? photoName : 'Stays on your device.'} />
            {error && <Notice tone="error">{error}</Notice>}
          </Section>
          <Section title="Board">
            <Seg label="Board shape" value={s.shape} onChange={(v) => patch({ shape: v })} options={[{ value: 'circle', label: 'Circle' }, { value: 'square', label: 'Square' }]} />
            <NumberSlider showLabel label="Nails" value={s.nails} onChange={(v) => patch({ nails: Math.round(v) })} min={100} max={360} step={10} />
            <NumberSlider showLabel label="Threads" value={s.threads} onChange={(v) => patch({ threads: Math.round(v) })} min={500} max={4000} step={100} />
            <NumberSlider showLabel label="Contrast" value={s.contrast} onChange={(v) => patch({ contrast: v })} min={0.5} max={3} step={0.1} />
          </Section>
          <Section title="Thread look">
            <Seg label="Thread colour" value={s.thread} onChange={(v) => patch({ thread: v })} options={[{ value: 'black', label: 'Black on white' }, { value: 'white', label: 'White on black' }]} />
            <NumberSlider showLabel label="Thread opacity" value={s.opacity} onChange={(v) => patch({ opacity: v })} min={0.1} max={1} step={0.05} />
            <NumberSlider showLabel label="Thread width" value={s.width} onChange={(v) => patch({ width: v })} min={0.3} max={3} step={0.1} unit="px" />
          </Section>
          <Section title="Build plan and export">
            <NumberSlider showLabel label="Board width" value={s.board} onChange={(v) => patch({ board: v })} min={10} max={300} step={5} unit="cm" />
            <Stat label="Thread needed" value={`${lengthM.toFixed(0)} m`} note="Approximate, no slack" />
            <TextArea aria-label="Nail sequence" readOnly rows={4} mono value={busy ? 'Working...' : seqTxt} />
            <div className="flex flex-wrap gap-2">
              <CopyBtn value={seqTxt} label="Copy list" />
              <Btn size="sm" disabled={busy} onClick={() => downloadBlob(new Blob([seqCsv], { type: 'text/csv' }), 'string-art-sequence.csv')}>CSV</Btn>
              <Btn size="sm" disabled={busy} onClick={() => downloadBlob(new Blob([seqTxt], { type: 'text/plain' }), 'string-art-sequence.txt')}>TXT</Btn>
            </div>
            <Seg label="PNG scale" value={String(scale) as '1' | '2' | '4'} onChange={(v) => setScale(Number(v) as 1 | 2 | 4)} options={[{ value: '1', label: '1x' }, { value: '2', label: '2x' }, { value: '4', label: '4x' }]} />
            <div className="flex gap-2">
              <Btn variant="primary" disabled={busy} onClick={() => void exportPng()}><Download className="h-4 w-4" aria-hidden /> PNG</Btn>
              <Btn disabled={busy} onClick={() => downloadBlob(new Blob([toSvg(seq, pos, OUT, { thread: live.thread, opacity: live.opacity, width: live.width })], { type: 'image/svg+xml' }), 'string-art.svg')}><FileCode2 className="h-4 w-4" aria-hidden /> SVG</Btn>
            </div>
            <p className="text-xs text-d-muted">Nails are numbered clockwise from the top, starting at 1.</p>
          </Section>
        </div>
      </div>
    </div>
  )
}
