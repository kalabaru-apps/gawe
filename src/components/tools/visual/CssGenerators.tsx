'use client'

import { useState, useCallback, useEffect, useRef } from 'react'
import { RotateCcw, Shuffle, Plus, X } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { analytics } from '@/lib/analytics'
import { Stage, FloatingPanel } from '@/components/domain/Stage'
import { CopyBtn, Btn, IconBtn, Seg, Field, Switch, Select, Chip, TextInput, Notice } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import {
  build, toText, declsToStyle, fmt, clampValue, polygon, KIND_LABEL, PARAMS, DEFAULTS, PRESETS, CLIP_PRESETS,
  type ExtraKind, type P, type Pt, type ParamDef,
} from '@/lib/visual/css-extra'
import { CodeArea } from '@/components/domain/Workbench'

type Tab = 'shadow' | 'gradient' | ExtraKind
const EXTRA_KINDS = Object.keys(KIND_LABEL) as ExtraKind[]
type GradientType = 'linear' | 'radial' | 'conic'

interface ColorStop { id: string; color: string; position: number }

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `rgba(${r}, ${g}, ${b}, ${(alpha / 100).toFixed(2)})`
}

function gradientCss(gradType: GradientType, gradAngle: number, stops: ColorStop[]): string {
  const stopStr = stops.map((s) => `${s.color} ${s.position}%`).join(', ')
  if (gradType === 'linear') return `background: linear-gradient(${gradAngle}deg, ${stopStr});`
  if (gradType === 'radial') return `background: radial-gradient(circle, ${stopStr});`
  return `background: conic-gradient(from ${gradAngle}deg, ${stopStr});`
}

const DEFAULT_STOPS: ColorStop[] = [
  { id: '1', color: '#6366f1', position: 0 },
  { id: '2', color: '#ec4899', position: 100 },
]

function SliderRow({ label, id, value, onChange, min, max, unit }: {
  label: string; id: string; value: number; onChange: (v: number) => void; min: number; max: number; unit: string
}) {
  return (
    <Field label={label} id={id}>
      <div className="flex items-center gap-3">
        <input id={id} type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-d-accent" />
        <span className="w-14 text-right font-mono text-xs tabular-nums text-d-muted">{value}{unit}</span>
      </div>
    </Field>
  )
}

