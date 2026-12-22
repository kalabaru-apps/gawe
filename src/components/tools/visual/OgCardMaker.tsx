'use client'

/** Social OG Card Composer — canvas + sidebar form (layout follows fantas.si). Rendering lives in @/lib/og-card. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Upload, Trash2, Sun, Moon, Download, FileCode2, RotateCcw } from 'lucide-react'
import { Btn, TextArea, Switch, Seg } from '@/components/domain'
import { downloadBlob, loadImage } from '@/lib/imaging'
import { DEFAULT_CONFIG, PALETTES, SIZES, TEMPLATES, cardSvg, drawCard, type CardConfig, type SizeKey, type Template } from '@/lib/og-card'

const input = 'mt-1 w-full rounded-d border border-d-border bg-d-surface px-2 py-1.5 text-xs text-d-ink focus:border-d-accent focus:outline-none'

/** Collapsible sidebar section. Native <details> keeps it keyboard and screen-reader friendly. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details open className="group rounded-xl border border-d-border bg-d-raised">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-xs font-semibold text-d-ink">
        {title}
        <span aria-hidden className="text-d-muted transition group-open:rotate-180">▾</span>
      </summary>
      <div className="flex flex-col gap-2.5 px-3 pb-3">{children}</div>
    </details>
  )
}

/** Small live render of one template, so users see the look before picking it. */
function TemplateThumb({ cfg, template, logo, width = 240 }: { cfg: CardConfig; template: Template; logo: HTMLImageElement | null; width?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const height = Math.round((width * SIZES.og.h) / SIZES.og.w)
  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const scale = c.width / SIZES.og.w
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    drawCard(ctx, { ...cfg, template, size: 'og' }, logo)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
  }, [cfg, template, logo, width, height])
  return <canvas ref={ref} width={width} height={height} className="block w-full rounded-md" aria-hidden />
}

