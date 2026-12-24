'use client'

/** Lottie Player & Palette Tinter. lottie-web light build is loaded on demand. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Pause, Play, RotateCcw, Download, Images, FileJson } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Btn, Chip, Field, Notice, Section, Seg, Select, TextArea, TextInput } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob, tick, formatBytes, baseName } from '@/lib/image/util'
import { zipBlobs } from '@/lib/zip'
import { SAMPLE_LOTTIE, extractColors, frameList, lottieInfo, normHex, parseLottie, replaceColor, type LottieData } from '@/lib/visual/lottie'

type Renderer = 'svg' | 'canvas'
type Bg = 'checker' | 'light' | 'dark'
type ExBg = 'transparent' | 'white' | 'black'
interface Anim {
  destroy(): void; play(): void; pause(): void
  goToAndStop(v: number, isFrame?: boolean): void; goToAndPlay(v: number, isFrame?: boolean): void
  setSpeed(n: number): void; setLoop(b: boolean): void
  addEventListener(n: string, cb: () => void): void
  currentFrame: number
}

const MAX_FILE = 25 * 1024 * 1024
const MAX_FRAMES = 300
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
const bgStyle = (b: Bg): React.CSSProperties =>
  b === 'checker' ? { background: 'repeating-conic-gradient(#8885 0% 25%, transparent 0% 50%) 0 0 / 16px 16px' } : { background: b === 'light' ? '#ffffff' : '#111111' }

async function loadLottie(renderer: Renderer) {
  const m = renderer === 'svg' ? await import('lottie-web/build/player/lottie_light') : await import('lottie-web/build/player/lottie_light_canvas')
  return m.default as unknown as { loadAnimation(cfg: Record<string, unknown>): Anim }
}

/** Render frames offscreen with the SVG renderer and rasterise each one. Preview and export share the same drawing. */
async function renderFrames(data: LottieData, frames: number[], scale: number, bg: ExBg, onProgress?: (done: number) => void): Promise<Blob[]> {
  const W = Math.max(1, Math.round(data.w * scale)), H = Math.max(1, Math.round(data.h * scale))
  const lottie = await loadLottie('svg')
  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-99999px;top:0;width:${W}px;height:${H}px;pointer-events:none`
  document.body.appendChild(host)
  const anim = lottie.loadAnimation({ container: host, renderer: 'svg', loop: false, autoplay: false, animationData: clone(data) })
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available in this browser.')
  const blobs: Blob[] = []
  try {
    for (let i = 0; i < frames.length; i++) {
      anim.goToAndStop(frames[i], true)
      const svg = host.querySelector('svg')
      if (!svg) throw new Error('The animation did not render.')
      const c = svg.cloneNode(true) as SVGSVGElement
      c.setAttribute('width', String(W)); c.setAttribute('height', String(H)); c.removeAttribute('style')
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(c)], { type: 'image/svg+xml' }))
      try {
        const img = new Image()
        img.src = url
        await img.decode()
        ctx.clearRect(0, 0, W, H)
        if (bg !== 'transparent') { ctx.fillStyle = bg === 'white' ? '#fff' : '#000'; ctx.fillRect(0, 0, W, H) }
        ctx.drawImage(img, 0, 0, W, H)
      } finally { URL.revokeObjectURL(url) }
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
      if (!blob) throw new Error('Could not encode a PNG frame.')
      blobs.push(blob)
      onProgress?.(i + 1)
      if (i % 4 === 3) await tick()
    }
  } finally { anim.destroy(); host.remove() }
  return blobs
}

export default function LottiePlayer({ onOutput, initialState }: ToolProps) {
  const s = (initialState ?? {}) as Record<string, unknown>
  const pick = <T extends string>(v: unknown, ok: T[], d: T): T => (ok.includes(v as T) ? (v as T) : d)
  const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)

  const [orig, setOrig] = useState<LottieData>(SAMPLE_LOTTIE)
  const [data, setData] = useState<LottieData>(SAMPLE_LOTTIE)
  const [name, setName] = useState('sample')
  const [error, setError] = useState('')
  const [paste, setPaste] = useState('')
  const [renderer, setRenderer] = useState<Renderer>(pick<Renderer>(s.renderer, ['svg', 'canvas'], 'svg'))
  const [bg, setBg] = useState<Bg>(pick<Bg>(s.bg, ['checker', 'light', 'dark'], 'checker'))
  const [loop, setLoop] = useState(s.loop !== false)
  const [speed, setSpeed] = useState(num(s.speed, 1, 0.1, 4))
  const [frame, setFrame] = useState(0)
  const [userPlay, setUserPlay] = useState<boolean | null>(null)
  const [sel, setSel] = useState('')
  const [exFps, setExFps] = useState(String(num(s.exFps, 0, 0, 120)))
  const [exScale, setExScale] = useState(String(num(s.exScale, 1, 0.25, 4)))
  const [exBg, setExBg] = useState<ExBg>(pick<ExBg>(s.exBg, ['transparent', 'white', 'black'], 'transparent'))
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  const host = useRef<HTMLDivElement>(null)
  const animRef = useRef<Anim | null>(null)
  const frameRef = useRef(0)
  const playingRef = useRef(false)
  const loopRef = useRef(loop)
  const speedRef = useRef(speed)

  const info = useMemo(() => lottieInfo(data), [data])
  const total = Math.max(1, Math.round(info.frames))
  const colors = useMemo(() => extractColors(data), [data])
  const selected = colors.some((c) => c.hex === sel) ? sel : colors[0]?.hex ?? ''
  const edited = data !== orig

  const reduce = useSyncExternalStore(
    (cb) => { const m = window.matchMedia('(prefers-reduced-motion: reduce)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  )
  // start paused when the user prefers reduced motion
  const playing = userPlay ?? !reduce
  useEffect(() => { playingRef.current = playing }, [playing])

  // (re)create the player whenever the model or renderer changes; the playhead is kept
  useEffect(() => {
    let dead = false
    let anim: Anim | null = null
    ;(async () => {
      try {
        const lottie = await loadLottie(renderer)
        if (dead || !host.current) return
        host.current.replaceChildren()
        anim = lottie.loadAnimation({ container: host.current, renderer, loop: loopRef.current, autoplay: false, animationData: clone(data), rendererSettings: { preserveAspectRatio: 'xMidYMid meet' } })
        animRef.current = anim
        const a = anim
        const restore = () => {
          if (dead) return
          a.setSpeed(speedRef.current)
          if (playingRef.current) a.goToAndPlay(frameRef.current, true)
          else a.goToAndStop(frameRef.current, true)
        }
        a.addEventListener('enterFrame', () => { frameRef.current = a.currentFrame; setFrame(a.currentFrame) })
        a.addEventListener('complete', () => { if (!loopRef.current) { playingRef.current = false; setUserPlay(false) } })
        a.addEventListener('DOMLoaded', restore)
        restore()
      } catch {
        setError('Could not start the player in this browser.')
      }
    })()
    return () => { dead = true; anim?.destroy(); if (animRef.current === anim) animRef.current = null }
  }, [data, renderer])

  useEffect(() => {
    loopRef.current = loop; speedRef.current = speed
    animRef.current?.setSpeed(speed); animRef.current?.setLoop(loop)
  }, [loop, speed])

  useEffect(() => {
    onOutput({ renderer, bg, loop, speed, exFps: Number(exFps), exScale: Number(exScale), exBg }, { name, frames: info.frames })
  }, [renderer, bg, loop, speed, exFps, exScale, exBg, name, info.frames]) // eslint-disable-line react-hooks/exhaustive-deps

  const load = (text: string, label: string) => {
    const v = parseLottie(text)
    if (!v.ok) { setError(v.error); return }
    setError(''); setNotice(null)
    frameRef.current = 0; setFrame(0)
    setOrig(v.data); setData(v.data); setName(label)
  }
  const onFile = async (files: File[]) => {
    const f = files[0]
    if (f.size > MAX_FILE) { setError('This file is larger than 25 MB. Use a smaller Lottie JSON.'); return }
    try { load(await f.text(), baseName(f.name)) } catch { setError('Could not read that file.') }
  }

  const setPlay = (p: boolean) => {
    playingRef.current = p
    setUserPlay(p)
    const a = animRef.current
    if (!a) return
    if (p) { if (!loopRef.current && frameRef.current >= total - 1) frameRef.current = 0; a.goToAndPlay(frameRef.current, true) } else a.pause()
  }
  const scrub = (v: number) => {
    playingRef.current = false; setUserPlay(false)
    frameRef.current = v; setFrame(v)
    animRef.current?.goToAndStop(v, true)
  }
  const recolor = (hex: string) => { if (selected) { setData((d) => replaceColor(d, selected, hex)); setSel(hex) } }

  const exportFps = Number(exFps) || info.fps
  const frames = useMemo(() => frameList(total, info.fps, exportFps, MAX_FRAMES), [total, info.fps, exportFps])
  const sc = Number(exScale)
  const outW = Math.round(info.w * sc), outH = Math.round(info.h * sc)
  const tooBig = outW * outH > 16_000_000

  const run = async (label: string, fn: () => Promise<void>) => {
    setNotice(null); setBusy(label)
    try { await fn() } catch (e) { setNotice({ tone: 'error', text: e instanceof Error ? e.message : 'Export failed.' }) } finally { setBusy('') }
  }
  const dlJson = () => downloadBlob(new Blob([JSON.stringify(data)], { type: 'application/json' }), `${name}${edited ? '-recolored' : ''}.json`)
  const dlFrame = () => run('Rendering frame', async () => {
    const f = Math.min(total - 1, Math.max(0, Math.round(frameRef.current)))
    const [b] = await renderFrames(data, [f], sc, exBg)
    downloadBlob(b, `${name}-frame-${String(f).padStart(4, '0')}.png`)
  })
  const dlSeq = () => run('Rendering 0%', async () => {
    const blobs = await renderFrames(data, frames, sc, exBg, (n) => setBusy(`Rendering ${Math.round((n / frames.length) * 100)}%`))
    const zip = await zipBlobs(blobs.map((blob, i) => ({ name: `${name}-${String(i + 1).padStart(4, '0')}.png`, blob })))
    downloadBlob(zip, `${name}-frames.zip`)
    setNotice({ tone: 'ok', text: `${blobs.length} frames, ${outW} x ${outH}px, ${formatBytes(zip.size)}.` })
  })

  return (
    <div className="h-full overflow-auto p-4 sm:p-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <header>
          <h1 className="font-serif text-2xl font-semibold">Lottie Player &amp; Palette Tinter</h1>
          <p className="mt-1 text-sm text-d-muted">Play a Lottie JSON animation, recolour its fills and strokes, and export JSON, a PNG frame or a PNG sequence. It does not read .lottie archives, edit shapes or render expressions beyond what lottie-web supports.</p>
        </header>

        <div className="grid gap-3 sm:grid-cols-2">
          <FilePicker accept=".json,application/json" onFiles={onFile} label="Open a Lottie .json file" hint="Drop here or click to choose. Stays on your device." />
          <details className="rounded-d border border-d-border bg-d-raised px-3 py-2">
            <summary className="cursor-pointer text-sm font-semibold">Paste JSON instead</summary>
            <div className="mt-2 flex flex-col gap-2">
              <TextArea aria-label="Lottie JSON" mono rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder='{"v":"5.7.0","fr":30, ...}' />
              <div><Btn size="sm" disabled={!paste.trim()} onClick={() => load(paste, 'pasted')}>Load pasted JSON</Btn></div>
            </div>
          </details>
        </div>
        {error && <Notice tone="error">{error}</Notice>}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex justify-center rounded-d border border-d-border p-2" style={bgStyle(bg)}>
              <div ref={host} role="img" aria-label={`Animation preview: ${name}`} className="w-full" style={{ aspectRatio: `${info.w} / ${info.h}`, maxHeight: '65vh' }} />
            </div>
            <div className="flex items-center gap-3 rounded-d border border-d-border bg-d-raised px-3 py-2">
              <Btn size="sm" variant="primary" onClick={() => setPlay(!playing)} aria-label={playing ? 'Pause' : 'Play'}>
                {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
                {playing ? 'Pause' : 'Play'}
              </Btn>
              <input type="range" aria-label="Scrub animation" min={0} max={total - 1} step={1} value={Math.min(total - 1, Math.round(frame))} onChange={(e) => scrub(Number(e.target.value))} className="h-11 min-w-0 flex-1 accent-d-accent touch-pan-y" />
              <span className="shrink-0 font-mono text-xs tabular-nums text-d-muted" aria-live="off">{Math.round(frame)} / {total - 1}</span>
            </div>
          </div>

          <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4">
            <Section title="Info">
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                {([['Size', `${info.w} x ${info.h}`], ['Frame rate', `${info.fps} fps`], ['Duration', `${info.seconds.toFixed(2)} s`], ['Frames', String(info.frames)], ['Layers', String(info.layers)], ['Assets', String(info.assets)]] as const).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2"><dt className="text-d-muted">{k}</dt><dd className="font-mono tabular-nums">{v}</dd></div>
                ))}
              </dl>
            </Section>

            <Section title="Playback">
              <NumberSlider label="Speed" value={speed} onChange={setSpeed} min={0.1} max={4} step={0.1} unit="x" showLabel />
              <div className="flex flex-wrap items-center gap-2">
                <Chip on={loop} onClick={() => setLoop(!loop)}>Loop</Chip>
                <Seg label="Renderer" value={renderer} onChange={setRenderer} options={[{ value: 'svg', label: 'SVG' }, { value: 'canvas', label: 'Canvas' }]} />
              </div>
              <Seg label="Preview background" value={bg} onChange={setBg} options={[{ value: 'checker', label: 'Checker' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
            </Section>

            <Section title="Palette" actions={edited ? <Btn size="sm" variant="quiet" onClick={() => { setData(orig); setSel('') }}><RotateCcw className="h-3.5 w-3.5" aria-hidden />Reset</Btn> : undefined}>
              {colors.length === 0 ? <p className="text-xs text-d-muted">No solid fill or stroke colours found. Gradients are not editable here.</p> : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {colors.map((c) => (
                      <button key={c.hex} type="button" aria-pressed={c.hex === selected} aria-label={`Colour ${c.hex}, used ${c.count} times`} title={c.hex} onClick={() => setSel(c.hex)}
                        className={`h-11 w-11 cursor-pointer rounded-d border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent sm:h-8 sm:w-8 ${c.hex === selected ? 'border-d-ink ring-2 ring-d-accent' : 'border-d-border'}`}
                        style={{ background: c.hex }} />
                    ))}
                  </div>
                  <div className="flex items-end gap-2">
                    <input type="color" aria-label={`Replace ${selected}`} value={selected} onChange={(e) => recolor(e.target.value)} className="h-11 w-12 shrink-0 cursor-pointer rounded-d border border-d-border bg-transparent p-1 sm:h-9" />
                    <Field id="lp-hex" label="Hex" className="min-w-0 flex-1">
                      <TextInput id="lp-hex" mono key={selected} defaultValue={selected} onChange={(e) => { const h = normHex(e.target.value); if (h) recolor(h) }} />
                    </Field>
                  </div>
                </>
              )}
            </Section>

            <Section title="Export">
              <div className="grid grid-cols-2 gap-2">
                <Field id="lp-fps" label="Sequence fps">
                  <Select id="lp-fps" value={exFps} onChange={(e) => setExFps(e.target.value)}>
                    <option value="0">Source ({info.fps})</option>
                    {[10, 12, 15, 24, 30, 60].map((f) => <option key={f} value={f}>{f}</option>)}
                  </Select>
                </Field>
                <Field id="lp-scale" label="PNG size">
                  <Select id="lp-scale" value={exScale} onChange={(e) => setExScale(e.target.value)}>
                    {[0.5, 1, 2, 4].map((f) => <option key={f} value={f}>{f}x</option>)}
                  </Select>
                </Field>
              </div>
              <Seg label="PNG background" value={exBg} onChange={setExBg} options={[{ value: 'transparent', label: 'Clear' }, { value: 'white', label: 'White' }, { value: 'black', label: 'Black' }]} />
              <p className="text-xs text-d-muted">{outW} x {outH}px. Sequence: {frames.length} frames{frames.length === MAX_FRAMES ? ' (capped at 300)' : ''}.</p>
              {tooBig && <Notice tone="error">PNG export is too large. Pick a smaller size.</Notice>}
              <div className="flex flex-col gap-2">
                <Btn onClick={dlJson}><FileJson className="h-4 w-4" aria-hidden />Download JSON{edited ? ' (recoloured)' : ''}</Btn>
                <Btn disabled={!!busy || tooBig} onClick={dlFrame}><Download className="h-4 w-4" aria-hidden />Current frame PNG</Btn>
                <Btn variant="primary" disabled={!!busy || tooBig} onClick={dlSeq}><Images className="h-4 w-4" aria-hidden />{busy.startsWith('Rendering') && busy !== 'Rendering frame' ? busy : 'PNG sequence ZIP'}</Btn>
              </div>
              {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
            </Section>
          </aside>
        </div>
      </div>
    </div>
  )
}
