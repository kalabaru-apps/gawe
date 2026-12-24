'use client'

/** Aspect ratio, print DPI and screen pixel calculator. Pure arithmetic, nothing leaves the browser. */
import { useEffect, useId, useMemo, useState } from 'react'
import { Btn, Chip, Column, CopyBtn, Field, Notice, Scroll, Section, Select, Seg, Stat, Switch, TextInput } from '@/components/domain'
import type { ToolProps } from '@/types'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import {
  PAPERS, RATIO_CHIPS, SCREEN_PRESETS, dpiVerdict, effectiveDpi, heightFor, mmToPx, ppi, ratioLabel, requiredPixels, scales, simplify, widthFor,
} from '@/lib/visual/aspect'

type Tab = 'aspect' | 'print' | 'screen'
type PUnit = 'mm' | 'cm' | 'in'
const MM: Record<PUnit, number> = { mm: 1, cm: 10, in: 25.4 }
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : d)
const fmt = (n: number, dp = 2) => (Number.isFinite(n) ? String(Math.round(n * 10 ** dp) / 10 ** dp) : '-')

function NumField({ label, value, onChange, suffix, step = 1 }: { label: string; value: number; onChange: (v: number) => void; suffix?: string; step?: number }) {
  const id = useId()
  return (
    <Field id={id} label={label}>
      <div className="flex items-center gap-2">
        <TextInput id={id} type="number" inputMode="decimal" min={0} step={step} value={Number.isFinite(value) ? value : ''} onChange={(e) => onChange(Number(e.target.value))} className="tabular-nums" />
        {suffix && <span className="text-sm text-d-muted">{suffix}</span>}
      </div>
    </Field>
  )
}

const Card = ({ children }: { children: React.ReactNode }) => <div className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4">{children}</div>