export default function OgCardMaker() {
  const [cfg, setCfg] = useState<CardConfig>(DEFAULT_CONFIG)
  const [logo, setLogo] = useState<HTMLImageElement | null>(null)
  const [logoName, setLogoName] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const logoUrl = useRef<string | null>(null)

  const patch = (p: Partial<CardConfig>) => setCfg((c) => ({ ...c, ...p }))
  const { w, h } = SIZES[cfg.size]
  const dark = cfg.theme === 'dark'

  useEffect(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    c.width = w
    c.height = h
    drawCard(ctx, cfg, logo)
  }, [cfg, logo, w, h])

  useEffect(() => () => { if (logoUrl.current) URL.revokeObjectURL(logoUrl.current) }, [])

  const onLogo = async (file: File | undefined) => {
    if (!file) return
    try {
      const img = await loadImage(file)
      if (logoUrl.current) URL.revokeObjectURL(logoUrl.current)
      logoUrl.current = img.src
      setLogo(img)
      setLogoName(file.name)
    } catch {
      setLogoName('Could not load that image')
    }
  }
  const clearLogo = () => {
    if (logoUrl.current) URL.revokeObjectURL(logoUrl.current)
    logoUrl.current = null
    setLogo(null)
    setLogoName('')
  }

  const baseName = `${cfg.domain.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'og-card'}-${w}x${h}`
  const exportPng = () => {
    canvas.current?.toBlob((b) => { if (b) downloadBlob(b, `${baseName}.png`) }, 'image/png')
  }
  const exportSvg = () => {
    downloadBlob(new Blob([cardSvg(cfg)], { type: 'image/svg+xml;charset=utf-8' }), `${baseName}.svg`)
  }
  const reset = () => { setCfg(DEFAULT_CONFIG); clearLogo() }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-d-surface text-d-ink">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-d-border bg-d-raised px-4 py-2">
        <p className="hidden min-w-0 text-xs text-d-muted sm:block">
          Pick a template, edit the text, export PNG or SVG at <span className="font-mono text-d-ink">{w}×{h}px</span>.
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <Btn size="sm" onClick={() => patch({ theme: dark ? 'light' : 'dark' })} aria-label={`Switch to ${dark ? 'light' : 'dark'} theme`}>
            {dark ? <Sun className="h-3.5 w-3.5" aria-hidden /> : <Moon className="h-3.5 w-3.5" aria-hidden />}
            {dark ? 'Light' : 'Dark'}
          </Btn>
          <Btn size="sm" onClick={reset}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset
          </Btn>
          <Btn size="sm" onClick={exportSvg}>
            <FileCode2 className="h-3.5 w-3.5" aria-hidden /> SVG
          </Btn>
          <Btn size="sm" variant="primary" onClick={exportPng}>
            <Download className="h-3.5 w-3.5" aria-hidden /> Export PNG
          </Btn>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <main className="order-1 flex shrink-0 flex-col items-center justify-start gap-3 overflow-y-auto border-b border-d-border bg-d-surface p-3 sm:p-5 lg:order-2 lg:flex-1 lg:border-b-0">
          <div className="flex w-full max-w-4xl flex-col items-center gap-2">
            <div className="relative w-full overflow-hidden rounded-xl border border-d-border bg-d-raised shadow-lg" style={{ aspectRatio: `${w} / ${h}`, maxHeight: '100%' }}>
              <canvas ref={canvas} width={w} height={h} className="block h-full w-full" aria-label={`Card preview, ${w} by ${h} pixels`} />
            </div>
            <p className="font-mono text-[11px] text-d-muted">Canvas: {w} × {h} px</p>
          </div>

          <figure className="hidden w-full max-w-md rounded-xl border border-d-border bg-d-raised p-3 text-xs lg:block" aria-label="Link preview">
            <figcaption className="mb-2 text-[11px] font-medium uppercase tracking-wide text-d-muted">How the link looks when shared</figcaption>
            <div className="overflow-hidden rounded-lg border border-d-border bg-d-surface">
              <TemplateThumb cfg={cfg} template={cfg.template} logo={logo} width={360} />
              <div className="flex flex-col gap-0.5 p-2.5">
                <span className="truncate text-[10px] uppercase text-d-muted">{cfg.domain || 'example.com'}</span>
                <span className="line-clamp-2 font-semibold">{cfg.title || 'Your headline'}</span>
                <span className="line-clamp-2 text-d-muted">{cfg.subtitle}</span>
              </div>
            </div>
          </figure>
        </main>

        <aside className="order-2 min-h-0 w-full space-y-3 overflow-y-auto border-d-border bg-d-raised/60 p-3 text-xs lg:order-1 lg:w-80 lg:flex-none lg:border-r">
          <Section title="Canvas size & template">
            <Seg label="Canvas size" value={cfg.size} onChange={(v: SizeKey) => patch({ size: v })} options={(Object.keys(SIZES) as SizeKey[]).map((k) => ({ value: k, label: SIZES[k].label }))} />
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Template">
              {TEMPLATES.map((t) => {
                const on = cfg.template === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => patch({ template: t.id })}
                    className={`cursor-pointer overflow-hidden rounded-lg border-2 bg-d-surface text-left transition ${on ? 'border-d-accent' : 'border-transparent hover:border-d-border'}`}
                  >
                    <TemplateThumb cfg={cfg} template={t.id} logo={logo} />
                    <div className="px-2 py-1.5">
                      <div className="font-medium leading-tight">{t.name}</div>
                      <div className="text-[11px] leading-snug text-d-muted">{t.description}</div>
                    </div>
                  </button>
                )
              })}
            </div>
            <Switch checked={cfg.showPattern} onChange={(v) => patch({ showPattern: v })} label="Decorative grid / frame" />
          </Section>

          <Section title="Card content">
            <label className="block">
              <span className="text-d-muted">Headline</span>
              <TextArea rows={2} value={cfg.title} onChange={(e) => patch({ title: e.target.value })} className="mt-1 p-2 text-xs" />
            </label>
            <label className="block">
              <span className="text-d-muted">Subtitle / summary</span>
              <TextArea rows={2} value={cfg.subtitle} onChange={(e) => patch({ subtitle: e.target.value })} className="mt-1 p-2 text-xs" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-d-muted">Domain</span>
                <input type="text" value={cfg.domain} onChange={(e) => patch({ domain: e.target.value })} className={`${input} font-mono`} />
              </label>
              <label className="block">
                <span className="text-d-muted">Top pill tag</span>
                <input type="text" value={cfg.badge} onChange={(e) => patch({ badge: e.target.value })} className={input} />
              </label>
            </div>
            <label className="block">
              <span className="text-d-muted">Author / handle</span>
              <input type="text" value={cfg.author} onChange={(e) => patch({ author: e.target.value })} className={input} />
            </label>
          </Section>

          <Section title="Colors & logo">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-2">
                <input type="color" aria-label="Accent color" value={cfg.accentColor} onChange={(e) => patch({ accentColor: e.target.value })} className="h-7 w-9 cursor-pointer rounded border border-d-border bg-transparent" />
                <span>Accent</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="color" aria-label="Secondary color" value={cfg.secondaryColor} onChange={(e) => patch({ secondaryColor: e.target.value })} className="h-7 w-9 cursor-pointer rounded border border-d-border bg-transparent" />
                <span>Secondary</span>
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PALETTES.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => patch({ accentColor: p.accent, secondaryColor: p.secondary })}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-d-border px-2 py-1 text-[11px] hover:border-d-accent"
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: `linear-gradient(135deg, ${p.accent}, ${p.secondary})` }} />
                  {p.name}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <label className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-d border border-d-border bg-d-surface px-2 py-1.5 hover:border-d-accent">
                <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">{logoName || 'Upload logo (optional)'}</span>
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void onLogo(e.target.files?.[0]); e.target.value = '' }} />
              </label>
              {logo && (
                <button type="button" aria-label="Remove logo" onClick={clearLogo} className="min-h-[36px] cursor-pointer rounded-d border border-d-border px-2.5 text-red-600 hover:border-red-400 dark:text-red-300">
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              )}
            </div>
          </Section>
        </aside>
      </div>
    </div>
  )
}
