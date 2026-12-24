'use client'

/** Styled QR Art Designer. Matrix from `qrcode`, drawing in @/lib/visual/qrart, scan check with jsqr. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileCode2, Loader2, ScanLine, Upload, X } from 'lucide-react'
import jsQR from 'jsqr'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, Notice, Switch, Chip, TextInput, Stage, CopyBtn } from '@/components/domain'
import { canvasToBlob, downloadBlob, formatBytes, loadImage } from '@/lib/image/util'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { DEFAULT_STYLE, MAX_BADGE_PCT, PRESETS, effectiveEcl, makeMatrix, qrSvg, styleContrast, type Ecl, type EyeStyle, type Shape, type QrStyle } from '@/lib/visual/qrart'

const SHAPES: { value: Shape; label: string }[] = [
  { value: 'square', label: 'Square' }, { value: 'dots', label: 'Dots' }, { value: 'rounded', label: 'Rounded' },
  { value: 'diamond', label: 'Diamond' }, { value: 'bars', label: 'Bars' },
]
const EYES: { value: EyeStyle; label: string }[] = [{ value: 'square', label: 'Square' }, { value: 'rounded', label: 'Rounded' }, { value: 'circle', label: 'Circle' }]
const dataUri = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-9 w-11 shrink-0 cursor-pointer rounded-d border border-d-border bg-transparent p-1" />
      <span>{label}</span>
    </label>
  )
}

async function rasterize(svg: string, px: number, flatten: boolean): Promise<HTMLCanvasElement> {
  const img = await loadImage(dataUri(svg.replace(/width="\d+" height="\d+"/, `width="${px}" height="${px}"`)))
  const c = document.createElement('canvas')
  c.width = px; c.height = px
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  if (flatten) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, px, px) }
  ctx.drawImage(img, 0, 0, px, px)
  return c
}

export default function QrArt({ onOutput, initialState }: ToolProps) {
  const st = initialState ?? {}
  const col = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d)
  const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
  const [text, setText] = useState(typeof st.text === 'string' && st.text ? st.text.slice(0, 1000) : 'https://gawe.kalabaru.id')
  const [ecl, setEcl] = useState<Ecl>((['L', 'M', 'Q', 'H'] as const).includes(st.ecl as Ecl) ? (st.ecl as Ecl) : 'M')
  const [shape, setShape] = useState<Shape>(SHAPES.some((s) => s.value === st.shape) ? (st.shape as Shape) : 'rounded')
  const [eye, setEye] = useState<EyeStyle>(EYES.some((s) => s.value === st.eye) ? (st.eye as EyeStyle) : 'rounded')
  const [fg, setFg] = useState(col(st.fg, DEFAULT_STYLE.fg))
  const [fg2, setFg2] = useState(col(st.fg2, DEFAULT_STYLE.fg2))
  const [gradient, setGradient] = useState(st.gradient === true)
  const [angle, setAngle] = useState(num(st.angle, 45, 0, 360))
  const [sepEye, setSepEye] = useState(st.sepEye === true)
  const [eyeColor, setEyeColor] = useState(col(st.eyeColor, '#4f46e5'))
  const [bg, setBg] = useState(col(st.bg, '#ffffff'))
  const [transparent, setTransparent] = useState(st.transparent === true)
  const [margin, setMargin] = useState(num(st.margin, 4, 0, 8))
  const [badgeKind, setBadgeKind] = useState<'none' | 'text' | 'image'>(st.badgeKind === 'text' ? 'text' : 'none')
  const [badgeText, setBadgeText] = useState(typeof st.badgeText === 'string' ? st.badgeText.slice(0, 3) : 'QR')
  const [badgePct, setBadgePct] = useState(num(st.badgePct, 18, 8, MAX_BADGE_PCT))
  const [badgeBg, setBadgeBg] = useState(col(st.badgeBg, '#ffffff'))
  const [badgeInk, setBadgeInk] = useState(col(st.badgeInk, '#111827'))
  const [logo, setLogo] = useState('')
  const [png, setPng] = useState<512 | 1024 | 2048>(1024)
  const [scan, setScan] = useState<'idle' | 'busy' | 'ok' | 'fail'>('idle')
  const [error, setError] = useState('')
  const out = useRef(onOutput)
  useEffect(() => { out.current = onOutput })

  useEffect(() => {
    const t = setTimeout(() => out.current({ text, ecl, shape, eye, fg, fg2, gradient, angle, sepEye, eyeColor, bg, transparent, margin, badgeKind: badgeKind === 'image' ? 'none' : badgeKind, badgeText, badgePct, badgeBg, badgeInk }, {}), 800)
    return () => clearTimeout(t)
  }, [text, ecl, shape, eye, fg, fg2, gradient, angle, sepEye, eyeColor, bg, transparent, margin, badgeKind, badgeText, badgePct, badgeBg, badgeInk])

  const hasBadge = (badgeKind === 'text' && badgeText.trim() !== '') || (badgeKind === 'image' && logo !== '')
  const useEcl = effectiveEcl(ecl, hasBadge)
  const style: QrStyle = useMemo(() => ({
    shape, eye, fg, fg2, gradient, angle, eyeColor: sepEye ? eyeColor : '', bg: transparent ? '' : bg, margin,
    badge: hasBadge ? { kind: badgeKind === 'image' ? 'image' : 'text', text: badgeText.trim(), href: logo, pct: badgePct, color: badgeInk, bg: badgeBg } : null,
  }), [shape, eye, fg, fg2, gradient, angle, sepEye, eyeColor, transparent, bg, margin, hasBadge, badgeKind, badgeText, logo, badgePct, badgeInk, badgeBg])

  const built = useMemo(() => {
    if (!text.trim()) return { svg: '', modules: 0, err: 'Type some text or a link to make a code.' }
    try {
      const m = makeMatrix(text, useEcl)
      return { svg: qrSvg(m, style, 1024), modules: m.size, err: '' }
    } catch {
      return { svg: '', modules: 0, err: 'That text is too long for a QR code at this error-correction level. Shorten it or lower the level.' }
    }
  }, [text, useEcl, style])

  const contrast = useMemo(() => styleContrast(style), [style])

  // Scan check, debounced: decode a 800 px render and compare with the input.
  useEffect(() => {
    if (!built.svg) return
    let live = true
    const t = setTimeout(async () => {
      setScan('busy')
      try {
        const c = await rasterize(built.svg, 800, true)
        const d = c.getContext('2d')!.getImageData(0, 0, 800, 800)
        const r = jsQR(d.data, 800, 800)
        if (live) setScan(r && r.data === text ? 'ok' : 'fail')
      } catch { if (live) setScan('fail') }
    }, 400)
    return () => { live = false; clearTimeout(t) }
  }, [built.svg, text])

  const pickLogo = (f: File | undefined) => {
    if (!f) return
    if (!f.type.startsWith('image/')) { setError('That is not an image file.'); return }
    if (f.size > 4 * 1024 * 1024) { setError('Logo is over 4 MB. Use a smaller image.'); return }
    setError('')
    const r = new FileReader()
    r.onload = async () => {
      try {
        // Shrink to 256 px so the SVG stays small.
        const img = await loadImage(String(r.result))
        const s = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight))
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s))
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
        setLogo(c.toDataURL('image/png')); setBadgeKind('image')
      } catch { setError('Could not read that logo image.') }
    }
    r.onerror = () => setError('Could not read that logo image.')
    r.readAsDataURL(f)
  }

  const apply = (p: Partial<QrStyle>) => {
    if (p.shape) setShape(p.shape)
    if (p.eye) setEye(p.eye)
    if (p.fg) setFg(p.fg)
    if (p.fg2) setFg2(p.fg2)
    if (p.gradient !== undefined) setGradient(p.gradient)
    if (p.angle !== undefined) setAngle(p.angle)
    if (p.eyeColor !== undefined) { setSepEye(p.eyeColor !== ''); if (p.eyeColor) setEyeColor(p.eyeColor) }
    if (p.bg) { setBg(p.bg); setTransparent(false) }
  }

  const downloadSvg = () => { if (built.svg) downloadBlob(new Blob([qrSvg(makeMatrix(text, useEcl), style, 1024)], { type: 'image/svg+xml' }), 'qr-art.svg') }
  const downloadPng = async () => {
    setError('')
    try {
      const c = await rasterize(built.svg, png, false)
      const b = await canvasToBlob(c, 'image/png')
      if (b) downloadBlob(b, `qr-art-${png}.png`); else setError('Could not create the PNG.')
    } catch { setError('Could not create the PNG.') }
  }

  return (
    <Stage>
      <Scroll>
        <Column width="xl">
          <header>
            <h1 className="font-serif text-2xl font-semibold">Styled QR Art Designer</h1>
            <p className="mt-1 text-sm text-d-muted">Restyle a QR code with module shapes, eye styles, gradients and a centre badge, then export SVG or PNG. It changes only how the code looks, never what it says, and fancy styles can scan worse: always test with a real phone before printing.</p>
          </header>

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Presets">
                {PRESETS.map((p) => <Chip key={p.name} on={false} onClick={() => apply(p.style)}>{p.name}</Chip>)}
              </div>
              <div className="flex justify-center rounded-d border border-d-border p-4 sm:p-8" style={{ background: 'repeating-conic-gradient(var(--d-border) 0 25%, transparent 0 50%) 50% / 16px 16px' }}>
                {built.svg
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={dataUri(built.svg)} alt="QR code preview" className="aspect-square w-full max-w-md rounded-d shadow-md" />
                  : <div className="flex aspect-square w-full max-w-md items-center justify-center p-6 text-center text-sm text-d-muted">{built.err}</div>}
              </div>
              {built.err && built.svg === '' && text.trim() !== '' && <Notice tone="error">{built.err}</Notice>}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={!built.svg ? 'rounded-d border border-d-border px-2 py-1 text-d-muted' : scan === 'ok' ? 'rounded-d border border-emerald-600/40 bg-emerald-600/10 px-2 py-1 text-emerald-800 dark:text-emerald-200' : scan === 'fail' ? 'rounded-d border border-red-600/40 bg-red-600/10 px-2 py-1 text-red-800 dark:text-red-200' : 'rounded-d border border-d-border px-2 py-1 text-d-muted'}>
                  {!built.svg ? 'Scan check idle' : scan === 'busy' ? <><Loader2 className="mr-1 inline h-3 w-3 animate-spin" aria-hidden />Scan check running</> : scan === 'ok' ? <><ScanLine className="mr-1 inline h-3 w-3" aria-hidden />Scan check: OK</> : scan === 'fail' ? <><ScanLine className="mr-1 inline h-3 w-3" aria-hidden />Scan check: failed, simplify the style</> : 'Scan check idle'}
                </span>
                <span className="text-d-muted">Decoded by a software reader. Phones differ, so test-scan the printed result.</span>
              </div>
              <p className="text-xs text-d-muted">{built.modules ? `${built.modules} x ${built.modules} modules · error correction ${useEcl}${useEcl !== ecl ? ' (raised for the badge)' : ''} · ${formatBytes(new Blob([built.svg]).size)} SVG` : ''}</p>
            </div>

            <aside className="flex flex-col gap-4 rounded-d border border-d-border bg-d-surface p-4">
              <Section title="Content">
                <label className="flex flex-col gap-1 text-sm font-medium">Text or link
                  <TextInput value={text} onChange={(e) => setText(e.target.value)} placeholder="https://example.com" maxLength={1000} />
                </label>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-d-muted">Error correction</span>
                  <Seg label="Error correction level" value={useEcl} onChange={(v) => setEcl(v)} options={(['L', 'M', 'Q', 'H'] as Ecl[]).map((v) => ({ value: v, label: v }))} />
                </div>
                {hasBadge && <p className="text-xs text-d-muted">Raised to H because a centre badge hides some modules.</p>}
              </Section>

              <Section title="Shapes">
                <p className="text-xs text-d-muted">Modules</p>
                <div className="overflow-x-auto"><Seg label="Module shape" value={shape} onChange={setShape} options={SHAPES} /></div>
                <p className="text-xs text-d-muted">Corner eyes</p>
                <Seg label="Eye style" value={eye} onChange={setEye} options={EYES} />
              </Section>

              <Section title="Colours">
                <Color label="Foreground" value={fg} onChange={setFg} />
                <Switch checked={gradient} onChange={setGradient} label="Gradient" />
                {gradient && (
                  <>
                    <Color label="Second colour" value={fg2} onChange={setFg2} />
                    <NumberSlider showLabel label="Gradient angle" value={angle} onChange={setAngle} min={0} max={360} step={5} unit="deg" />
                  </>
                )}
                <Switch checked={sepEye} onChange={setSepEye} label="Separate eye colour" />
                {sepEye && <Color label="Eye colour" value={eyeColor} onChange={setEyeColor} />}
                <Switch checked={transparent} onChange={setTransparent} label="Transparent background" />
                {!transparent && <Color label="Background" value={bg} onChange={setBg} />}
                <NumberSlider showLabel label="Quiet zone" value={margin} onChange={setMargin} min={0} max={8} unit="modules" />
                {margin < 4 && <p className="text-xs text-amber-700 dark:text-amber-300">Scanners expect at least 4 modules of empty border.</p>}
                <p className={contrast.ratio < 4 || contrast.inverted ? 'text-xs font-medium text-red-700 dark:text-red-300' : 'text-xs text-d-muted'}>
                  Contrast {contrast.ratio.toFixed(1)}:1{contrast.ratio < 4 ? ' is too low, use a darker foreground or lighter background' : ' is fine'}{contrast.inverted ? '. Light code on dark background: many scanners cannot read inverted codes.' : '.'}
                  {transparent && ' Transparent is judged against white.'}
                </p>
              </Section>

              <Section title="Centre badge">
                <Seg label="Badge type" value={badgeKind} onChange={setBadgeKind} options={[{ value: 'none', label: 'None' }, { value: 'text', label: 'Letters' }, { value: 'image', label: 'Logo' }]} />
                {badgeKind === 'text' && (
                  <>
                    <label className="flex flex-col gap-1 text-sm">Up to 3 letters
                      <TextInput value={badgeText} maxLength={3} onChange={(e) => setBadgeText(e.target.value)} className="w-24" />
                    </label>
                    <Color label="Letter colour" value={badgeInk} onChange={setBadgeInk} />
                  </>
                )}
                {badgeKind === 'image' && (
                  <div className="flex items-center gap-2">
                    <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-d border border-d-border bg-d-raised px-3 text-sm focus-within:outline-2 focus-within:outline-d-accent hover:bg-d-border/40">
                      <Upload className="h-4 w-4" aria-hidden />{logo ? 'Replace logo' : 'Choose logo'}
                      <input type="file" accept="image/*" className="sr-only" onChange={(e) => { pickLogo(e.target.files?.[0]); e.target.value = '' }} />
                    </label>
                    {logo && <Btn size="sm" variant="quiet" onClick={() => { setLogo(''); setBadgeKind('none') }}><X className="h-3.5 w-3.5" aria-hidden /> Remove</Btn>}
                  </div>
                )}
                {badgeKind !== 'none' && (
                  <>
                    <NumberSlider showLabel label={`Badge size (max ${MAX_BADGE_PCT}% so it stays scannable)`} value={badgePct} onChange={setBadgePct} min={8} max={MAX_BADGE_PCT} unit="%" />
                    <Color label="Badge background" value={badgeBg} onChange={setBadgeBg} />
                  </>
                )}
              </Section>

              <Section title="Export">
                {error && <Notice tone="error">{error}</Notice>}
                <Seg label="PNG size" value={String(png) as '512' | '1024' | '2048'} onChange={(v) => setPng(Number(v) as 512 | 1024 | 2048)} options={[{ value: '512', label: '512 px' }, { value: '1024', label: '1024 px' }, { value: '2048', label: '2048 px' }]} />
                <div className="flex flex-wrap gap-2">
                  <Btn variant="primary" onClick={downloadPng} disabled={!built.svg}><Download className="h-4 w-4" aria-hidden /> PNG</Btn>
                  <Btn onClick={downloadSvg} disabled={!built.svg}><FileCode2 className="h-4 w-4" aria-hidden /> SVG</Btn>
                  <CopyBtn value={built.svg} label="Copy SVG" />
                </div>
                <p className="text-xs text-d-muted">SVG draws all modules as one path. Badge letters use a system font, so convert them to outlines in a vector editor before sending to print.</p>
              </Section>
            </aside>
          </div>
        </Column>
      </Scroll>
    </Stage>
  )
}