export default function AspectDpiCalc({ onOutput, initialState }: ToolProps) {
  const i = (initialState ?? {}) as Record<string, unknown>
  const [tab, setTab] = useState<Tab>(i.tab === 'print' || i.tab === 'screen' ? i.tab : 'aspect')
  // aspect
  const [w, setW] = useState(num(i.w, 1920))
  const [h, setH] = useState(num(i.h, 1080))
  const [rw, setRw] = useState(num(i.rw, 16))
  const [rh, setRh] = useState(num(i.rh, 9))
  const [lock, setLock] = useState(i.lock !== false)
  // print
  const [dpi, setDpi] = useState(num(i.dpi, 300))
  const [paper, setPaper] = useState(typeof i.paper === 'string' ? i.paper : 'A4')
  const [land, setLand] = useState(i.land === true)
  const [unit, setUnit] = useState<PUnit>(i.unit === 'in' || i.unit === 'cm' ? i.unit : 'mm')
  const paperDef = PAPERS.find((p) => p.label === paper)
  const [pw, setPw] = useState(num(i.pw, 210))
  const [ph, setPh] = useState(num(i.ph, 297)) // always mm
  const [imgW, setImgW] = useState(num(i.imgW, 3000))
  const [imgH, setImgH] = useState(num(i.imgH, 2000))
  const [imgErr, setImgErr] = useState('')
  // screen
  const [diag, setDiag] = useState(num(i.diag, 13.3))
  const [sw, setSw] = useState(num(i.sw, 2560))
  const [sh, setSh] = useState(num(i.sh, 1600))
  const [dpr, setDpr] = useState(num(i.dpr, 2))
  const [bw, setBw] = useState(num(i.bw, 24))
  const [bh, setBh] = useState(num(i.bh, 24))

  useEffect(() => {
    onOutput({ tab, w, h, rw, rh, lock, dpi, paper, land, unit, pw, ph, imgW, imgH, diag, sw, sh, dpr, bw, bh }, { ratio: ratioLabel(w, h) })
  }, [tab, w, h, rw, rh, lock, dpi, paper, land, unit, pw, ph, imgW, imgH, diag, sw, sh, dpr, bw, bh, onOutput])

  // ---- aspect handlers ----
  const setWidth = (v: number) => { setW(v); if (lock) setH(Math.max(1, Math.round(heightFor(v, rw, rh)))); else { const s = simplify(v, h); if (s) { setRw(s[0]); setRh(s[1]) } } }
  const setHeight = (v: number) => { setH(v); if (lock) setW(Math.max(1, Math.round(widthFor(v, rw, rh)))); else { const s = simplify(w, v); if (s) { setRw(s[0]); setRh(s[1]) } } }
  const setRatio = (a: number, b: number) => { setRw(a); setRh(b); if (a > 0 && b > 0) setH(Math.max(1, Math.round(heightFor(w, a, b)))) }
  const applyPreset = (pw_: number, ph_: number) => { setW(pw_); setH(ph_); const s = simplify(pw_, ph_); if (s) { setRw(s[0]); setRh(s[1]) } }
  const scaleBoth = (f: number) => { setW(Math.max(1, Math.round(w * f))); setH(Math.max(1, Math.round(h * f))) }
  const vis = useMemo(() => { const r = w / h; return r >= 1 ? { vw: 100, vh: 100 / r } : { vw: 100 * r, vh: 100 } }, [w, h])

  // ---- print ----
  const pickPaper = (label: string, l = land) => {
    setPaper(label)
    const p = PAPERS.find((x) => x.label === label)
    if (p) { setPw(l ? p.h : p.w); setPh(l ? p.w : p.h) }
  }
  const printPx = [150, 300, 600].map((d) => ({ d, px: requiredPixels(pw, ph, d) }))
  const eff = effectiveDpi(imgW, imgH, pw, ph)
  const verdict = dpiVerdict(eff)
  const dispW = pw / MM[unit], dispH = ph / MM[unit]
  const setPhys = (which: 'w' | 'h', v: number) => { setPaper('Custom'); if (which === 'w') setPw(v * MM[unit]); else setPh(v * MM[unit]) }
  const pxW = Math.round(mmToPx(pw, dpi)), pxH = Math.round(mmToPx(ph, dpi))
  const readFile = async (f: File) => {
    setImgErr('')
    try { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }); setImgW(b.width); setImgH(b.height); b.close() } catch { setImgErr('Could not read that image.') }
  }

  // ---- screen ----
  const screenPpi = ppi(sw, sh, diag)
  const sc = scales(bw, bh)
  const scText = sc.map((s) => `${s.suffix || '@1x'}: ${s.w} x ${s.h}`).join('\n')

  return (
    <Scroll>
      <Column width="lg">
        <div className="flex flex-col gap-1">
          <p className="text-sm">Work out aspect ratios, print pixel sizes, effective DPI, screen PPI and @2x/@3x asset sizes.</p>
          <p className="text-sm text-d-muted">It does not resize or inspect images for you (except reading one image&apos;s pixel size). Stays on your device.</p>
        </div>
        <Seg label="Calculator" value={tab} onChange={setTab} options={[{ value: 'aspect', label: 'Aspect ratio' }, { value: 'print', label: 'Print / DPI' }, { value: 'screen', label: 'Screen' }]} />

        {tab === 'aspect' && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <Card>
              <div className="grid grid-cols-2 gap-3">
                <NumField label="Width" suffix="px" value={w} onChange={setWidth} />
                <NumField label="Height" suffix="px" value={h} onChange={setHeight} />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Switch checked={lock} onChange={setLock} label="Lock ratio" />
                {lock && (
                  <span className="flex items-center gap-1.5 text-sm">
                    <TextInput aria-label="Ratio width" type="number" min={1} className="w-16 tabular-nums" value={rw} onChange={(e) => setRatio(Number(e.target.value), rh)} />:
                    <TextInput aria-label="Ratio height" type="number" min={1} className="w-16 tabular-nums" value={rh} onChange={(e) => setRatio(rw, Number(e.target.value))} />
                  </span>
                )}
                <Btn size="sm" onClick={() => scaleBoth(0.5)}>Half</Btn>
                <Btn size="sm" onClick={() => scaleBoth(2)}>Double</Btn>
                <Btn size="sm" onClick={() => { setW(h); setH(w); setRw(rh); setRh(rw) }}>Rotate</Btn>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Common ratios">
                {RATIO_CHIPS.map(([a, b]) => <Chip key={`${a}:${b}`} on={lock && rw === a && rh === b} onClick={() => { setLock(true); setRatio(a, b) }}>{a}:{b}</Chip>)}
              </div>
              <Stat label="Ratio" value={ratioLabel(w, h)} note={`${fmt(w / h, 4)} : 1  -  ${fmt((w * h) / 1e6, 2)} megapixels`} />
              <div className="flex h-44 items-center justify-center rounded-d bg-d-surface" aria-hidden>
                <div className="flex items-center justify-center rounded-sm border-2 border-d-accent bg-d-accent/10 text-xs tabular-nums text-d-muted" style={{ width: `${vis.vw}%`, maxWidth: '100%', aspectRatio: `${w} / ${h}`, maxHeight: '100%' }}>{w} x {h}</div>
              </div>
            </Card>
            <Card>
              {SCREEN_PRESETS.map((g) => (
                <Section key={g.group} title={g.group}>
                  <ul className="flex flex-col">
                    {g.items.map((p) => (
                      <li key={p.label}>
                        <button type="button" onClick={() => applyPreset(p.w, p.h)} className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-d px-2 text-left text-sm hover:bg-d-border/40 focus-visible:outline-2 focus-visible:outline-d-accent sm:min-h-8">
                          <span>{p.label}</span><span className="font-mono text-xs text-d-muted">{p.w} x {p.h}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Section>
              ))}
            </Card>
          </div>
        )}

        {tab === 'print' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <Section title="Print size">
                <div className="grid grid-cols-2 gap-3">
                  <Field id="paper" label="Paper">
                    <Select id="paper" value={paperDef ? paper : 'Custom'} onChange={(e) => e.target.value !== 'Custom' && pickPaper(e.target.value)}>
                      {PAPERS.map((p) => <option key={p.label}>{p.label}</option>)}
                      <option>Custom</option>
                    </Select>
                  </Field>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium">Orientation</span>
                    <Seg label="Orientation" value={land ? 'l' : 'p'} onChange={(v) => { const l = v === 'l'; setLand(l); if (l !== land) { setPw(ph); setPh(pw) } }} options={[{ value: 'p', label: 'Portrait' }, { value: 'l', label: 'Landscape' }]} />
                  </div>
                </div>
                <Seg label="Unit" value={unit} onChange={setUnit} options={[{ value: 'mm', label: 'mm' }, { value: 'cm', label: 'cm' }, { value: 'in', label: 'in' }]} />
                <div className="grid grid-cols-2 gap-3">
                  <NumField label="Width" suffix={unit} value={Number(fmt(dispW, 3))} onChange={(v) => setPhys('w', v)} />
                  <NumField label="Height" suffix={unit} value={Number(fmt(dispH, 3))} onChange={(v) => setPhys('h', v)} />
                </div>
              </Section>
              <Section title="Resolution">
                <div className="flex flex-wrap gap-1.5">{[72, 150, 300, 600].map((d) => <Chip key={d} on={dpi === d} onClick={() => setDpi(d)}>{d} DPI</Chip>)}</div>
                <NumField label="DPI" value={dpi} onChange={(v) => setDpi(Math.max(1, v))} />
                <Stat label={`Pixels needed at ${dpi} DPI`} value={`${pxW} x ${pxH}`} note={`${fmt((pxW * pxH) / 1e6, 2)} megapixels`} />
              </Section>
            </Card>
            <Card>
              <Section title="Pixels required">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs text-d-muted"><th className="py-1 font-medium">DPI</th><th className="font-medium">Width x height</th></tr></thead>
                  <tbody>{printPx.map((r) => <tr key={r.d} className="border-t border-d-border/70"><td className="py-1.5">{r.d}</td><td className="tabular-nums">{r.px[0]} x {r.px[1]} px</td></tr>)}</tbody>
                </table>
              </Section>
              <Section title="Will my image print well?">
                <div className="grid grid-cols-2 gap-3">
                  <NumField label="Image width" suffix="px" value={imgW} onChange={setImgW} />
                  <NumField label="Image height" suffix="px" value={imgH} onChange={setImgH} />
                </div>
                <FilePicker accept="image/*" label="Read size from an image" hint="Optional. Only the pixel size is read." onFiles={(f) => void readFile(f[0])} />
                {imgErr && <Notice tone="error">{imgErr}</Notice>}
                <div className="flex items-end justify-between gap-3">
                  <Stat label="Effective DPI" value={fmt(eff, 0)} note={`at ${fmt(pw, 1)} x ${fmt(ph, 1)} mm`} />
                  <span className={`rounded-d border px-3 py-1 text-sm font-medium ${verdict === 'Good' ? 'border-emerald-600/40 text-emerald-800 dark:text-emerald-300' : verdict === 'OK' ? 'border-amber-600/40 text-amber-800 dark:text-amber-300' : 'border-red-600/40 text-red-800 dark:text-red-300'}`}>{verdict}</span>
                </div>
                <p className="text-xs text-d-muted">Good is 250 DPI or more, OK is 150 to 249, Low is under 150 (visibly soft up close).</p>
              </Section>
            </Card>
          </div>
        )}

        {tab === 'screen' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <Section title="Pixel density (PPI)">
                <NumField label="Diagonal" suffix="inches" step={0.1} value={diag} onChange={setDiag} />
                <div className="grid grid-cols-2 gap-3">
                  <NumField label="Width" suffix="px" value={sw} onChange={setSw} />
                  <NumField label="Height" suffix="px" value={sh} onChange={setSh} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Stat label="PPI" value={fmt(screenPpi, 1)} />
                  <Stat label="Dot pitch" value={`${fmt(25.4 / screenPpi, 3)} mm`} />
                </div>
              </Section>
              <Section title="CSS px vs device pixels">
                <div className="flex flex-wrap gap-1.5">{[1, 1.5, 2, 3].map((d) => <Chip key={d} on={dpr === d} onClick={() => setDpr(d)}>{d}x</Chip>)}</div>
                <p className="text-sm">{sw} x {sh} device pixels at {dpr}x is <strong className="tabular-nums">{fmt(sw / dpr, 1)} x {fmt(sh / dpr, 1)}</strong> CSS pixels.</p>
              </Section>
            </Card>
            <Card>
              <Section title="Asset sizes for 1x, 2x, 3x" actions={<CopyBtn value={scText} />}>
                <div className="grid grid-cols-2 gap-3">
                  <NumField label="Base width" suffix="px" value={bw} onChange={setBw} />
                  <NumField label="Base height" suffix="px" value={bh} onChange={setBh} />
                </div>
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs text-d-muted"><th className="py-1 font-medium">Scale</th><th className="font-medium">Size</th><th className="font-medium">File suffix</th></tr></thead>
                  <tbody>{sc.map((s) => <tr key={s.scale} className="border-t border-d-border/70"><td className="py-1.5">@{s.scale}x</td><td className="tabular-nums">{s.w} x {s.h}</td><td className="font-mono text-xs">{s.suffix || '(none)'}</td></tr>)}</tbody>
                </table>
              </Section>
            </Card>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
