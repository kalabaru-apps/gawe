'use client'

/** Email Signature HTML Generator: four table-based layouts, rich copy, HTML copy and download. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Download, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, TextArea, Select, Seg, Btn, IconBtn, CopyBtn, Section, Notice } from '@/components/domain'
import { downloadBlob } from '@/lib/imaging'
import { FONTS, SAMPLE, buildSignature, signatureText, normUrl, type SigData, type SigLayout, type Social } from '@/lib/docs/emailsig'

const LAYOUTS: { value: SigLayout; label: string; note: string }[] = [
  { value: 'classic', label: 'Classic', note: 'Stacked' },
  { value: 'split', label: 'Split', note: 'Logo left, divider' },
  { value: 'compact', label: 'Compact', note: 'One line' },
  { value: 'banner', label: 'Banner', note: 'Coloured bar' },
]

function Thumb({ kind, accent }: { kind: SigLayout; accent: string }) {
  const bar = 'h-1.5 rounded-full bg-d-muted/50'
  const img = <span className="h-6 w-6 shrink-0 rounded-sm bg-d-muted/40" />
  return (
    <span aria-hidden className="flex h-14 w-full items-center rounded-d bg-white p-2 dark:bg-white/90">
      {kind === 'classic' && (
        <span className="flex w-full flex-col gap-1">
          {img}
          <span className="h-2 w-1/2 rounded-full" style={{ background: accent }} />
          <span className={`${bar} w-3/4`} />
        </span>
      )}
      {kind === 'split' && (
        <span className="flex w-full items-center gap-2">
          {img}
          <span className="h-8 w-0.5" style={{ background: accent }} />
          <span className="flex flex-1 flex-col gap-1"><span className="h-2 w-2/3 rounded-full" style={{ background: accent }} /><span className={bar} /></span>
        </span>
      )}
      {kind === 'compact' && <span className="flex w-full items-center gap-1"><span className="h-2 w-6 rounded-full" style={{ background: accent }} /><span className={`${bar} flex-1`} /></span>}
      {kind === 'banner' && (
        <span className="flex w-full flex-col gap-1">
          <span className="h-4 w-full rounded-sm" style={{ background: accent }} />
          <span className={`${bar} w-3/4`} />
        </span>
      )}
    </span>
  )
}

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d)

function restore(s?: Record<string, unknown>): SigData {
  const d = (s?.sig ?? {}) as Partial<SigData>
  const has = s?.sig && typeof s.sig === 'object'
  if (!has) return SAMPLE
  const socials = Array.isArray(d.socials) ? (d.socials as Social[]).filter((x) => x && typeof x === 'object').slice(0, 5).map((x) => ({ label: str(x.label, ''), url: str(x.url, '') })) : []
  return {
    name: str(d.name, ''), title: str(d.title, ''), company: str(d.company, ''), phone: str(d.phone, ''), mobile: str(d.mobile, ''),
    email: str(d.email, ''), website: str(d.website, ''), address: str(d.address, ''), socials,
    image: str(d.image, ''), imageW: num(d.imageW, 96), imageH: num(d.imageH, 96), disclaimer: str(d.disclaimer, ''),
    accent: str(d.accent, SAMPLE.accent), font: d.font && d.font in FONTS ? d.font : 'Arial', size: num(d.size, 14),
    layout: LAYOUTS.some((l) => l.value === d.layout) ? (d.layout as SigLayout) : 'classic',
  }
}

export default function EmailSignature({ onOutput, initialState }: ToolProps) {
  const [d, setD] = useState<SigData>(() => restore(initialState))
  const [bg, setBg] = useState<'light' | 'dark'>('light')
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const preview = useRef<HTMLDivElement>(null)

  useEffect(() => {
    onOutput({ sig: d }, { length: buildSignature(d).length })
  }, [d, onOutput])

  const html = useMemo(() => buildSignature(d), [d])
  const set = <K extends keyof SigData>(k: K, v: SigData[K]) => setD((x) => ({ ...x, [k]: v }))
  const setSocial = (i: number, p: Partial<Social>) => set('socials', d.socials.map((s, j) => (j === i ? { ...s, ...p } : s)))
  const moveSocial = (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= d.socials.length) return
    const n = [...d.socials]
    ;[n[i], n[j]] = [n[j], n[i]]
    set('socials', n)
  }

  const copyRich = async () => {
    try {
      if (typeof ClipboardItem === 'undefined') throw new Error('no ClipboardItem')
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([signatureText(d)], { type: 'text/plain' }) })])
      setMsg({ tone: 'ok', text: 'Signature copied. Paste it into your email app signature box.' })
    } catch {
      const el = preview.current
      if (el) {
        const range = document.createRange()
        range.selectNodeContents(el)
        const sel = window.getSelection()
        sel?.removeAllRanges()
        sel?.addRange(range)
        const ok = document.execCommand('copy')
        sel?.removeAllRanges()
        if (ok) return setMsg({ tone: 'ok', text: 'Signature copied. Paste it into your email app signature box.' })
      }
      setMsg({ tone: 'error', text: 'Copy was blocked. Use "Copy HTML code" instead.' })
    }
  }

  const bad: string[] = []
  if (d.image.trim() && !normUrl(d.image)) bad.push('Image must be a public web address such as https://example.com/logo.png. Uploaded files and data: links do not show in most email apps.')
  if (d.website.trim() && !normUrl(d.website)) bad.push('Website does not look like a web address, so it is shown as plain text.')
  if (d.email.trim() && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(d.email.trim())) bad.push('Email does not look valid, so it is shown without a link.')
  d.socials.forEach((s) => {
    if ((s.label.trim() || s.url.trim()) && (!s.label.trim() || !normUrl(s.url))) bad.push(`Social link "${s.label || s.url}" needs both a label and a valid web address, or it is left out.`)
  })

  const text = (id: string, label: string, k: keyof SigData, extra?: { type?: string; hint?: string; ph?: string }) => (
    <Field id={id} label={label} hint={extra?.hint}>
      <TextInput id={id} type={extra?.type} placeholder={extra?.ph} value={d[k] as string} onChange={(e) => set(k, e.target.value as never)} className="min-h-11" />
    </Field>
  )

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          Build an email signature as table-based HTML that Gmail, Outlook and Apple Mail display the same way. It does not host images or install the signature for you.
          Saved only in this browser.
        </p>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4">
            <Page className="flex flex-col gap-3 p-4">
              <Section title="Layout">
                <div role="radiogroup" aria-label="Layout" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {LAYOUTS.map((l) => (
                    <button
                      key={l.value}
                      type="button"
                      role="radio"
                      aria-checked={d.layout === l.value}
                      onClick={() => set('layout', l.value)}
                      className={`flex min-h-11 cursor-pointer flex-col gap-1 rounded-d border p-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent ${d.layout === l.value ? 'border-d-accent bg-d-accent/10' : 'border-d-border'}`}
                    >
                      <Thumb kind={l.value} accent={d.accent} />
                      <span className="text-sm font-medium">{l.label}</span>
                      <span className="text-xs text-d-muted">{l.note}</span>
                    </button>
                  ))}
                </div>
              </Section>
            </Page>

            <Page className="flex flex-col gap-3 p-4">
              <Section title="Details">
                <div className="grid gap-3 sm:grid-cols-2">
                  {text('es-name', 'Name', 'name')}
                  {text('es-title', 'Job title', 'title')}
                  {text('es-company', 'Company', 'company')}
                  {text('es-email', 'Email', 'email', { type: 'email' })}
                  {text('es-phone', 'Phone', 'phone', { type: 'tel' })}
                  {text('es-mobile', 'Mobile', 'mobile', { type: 'tel' })}
                  {text('es-website', 'Website', 'website', { ph: 'example.com' })}
                  {text('es-address', 'Address', 'address')}
                </div>
                <p className="text-xs text-d-muted">Empty fields are left out of the signature.</p>
              </Section>
            </Page>

            <Page className="flex flex-col gap-3 p-4">
              <Section
                title={`Social links (${d.socials.length}/5)`}
                actions={<Btn size="lg" disabled={d.socials.length >= 5} onClick={() => set('socials', [...d.socials, { label: '', url: '' }])}><Plus className="h-4 w-4" aria-hidden />Add</Btn>}
              >
                {d.socials.length === 0 && <p className="text-sm text-d-muted">None yet. Add LinkedIn, GitHub, X or any link.</p>}
                {d.socials.map((s, i) => (
                  <div key={i} className="flex flex-wrap items-end gap-2">
                    <Field id={`es-sl-${i}`} label={`Link ${i + 1} label`} className="w-32">
                      <TextInput id={`es-sl-${i}`} value={s.label} onChange={(e) => setSocial(i, { label: e.target.value })} className="min-h-11" placeholder="LinkedIn" />
                    </Field>
                    <Field id={`es-su-${i}`} label={`Link ${i + 1} address`} className="min-w-40 flex-1">
                      <TextInput id={`es-su-${i}`} value={s.url} onChange={(e) => setSocial(i, { url: e.target.value })} className="min-h-11" placeholder="linkedin.com/in/you" />
                    </Field>
                    <IconBtn label={`Move link ${i + 1} up`} className="h-11 w-11" disabled={i === 0} onClick={() => moveSocial(i, -1)}><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                    <IconBtn label={`Move link ${i + 1} down`} className="h-11 w-11" disabled={i === d.socials.length - 1} onClick={() => moveSocial(i, 1)}><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                    <IconBtn label={`Remove link ${i + 1}`} className="h-11 w-11" onClick={() => set('socials', d.socials.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                  </div>
                ))}
              </Section>
            </Page>

            <Page className="flex flex-col gap-3 p-4">
              <Section title="Look">
                {text('es-image', 'Logo or photo address (optional)', 'image', { ph: 'https://example.com/logo.png', hint: 'Must be a public web address. Email apps cannot show uploaded files or data: links.' })}
                <div className="grid grid-cols-2 gap-3">
                  <Field id="es-iw" label="Image width (px)"><TextInput id="es-iw" inputMode="numeric" value={String(d.imageW)} onChange={(e) => set('imageW', Number(e.target.value.replace(/\D/g, '')) || 0)} className="min-h-11" /></Field>
                  <Field id="es-ih" label="Image height (px)"><TextInput id="es-ih" inputMode="numeric" value={String(d.imageH)} onChange={(e) => set('imageH', Number(e.target.value.replace(/\D/g, '')) || 0)} className="min-h-11" /></Field>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field id="es-accent" label="Accent colour">
                    <input id="es-accent" type="color" value={/^#[0-9a-f]{6}$/i.test(d.accent) ? d.accent : '#2563eb'} onChange={(e) => set('accent', e.target.value)} className="h-11 w-full cursor-pointer rounded-d border border-d-border bg-d-raised p-1" />
                  </Field>
                  <Field id="es-font" label="Font">
                    <Select id="es-font" value={d.font} onChange={(e) => set('font', e.target.value)} className="min-h-11">
                      {Object.keys(FONTS).map((f) => <option key={f}>{f}</option>)}
                    </Select>
                  </Field>
                  <Field id="es-size" label="Text size">
                    <Select id="es-size" value={String(d.size)} onChange={(e) => set('size', Number(e.target.value))} className="min-h-11">
                      {[12, 13, 14, 15, 16].map((n) => <option key={n} value={n}>{n}px</option>)}
                    </Select>
                  </Field>
                </div>
                <Field id="es-dis" label="Disclaimer (optional)">
                  <TextArea id="es-dis" rows={3} value={d.disclaimer} onChange={(e) => set('disclaimer', e.target.value)} />
                </Field>
              </Section>
            </Page>
          </div>

          <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-0 lg:self-start">
            <Page className="flex flex-col gap-3 p-4">
              <Section title="Preview" actions={<Seg label="Preview background" value={bg} onChange={setBg} options={[{ value: 'light', label: 'White' }, { value: 'dark', label: 'Dark' }]} />}>
                <div className={`overflow-auto rounded-d border border-d-border p-4 ${bg === 'dark' ? 'bg-[#1f2937]' : 'bg-white'}`}>
                  <div ref={preview} dangerouslySetInnerHTML={{ __html: html }} />
                </div>
                <p className="text-xs text-d-muted">Some email apps invert colours in dark mode. If the dark preview is hard to read, choose a lighter accent colour.</p>
                <div className="flex flex-wrap gap-2">
                  <Btn size="lg" variant="primary" onClick={copyRich}>Copy signature</Btn>
                  <CopyBtn value={html} label="Copy HTML code" size="md" className="min-h-11" />
                  <Btn size="lg" onClick={() => downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), 'signature.html')}><Download className="h-4 w-4" aria-hidden />Download .html</Btn>
                </div>
                {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
                {bad.map((b) => <Notice key={b} tone="info">{b}</Notice>)}
              </Section>
            </Page>

            <Page className="p-4">
              <details>
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-d-accent">How to install it</summary>
                <div className="flex flex-col gap-2 pb-2 text-sm text-d-muted">
                  <p><strong className="text-d-ink">Gmail:</strong> Settings, See all settings, General, Signature. Create new, then paste after clicking Copy signature. Save changes at the bottom.</p>
                  <p><strong className="text-d-ink">Outlook:</strong> File, Options, Mail, Signatures (new Outlook: Settings, Accounts, Signatures). Create new, paste the copied signature, then Save.</p>
                  <p><strong className="text-d-ink">Apple Mail:</strong> Mail, Settings, Signatures. Add one, untick &quot;Always match my default message font&quot;, then paste.</p>
                  <p>If pasting loses the layout, paste the HTML code into a text editor, save it as signature.html, open it in a browser, select everything and copy from there.</p>
                </div>
              </details>
            </Page>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