function ExtraPanel({ kind, p, setP, pts, setPts }: {
  kind: ExtraKind; p: P; setP: (v: P) => void; pts: Pt[]; setPts: (v: Pt[]) => void
}) {
  const tx = useInlineText()
  const built = build(kind, p, pts)
  const text = toText(built)
  const style = declsToStyle(built.decls)
  const itemStyle = declsToStyle(built.itemDecls ?? [])
  const [vp, setVp] = useState(800)
  const areaRef = useRef<HTMLDivElement>(null)
  const set = (k: string, v: string | number) => setP({ ...p, [k]: v })
  const params = kind === 'clip' ? [] : PARAMS[kind]
  const presets = kind === 'clip' ? [] : PRESETS[kind]

  const drag = (i: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (!(e.buttons & 1) || !areaRef.current) return
    const r = areaRef.current.getBoundingClientRect()
    const x = Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))
    const y = Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100))
    setPts(pts.map((q, j) => (j === i ? { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 } : q)))
  }
  const setPt = (i: number, k: 'x' | 'y', v: string) => {
    const n = Math.min(100, Math.max(0, Number(v) || 0))
    setPts(pts.map((q, j) => (j === i ? { ...q, [k]: n } : q)))
  }

  const ctl = (d: ParamDef) => {
    const id = `ex-${kind}-${d.key}`
    const label = tx(d.en, d.id)
    if (d.type === 'color') return (
      <Field key={d.key} label={label} id={id}>
        <input id={id} type="color" value={String(p[d.key])} onChange={(e) => set(d.key, e.target.value)} className={colorInput} />
      </Field>
    )
    if (d.type === 'select') return (
      <Field key={d.key} label={label} id={id}>
        <Select id={id} value={String(p[d.key])} onChange={(e) => set(d.key, e.target.value)}>
          {d.options!.map((o) => <option key={o.v} value={o.v}>{tx(o.en, o.id)}</option>)}
        </Select>
      </Field>
    )
    return <SliderRow key={d.key} id={id} label={label} value={Number(p[d.key])} onChange={(v) => set(d.key, v)} min={d.min!} max={d.max!} unit={d.unit ?? ''} />
  }
  const hide = (d: ParamDef) => {
    if (kind === 'grid') return (d.key === 'cols' && p.mode === 'fit') || (d.key === 'minw' && p.mode !== 'fit')
    if (kind === 'gborder') return (d.key === 'inner' || d.key === 'radius') && p.mode === 'image'
    return false
  }

  const box = 'flex items-center justify-center rounded-d bg-d-accent/20 text-xs font-medium text-d-ink'
  const stageBg: React.CSSProperties =
    kind === 'glass' ? { background: 'linear-gradient(135deg,#6366f1,#ec4899 55%,#f59e0b)' }
    : kind === 'neumorph' ? { background: String(p.base) } : kind === 'smooth' ? { background: '#f1f5f9' } : {}
  const cw = clampValue(Number(p.minPx), Number(p.maxPx), Number(p.minVp), Number(p.maxVp))
  let atVp = 0
  if (kind === 'clamp' && cw) {
    const slope = (Number(p.maxPx) - Number(p.minPx)) / (Number(p.maxVp) - Number(p.minVp))
    const raw = Number(p.minPx) + slope * (vp - Number(p.minVp))
    atVp = Math.min(Math.max(raw, Math.min(Number(p.minPx), Number(p.maxPx))), Math.max(Number(p.minPx), Number(p.maxPx)))
  }
  const gridN = kind === 'grid' ? Math.max(6, p.mode === 'fit' ? 6 : Number(p.cols) * Math.max(1, Number(p.rows))) : 0

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-3">
        <div role="img" aria-label={tx('Live preview', 'Pratinjau langsung')} className="flex min-h-72 items-center justify-center overflow-hidden rounded-d border border-d-border p-6" style={stageBg}>
          {kind === 'glass' && <div className="flex h-32 w-52 items-center justify-center font-semibold text-white" style={style}>Glass</div>}
          {kind === 'neumorph' && <div className="h-40 w-40" style={style} />}
          {kind === 'smooth' && <div className="flex h-24 w-40 items-center justify-center rounded-xl bg-white text-sm text-slate-700" style={style}>Card</div>}
          {kind === 'gtext' && <span className="text-5xl font-extrabold" style={style}>Gradient text</span>}
          {kind === 'gborder' && <div className="flex h-28 w-52 items-center justify-center text-sm text-slate-700" style={{ ...style, ...(p.mode === 'image' ? { background: String(p.inner) } : {}) }}>Border</div>}
          {kind === 'clip' && (
            <div ref={areaRef} className="relative h-64 w-64 touch-none">
              <div className="absolute inset-0 bg-gradient-to-br from-indigo-500 to-pink-500" style={style} />
              {pts.map((q, i) => (
                <button
                  key={i} type="button" aria-label={`${tx('Point', 'Titik')} ${i + 1}`}
                  onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                  onPointerMove={(e) => drag(i, e)}
                  className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white bg-d-accent shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent"
                  style={{ left: `${q.x}%`, top: `${q.y}%` }}
                />
              ))}
            </div>
          )}
          {kind === 'snap' && (
            <div className="w-full max-w-md" style={{ ...style, ...(p.axis === 'x' ? {} : { maxWidth: 220 }) }} tabIndex={0} aria-label={tx('Scroll area', 'Area gulir')}>
              {[1, 2, 3, 4, 5].map((n) => <div key={n} className={`${box} h-28 shrink-0`} style={itemStyle}>{n}</div>)}
            </div>
          )}
          {kind === 'aspect' && <div className={`${box} w-full max-w-xs`} style={style}>{fmt(Number(p.w))} / {fmt(Number(p.h))}</div>}
          {kind === 'clamp' && (
            <div className="space-y-2 text-center">
              <div style={{ fontSize: `${atVp}px`, lineHeight: 1.2 }} className="font-semibold">{tx('The quick brown fox', 'Rubah cokelat cepat')}</div>
              <div className="font-mono text-xs text-d-muted">{fmt(atVp, 2)}px @ {vp}px</div>
            </div>
          )}
          {kind === 'grid' && (
            <div className="w-full" style={style}>
              {Array.from({ length: gridN }, (_, i) => <div key={i} className={`${box} h-12`}>{i + 1}</div>)}
            </div>
          )}
        </div>
        {kind === 'clamp' && (
          <SliderRow id="ex-clamp-vp" label={tx('Preview viewport width', 'Lebar viewport pratinjau')} value={vp} onChange={setVp} min={200} max={2000} unit="px" />
        )}
        {built.error && <Notice tone="error">{built.error}</Notice>}
        <div className="rounded-d border border-d-border bg-d-raised">
          <div className="flex h-10 items-center justify-between border-b border-d-border px-3">
            <h2 className="font-display text-sm font-semibold">{tx('CSS output', 'Hasil CSS')}</h2>
            <CopyBtn value={text} label={tx('Copy', 'Salin')} />
          </div>
          <pre className="max-h-48 overflow-auto p-3 font-mono text-xs" aria-label={tx('CSS output', 'Hasil CSS')}>{text}</pre>
        </div>
      </div>
      <div className="space-y-3 rounded-d border border-d-border bg-d-raised p-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={tx('Presets', 'Preset')}>
          {kind === 'clip'
            ? CLIP_PRESETS.map((c) => <Chip key={c.en} on={polygon(pts) === polygon(c.pts)} onClick={() => setPts(c.pts)}>{tx(c.en, c.id)}</Chip>)
            : presets.map((c) => <Chip key={c.en} on={false} onClick={() => setP({ ...DEFAULTS[kind as Exclude<ExtraKind, 'clip'>], ...c.p })}>{tx(c.en, c.id)}</Chip>)}
        </div>
        {kind === 'clip' ? (
          <div className="space-y-2">
            <p className="text-xs text-d-muted">{tx('Drag a point, or type exact percentages.', 'Seret titik, atau ketik persentase tepat.')}</p>
            <ul className="space-y-1.5">
              {pts.map((q, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="w-5 text-xs text-d-muted">{i + 1}</span>
                  <TextInput type="number" min={0} max={100} step={0.5} value={q.x} onChange={(e) => setPt(i, 'x', e.target.value)} aria-label={`X ${i + 1} %`} className="min-w-0 flex-1" />
                  <TextInput type="number" min={0} max={100} step={0.5} value={q.y} onChange={(e) => setPt(i, 'y', e.target.value)} aria-label={`Y ${i + 1} %`} className="min-w-0 flex-1" />
                  <IconBtn label={`${tx('Remove point', 'Hapus titik')} ${i + 1}`} disabled={pts.length <= 3} onClick={() => setPts(pts.filter((_, j) => j !== i))}><X className="h-4 w-4" aria-hidden /></IconBtn>
                </li>
              ))}
            </ul>
            <Btn size="sm" onClick={() => setPts([...pts, { x: 50, y: 50 }])}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add point', 'Tambah titik')}</Btn>
          </div>
        ) : (
          <div className="space-y-3">{params.filter((d) => !hide(d)).map(ctl)}</div>
        )}
      </div>
    </div>
  )
}

