'use client'
/* eslint-disable @next/next/no-img-element */

/** SVG Waves, Peaks & Blobs: seeded generators with copy/download SVG, PNG and CSS background output. */
import { useEffect, useMemo, useState } from 'react'
import { Dices, Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Btn, CopyBtn, Notice, Seg, Switch, TextInput } from '@/components/domain'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { downloadBlob } from '@/lib/image/util'
import { rasterSvg, svgDataUri } from '@/lib/visual/svgraster'
import { W, blobPath, blobSvg, layerOpacities, shapePath, svgToCssBackground, wavePath, waveSvg, type Fill, type Shape } from '@/lib/visual/waves'

type Tab = 'wave' | 'shape' | 'blob'
const heading = 'font-display text-xs font-semibold uppercase tracking-wide text-d-muted'
const colorIn = 'h-9 w-11 cursor-pointer rounded-d border border-d-border bg-transparent p-0.5'
const num = (v: unknown, d: number, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d)

export default function WaveBlobGenerator({ onOutput, initialState }: ToolProps) {
  const s = initialState ?? {}
  const [tab, setTab] = useState<Tab>(s.tab === 'shape' || s.tab === 'blob' ? s.tab : 'wave')
  const [layers, setLayers] = useState(num(s.layers, 3, 1, 5))
  const [height, setHeight] = useState(num(s.height, 240, 80, 500))
  const [amp, setAmp] = useState(num(s.amp, 60, 5, 250))
  const [freq, setFreq] = useState(num(s.freq, 3, 1, 10))
  const [smooth, setSmooth] = useState(num(s.smooth, 0.8, 0, 1))
  const [flip, setFlip] = useState(s.flip === true)
  const [gradient, setGradient] = useState(s.gradient !== false)
  const [a, setA] = useState(hex(s.a, '#6366f1'))
  const [b, setB] = useState(hex(s.b, '#ec4899'))
  const [angle, setAngle] = useState(num(s.angle, 90, 0, 360))
  const [seed, setSeed] = useState(num(s.seed, 7, 0, 999999))
  const [kind, setKind] = useState<Shape>(s.kind === 'zigzag' || s.kind === 'steps' ? s.kind : 'peaks')
  const [count, setCount] = useState(num(s.count, 8, 2, 40))
  const [points, setPoints] = useState(num(s.points, 7, 3, 12))
  const [rand, setRand] = useState(num(s.rand, 0.6, 0, 1))
  const [size, setSize] = useState(num(s.size, 400, 100, 800))
  const [scale, setScale] = useState<'1' | '2'>(s.scale === '1' ? '1' : '2')
  const [error, setError] = useState('')

  useEffect(() => {
    onOutput({ tab, layers, height, amp, freq, smooth, flip, gradient, a, b, angle, seed, kind, count, points, rand, size, scale }, {})
  }, [tab, layers, height, amp, freq, smooth, flip, gradient, a, b, angle, seed, kind, count, points, rand, size, scale, onOutput])

  const fill: Fill = { a, b, gradient, angle }
  const { svg, w, h } = useMemo(() => {
    if (tab === 'blob') return { svg: blobSvg(blobPath(points, rand, seed, size), size, fill), w: size, h: size }
    if (tab === 'shape') return { svg: waveSvg([{ d: shapePath(kind, height, count, Math.min(amp, height - 10), seed), opacity: 1 }], height, fill, flip), w: W, h: height }
    const ops = layerOpacities(layers)
    const paths = ops.map((opacity, i) => ({ d: wavePath({ height, amplitude: amp, frequency: freq, smoothness: smooth, seed, flip: false, layer: i, layers }), opacity }))
    return { svg: waveSvg(paths, height, fill, flip), w: W, h: height }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, layers, height, amp, freq, smooth, flip, gradient, a, b, angle, seed, kind, count, points, rand, size])

  const css = useMemo(() => svgToCssBackground(svg), [svg])
  const dl = (ext: string) => `${tab === 'blob' ? 'blob' : tab === 'shape' ? kind : 'wave'}-${seed}.${ext}`
  const png = async () => {
    setError('')
    try { downloadBlob(await rasterSvg(svg, w * Number(scale), h * Number(scale)), dl('png')) }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not make the PNG') }
  }
  const randomize = () => setSeed(Math.floor(Math.random() * 999999))

  return (
    <Scroll>
      <Column width="xl" className="gap-4">
        <header>
          <h1 className="font-serif text-2xl font-semibold">SVG Waves, Peaks &amp; Blobs</h1>
          <p className="mt-1 text-sm text-d-muted">Generate wave dividers, peak and zigzag edges and organic blobs. The same seed always gives the same shape. Output is plain SVG paths, not animated. Stays on your device.</p>
        </header>
        <Seg label="Generator" value={tab} onChange={setTab} options={[{ value: 'wave', label: 'Wave divider' }, { value: 'shape', label: 'Peaks / Zigzag / Steps' }, { value: 'blob', label: 'Blob' }]} />
        {error && <Notice tone="error">{error}</Notice>}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="overflow-hidden rounded-d border border-d-border bg-[repeating-conic-gradient(#8883_0_25%,transparent_0_50%)] bg-[length:16px_16px] p-3">
              {tab === 'blob'
                ? <img src={svgDataUri(svg)} alt="Generated blob" className="mx-auto block aspect-square w-full max-w-md" />
                : <img src={svgDataUri(svg)} alt="Generated divider" className="block w-full" style={{ height: `clamp(7rem, ${h / 12}vw, ${h}px)` }} />}
            </div>
            <p className="text-xs text-d-muted">{w} x {h} viewBox{tab !== 'blob' ? ', stretches to any width (preserveAspectRatio none)' : ''}.</p>
          </div>
          <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4 lg:self-start">
            <section className="flex flex-col gap-2" aria-label="Shape options">
              <h2 className={heading}>Shape</h2>
              {tab === 'wave' && <>
                <NumberSlider showLabel label="Layers" value={layers} onChange={setLayers} min={1} max={5} />
                <NumberSlider showLabel label="Amplitude" value={amp} onChange={setAmp} min={5} max={250} />
                <NumberSlider showLabel label="Frequency (crests)" value={freq} onChange={setFreq} min={1} max={10} />
                <NumberSlider showLabel label="Smoothness" value={smooth} onChange={setSmooth} min={0} max={1} step={0.05} />
              </>}
              {tab === 'shape' && <>
                <Seg label="Edge style" value={kind} onChange={setKind} options={[{ value: 'peaks', label: 'Peaks' }, { value: 'zigzag', label: 'Zigzag' }, { value: 'steps', label: 'Steps' }]} />
                <NumberSlider showLabel label="Count" value={count} onChange={setCount} min={2} max={40} />
                <NumberSlider showLabel label="Depth" value={amp} onChange={setAmp} min={5} max={250} />
              </>}
              {tab === 'blob' && <>
                <NumberSlider showLabel label="Points" value={points} onChange={setPoints} min={3} max={12} />
                <NumberSlider showLabel label="Randomness" value={rand} onChange={setRand} min={0} max={1} step={0.05} />
                <NumberSlider showLabel label="Size" unit="px" value={size} onChange={setSize} min={100} max={800} step={10} />
              </>}
              {tab !== 'blob' && <>
                <NumberSlider showLabel label="Height" unit="px" value={height} onChange={setHeight} min={80} max={500} step={10} />
                <Switch checked={flip} onChange={setFlip} label="Flip upside down" />
              </>}
            </section>
            <section className="flex flex-col gap-2" aria-label="Colour">
              <h2 className={heading}>Fill</h2>
              <Switch checked={gradient} onChange={setGradient} label="Gradient" />
              <div className="flex items-center gap-3 text-sm">
                <label className="flex items-center gap-2">{gradient ? 'From' : 'Colour'} <input type="color" value={a} onChange={(e) => setA(e.target.value)} className={colorIn} /></label>
                {gradient && <label className="flex items-center gap-2">To <input type="color" value={b} onChange={(e) => setB(e.target.value)} className={colorIn} /></label>}
              </div>
              {gradient && <NumberSlider showLabel label="Gradient angle" unit="deg" value={angle} onChange={setAngle} min={0} max={360} step={5} />}
            </section>
            <section className="flex flex-col gap-2" aria-label="Seed">
              <h2 className={heading}>Seed</h2>
              <div className="flex items-center gap-2">
                <TextInput aria-label="Seed" type="number" mono min={0} max={999999} value={seed} onChange={(e) => setSeed(Math.max(0, Math.min(999999, Math.floor(Number(e.target.value) || 0))))} />
                <Btn onClick={randomize}><Dices className="h-4 w-4" aria-hidden />Randomize</Btn>
              </div>
            </section>
            <section className="flex flex-col gap-2" aria-label="Export">
              <h2 className={heading}>Export</h2>
              <div className="flex flex-wrap gap-2">
                <CopyBtn value={svg} label="Copy SVG" size="md" />
                <CopyBtn value={css} label="Copy CSS background" size="md" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Btn onClick={() => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), dl('svg'))}><Download className="h-4 w-4" aria-hidden />SVG</Btn>
                <Btn variant="primary" onClick={png}><Download className="h-4 w-4" aria-hidden />PNG {w * Number(scale)} x {h * Number(scale)}</Btn>
                <Seg label="PNG scale" value={scale} onChange={setScale} options={[{ value: '1', label: '1x' }, { value: '2', label: '2x' }]} />
              </div>
            </section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