const colorInput = 'h-8 w-12 shrink-0 cursor-pointer rounded-d border border-d-border bg-d-raised p-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent'

export default function CssGenerators({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<Tab>((initialState?.tab as Tab) ?? 'shadow')

  const [shadowX, setShadowX] = useState((initialState?.shadowX as number) ?? 4)
  const [shadowY, setShadowY] = useState((initialState?.shadowY as number) ?? 8)
  const [shadowBlur, setShadowBlur] = useState((initialState?.shadowBlur as number) ?? 16)
  const [shadowSpread, setShadowSpread] = useState((initialState?.shadowSpread as number) ?? 0)
  const [shadowColor, setShadowColor] = useState((initialState?.shadowColor as string) ?? '#000000')
  const [shadowAlpha, setShadowAlpha] = useState((initialState?.shadowAlpha as number) ?? 25)
  const [shadowInset, setShadowInset] = useState((initialState?.shadowInset as boolean) ?? false)

  const [extraP, setExtraP] = useState<Record<string, P>>(() => ({ ...(initialState?.extraP as Record<string, P> | undefined) }))
  const [pts, setPts] = useState<Pt[]>((initialState?.pts as Pt[]) ?? CLIP_PRESETS[0].pts)
  const [gradType, setGradType] = useState<GradientType>((initialState?.gradType as GradientType) ?? 'linear')
  const [gradAngle, setGradAngle] = useState((initialState?.gradAngle as number) ?? 90)
  const [stops, setStops] = useState<ColorStop[]>((initialState?.stops as ColorStop[]) ?? DEFAULT_STOPS)

  const shadowValue = `${shadowInset ? 'inset ' : ''}${shadowX}px ${shadowY}px ${shadowBlur}px ${shadowSpread}px ${hexToRgba(shadowColor, shadowAlpha)}`
  const shadowCss = `box-shadow: ${shadowValue};`
  const gradCss = gradientCss(gradType, gradAngle, stops)
  const isExtra = tab !== 'shadow' && tab !== 'gradient'
  const curP: P = isExtra && tab !== 'clip' ? { ...DEFAULTS[tab], ...extraP[tab] } : {}
  const extraCss = isExtra ? toText(build(tab, curP, pts)) : ''
  const currentCss = tab === 'shadow' ? shadowCss : tab === 'gradient' ? gradCss : extraCss

  useEffect(() => {
    analytics.buttonClick('css-generators', tab)
    onOutput(
      { tab, shadowX, shadowY, shadowBlur, shadowSpread, shadowColor, shadowAlpha, shadowInset, gradType, gradAngle, stops, extraP, pts },
      { css: currentCss },
    )
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, shadowX, shadowY, shadowBlur, shadowSpread, shadowColor, shadowAlpha, shadowInset, gradType, gradAngle, stops, extraP, pts])

  const addStop = useCallback(() => setStops((prev) => [...prev, { id: Date.now().toString(), color: '#ffffff', position: 50 }]), [])
  const updateStop = useCallback((id: string, field: 'color' | 'position', value: string | number) => {
    setStops((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)))
  }, [])
  const removeStop = useCallback((id: string) => setStops((prev) => (prev.length <= 2 ? prev : prev.filter((s) => s.id !== id))), [])

  const reset = () => {
    setShadowX(4); setShadowY(8); setShadowBlur(16); setShadowSpread(0)
    setShadowColor('#000000'); setShadowAlpha(25); setShadowInset(false)
    setGradType('linear'); setGradAngle(90); setStops(DEFAULT_STOPS)
    setExtraP({}); setPts(CLIP_PRESETS[0].pts)
    analytics.buttonClick('css-generators', 'reset')
  }

  const randomize = () => {
    const r = () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')
    if (isExtra) return
    if (tab === 'shadow') {
      setShadowColor(`#${r()}${r()}${r()}`)
      setShadowX(Math.floor(Math.random() * 20) - 10)
      setShadowY(Math.floor(Math.random() * 20) - 10)
      setShadowBlur(Math.floor(Math.random() * 30))
      setShadowSpread(Math.floor(Math.random() * 10) - 5)
      setShadowAlpha(Math.floor(Math.random() * 100))
    } else {
      setStops([
        { id: '1', color: `#${r()}${r()}${r()}`, position: 0 },
        { id: '2', color: `#${r()}${r()}${r()}`, position: 100 },
      ])
      setGradAngle(Math.floor(Math.random() * 360))
    }
    analytics.buttonClick('css-generators', 'randomize')
  }

  const tx = useInlineText()
  const previewBg = tab === 'gradient' ? gradCss.replace('background: ', '').replace(';', '') : undefined

  return (
    <Stage>
      {/* Below lg the panels stack and the page scrolls; from lg they float over the canvas */}
      <div className="flex h-full flex-col gap-3 overflow-auto p-3 lg:contents">
        {isExtra && (
          <div className="min-h-0 overflow-auto lg:absolute lg:inset-x-3 lg:bottom-3 lg:top-16">
            <ExtraPanel
              kind={tab} p={curP} setP={(v) => setExtraP((prev) => ({ ...prev, [tab]: v }))}
              pts={pts} setPts={setPts}
            />
          </div>
        )}
        {!isExtra && (<>
        {/* Canvas */}
        <div
          role="img"
          aria-label={tab === 'shadow' ? t('visual.box_shadow', 'Box shadow preview') : t('visual.gradient', 'Gradient preview')}
          className="relative flex h-56 shrink-0 items-center justify-center overflow-hidden rounded-d border border-d-border lg:absolute lg:inset-0 lg:h-auto lg:rounded-none lg:border-0"
          style={previewBg ? { background: previewBg } : undefined}
        >
          {tab === 'shadow' && <div className="h-40 w-40 rounded-xl bg-d-raised" style={{ boxShadow: shadowValue }} />}
        </div>

        </>)}

        <FloatingPanel label={t('visual.generator_type', 'Generator type')} className="max-lg:static left-3 top-3 flex items-center gap-1 p-1">
          <Select
            aria-label={t('visual.generator_type', 'Generator type')}
            value={tab}
            onChange={(e) => setTab(e.target.value as Tab)}
          >
            <option value="shadow">{t('visual.box_shadow', 'Box shadow')}</option>
            <option value="gradient">{t('visual.gradient', 'Gradient')}</option>
            {EXTRA_KINDS.map((k) => <option key={k} value={k}>{tx(KIND_LABEL[k][0], KIND_LABEL[k][1])}</option>)}
          </Select>
          <IconBtn label={t('visual.reset', 'Reset defaults')} onClick={reset}><RotateCcw className="h-4 w-4" aria-hidden /></IconBtn>
          <IconBtn label={t('visual.random', 'Randomize')} onClick={randomize} disabled={isExtra}><Shuffle className="h-4 w-4" aria-hidden /></IconBtn>
        </FloatingPanel>

        {!isExtra && (<>
        <FloatingPanel label={t('visual.controls', 'Controls')} className="max-lg:static right-3 top-3 flex flex-col lg:bottom-3 lg:w-80">
          <header className="flex h-10 shrink-0 items-center border-b border-d-border px-3">
            <h2 className="font-display text-sm font-semibold">{t('visual.controls', 'Controls')}</h2>
          </header>
          <div className="min-h-0 flex-1 overflow-auto p-3">
            {tab === 'shadow' ? (
              <div className="space-y-3">
                <SliderRow id="sh-x" label={t('visual.x_offset', 'X offset')} value={shadowX} onChange={setShadowX} min={-50} max={50} unit="px" />
                <SliderRow id="sh-y" label={t('visual.y_offset', 'Y offset')} value={shadowY} onChange={setShadowY} min={-50} max={50} unit="px" />
                <SliderRow id="sh-blur" label={t('visual.blur', 'Blur')} value={shadowBlur} onChange={setShadowBlur} min={0} max={100} unit="px" />
                <SliderRow id="sh-spread" label={t('visual.spread', 'Spread')} value={shadowSpread} onChange={setShadowSpread} min={-50} max={50} unit="px" />
                <SliderRow id="sh-alpha" label={t('common.opacity', 'Opacity')} value={shadowAlpha} onChange={setShadowAlpha} min={0} max={100} unit="%" />
                <Field label={t('common.color', 'Color')} id="sh-color">
                  <input id="sh-color" type="color" value={shadowColor} onChange={(e) => setShadowColor(e.target.value)} className={colorInput} />
                </Field>
                <Switch checked={shadowInset} onChange={setShadowInset} label={t('visual.inset', 'Inset shadow')} />
              </div>
            ) : (
              <div className="space-y-3">
                <Seg<GradientType>
                  value={gradType}
                  onChange={setGradType}
                  label={t('visual.type', 'Type')}
                  options={[
                    { value: 'linear', label: t('visual.linear', 'Linear') },
                    { value: 'radial', label: t('visual.radial', 'Radial') },
                    { value: 'conic', label: t('visual.conic', 'Conic') },
                  ]}
                />
                {gradType !== 'radial' && (
                  <SliderRow id="gr-angle" label={t('common.angle', 'Angle')} value={gradAngle} onChange={setGradAngle} min={0} max={360} unit="°" />
                )}
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{t('visual.color_stops', 'Color stops')} ({stops.length})</span>
                  <Btn size="sm" onClick={addStop}><Plus className="h-3.5 w-3.5" aria-hidden />{t('visual.add_stop', 'Add stop')}</Btn>
                </div>
                <ul className="space-y-2">
                  {stops.map((stop, i) => (
                    <li key={stop.id} className="flex items-center gap-2">
                      <input type="color" value={stop.color} onChange={(e) => updateStop(stop.id, 'color', e.target.value)} className={colorInput} aria-label={`${t('common.color', 'Color')} ${i + 1}`} />
                      <input type="range" min={0} max={100} value={stop.position} onChange={(e) => updateStop(stop.id, 'position', Number(e.target.value))} className="min-w-0 flex-1 accent-d-accent" aria-label={`${t('visual.position', 'Position')} ${i + 1}`} />
                      <span className="w-10 text-right font-mono text-xs tabular-nums text-d-muted">{stop.position}%</span>
                      <IconBtn label={t('visual.remove_stop', 'Remove stop') + ` ${i + 1}`} onClick={() => removeStop(stop.id)} disabled={stops.length <= 2}>
                        <X className="h-4 w-4" aria-hidden />
                      </IconBtn>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </FloatingPanel>

        <FloatingPanel label={t('visual.css_output', 'CSS output')} className="max-lg:static bottom-3 left-3 flex flex-col lg:right-[21.5rem]">
          <header className="flex h-10 shrink-0 items-center justify-between border-b border-d-border px-3">
            <h2 className="font-display text-sm font-semibold">{t('visual.css_output', 'CSS output')}</h2>
            <CopyBtn value={currentCss} label={t('common.copy', 'Copy')} />
          </header>
          <div className="flex h-20 flex-col">
            <CodeArea value={currentCss} readOnly label={t('visual.css_output', 'CSS output')} />
          </div>
        </FloatingPanel>
        </>)}
      </div>
    </Stage>
  )
}
