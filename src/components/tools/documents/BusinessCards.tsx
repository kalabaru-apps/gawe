'use client'

/** Business Card & Badge Sheet. Front/back designs, vCard QR on the back, crop-mark print sheets. */
import { useEffect, useMemo, useState } from 'react'
import { Printer } from 'lucide-react'
import QRCode from 'qrcode'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, TextArea, Select, Seg, Btn, Notice, Section, Switch } from '@/components/domain'
import { PrintSheet } from '@/components/tools/shared/PrintSheet'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { CARD_SIZES, PAPERS, sheetLayout, buildVCard, type CardSizeId, type PaperId } from '@/lib/docs/bizcard'

type Layout = 'classic' | 'centered' | 'band'
type FontId = 'sans' | 'serif' | 'mono'
type SheetMode = 'front' | 'back' | 'both'

interface Data {
  name: string; title: string; company: string; phone: string; email: string; website: string; address: string
  tagline: string; accent: string; font: FontId; layout: Layout; qr: boolean; logo: string
}

const SAMPLE: Data = {
  name: 'Ana Putri', title: 'Product Designer', company: 'Kalabaru Studio', phone: '+62 812 3456 7890', email: 'ana@example.com',
  website: 'https://example.com', address: 'Jl. Merdeka 10, Jakarta', tagline: 'Scan to save my contact', accent: '#1d4ed8',
  font: 'sans', layout: 'classic', qr: true, logo: '',
}
const FONTS: Record<FontId, { label: string; css: string }> = {
  sans: { label: 'Sans-serif', css: 'Arial, Helvetica, sans-serif' },
  serif: { label: 'Serif', css: 'Georgia, "Times New Roman", serif' },
  mono: { label: 'Monospace', css: '"Courier New", Courier, monospace' },
}
const HEX = /^#[0-9a-f]{6}$/i

function Front({ d, size }: { d: Data; size: CardSizeId }) {
  const s = CARD_SIZES[size]
  const base = { containerType: 'inline-size', aspectRatio: `${s.w} / ${s.h}`, width: '100%', fontFamily: FONTS[d.font].css, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' } as const
  const lines = [d.phone, d.email, d.website, d.address].filter((x) => x.trim())
  const logo = d.logo && <img src={d.logo} alt="" className="h-[14cqw] max-w-[24cqw] object-contain" />
  const contact = (align: string) => (
    <ul className={`text-[3.2cqw] leading-snug ${align}`}>{lines.map((l) => <li key={l} className="truncate">{l}</li>)}</ul>
  )
  if (d.layout === 'band') {
    return (
      <div className="flex flex-col overflow-hidden bg-white text-[#1a1f2e]" style={base}>
        <div className="flex items-center justify-between gap-[3cqw] px-[5cqw] py-[3cqw] text-white" style={{ background: d.accent }}>
          <div className="min-w-0"><p className="truncate text-[6cqw] font-bold leading-tight">{d.name}</p><p className="truncate text-[3.6cqw]">{d.title}</p></div>
          {logo}
        </div>
        <div className="flex flex-1 flex-col justify-between px-[5cqw] py-[3cqw]">
          <p className="text-[3.8cqw] font-semibold" style={{ color: d.accent }}>{d.company}</p>
          {contact('')}
        </div>
      </div>
    )
  }
  if (d.layout === 'centered') {
    return (
      <div className="flex flex-col items-center justify-center gap-[1.5cqw] overflow-hidden bg-white px-[5cqw] text-center text-[#1a1f2e]" style={base}>
        {logo}
        <p className="max-w-full truncate text-[6.5cqw] font-bold leading-tight">{d.name}</p>
        <p className="max-w-full truncate text-[3.6cqw]" style={{ color: d.accent }}>{[d.title, d.company].filter(Boolean).join(' · ')}</p>
        <div className="my-[1cqw] h-[0.5cqw] w-[12cqw]" style={{ background: d.accent }} />
        {contact('text-center')}
      </div>
    )
  }
  return (
    <div className="flex overflow-hidden bg-white text-[#1a1f2e]" style={base}>
      <div className="w-[3cqw] shrink-0" style={{ background: d.accent }} />
      <div className="flex min-w-0 flex-1 flex-col justify-between px-[5cqw] py-[4cqw]">
        <div className="flex items-start justify-between gap-[2cqw]">
          <div className="min-w-0"><p className="truncate text-[6.5cqw] font-bold leading-tight">{d.name}</p><p className="truncate text-[3.8cqw]" style={{ color: d.accent }}>{d.title}</p><p className="truncate text-[3.4cqw]">{d.company}</p></div>
          {logo}
        </div>
        {contact('')}
      </div>
    </div>
  )
}

function Back({ d, size, qr }: { d: Data; size: CardSizeId; qr: string }) {
  const s = CARD_SIZES[size]
  const base = { containerType: 'inline-size', aspectRatio: `${s.w} / ${s.h}`, width: '100%', fontFamily: FONTS[d.font].css, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' } as const
  return (
    <div className="flex items-center justify-center gap-[5cqw] overflow-hidden px-[5cqw] text-white" style={{ ...base, background: d.accent }}>
      {d.qr && qr && <img src={qr} alt="QR code with contact details" className="h-[36cqw] w-[36cqw] shrink-0 rounded-[1cqw] bg-white p-[1cqw]" />}
      <div className={`min-w-0 flex-1 ${d.qr && qr ? '' : 'text-center'}`}>
        <p className="text-[5cqw] font-bold leading-tight">{d.company || d.name}</p>
        <p className="mt-[1.5cqw] text-[4cqw] leading-snug opacity-90">{d.tagline}</p>
      </div>
    </div>
  )
}

export default function BusinessCards({ onOutput, initialState }: ToolProps) {
  const [d, setD] = useState<Data>(() => {
    const s = (initialState?.data ?? {}) as Partial<Data>
    return { ...SAMPLE, ...s, accent: HEX.test(String(s.accent)) ? String(s.accent) : SAMPLE.accent }
  })
  const [size, setSize] = useState<CardSizeId>(() => (initialState?.size && String(initialState.size) in CARD_SIZES ? (initialState.size as CardSizeId) : 'us'))
  const [paper, setPaper] = useState<PaperId>(() => (initialState?.paper === 'Letter' ? 'Letter' : 'A4'))
  const [mode, setMode] = useState<SheetMode>('both')
  const [qr, setQr] = useState('')
  const [qrErr, setQrErr] = useState('')
  const [logoErr, setLogoErr] = useState('')
  const set = (p: Partial<Data>) => setD((x) => ({ ...x, ...p }))

  const vcard = useMemo(() => buildVCard(d.name.trim() ? d : { ...d, name: 'Your Name' }), [d])
  useEffect(() => {
    if (!d.qr) return
    let live = true
    QRCode.toDataURL(vcard, { errorCorrectionLevel: 'M', margin: 1, width: 400 })
      .then((u) => { if (live) { setQr(u); setQrErr('') } })
      .catch(() => { if (live) { setQr(''); setQrErr('The contact details are too long for a QR code. Shorten the address or tagline.') } })
    return () => { live = false }
  }, [vcard, d.qr])

  useEffect(() => {
    onOutput({ data: d, size, paper }, { vcardLength: vcard.length })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, size, paper])

  const layout = useMemo(() => sheetLayout(paper, size, size === 'badge' ? 6 : 10, 0), [paper, size])
  const p = PAPERS[paper]

  const loadLogo = (files: File[]) => {
    const f = files[0]
    setLogoErr('')
    if (!f || !f.type.startsWith('image/')) { setLogoErr('Choose an image file (PNG, JPG, SVG or WebP).'); return }
    const url = URL.createObjectURL(f)
    const img = new Image()
    img.onload = () => {
      let max = 400
      let out = ''
      do {
        const k = Math.min(1, max / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k))
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
        out = c.toDataURL('image/png')
        max = Math.round(max * 0.7)
      } while (out.length > 150_000 && max > 40)
      URL.revokeObjectURL(url)
      if (out.length > 150_000) setLogoErr('That logo is too detailed to store. Try a simpler image.')
      else set({ logo: out })
    }
    img.onerror = () => { URL.revokeObjectURL(url); setLogoErr('That image could not be read.') }
    img.src = url
  }

  const pages: ('front' | 'back')[] = mode === 'both' ? ['front', 'back'] : [mode]
  const colorErr = HEX.test(d.accent) ? '' : 'Use a colour like #1d4ed8.'

  return (
    <>
      <Scroll className="print:hidden">
        <Column width="xl">
          <p className="text-sm text-d-muted">
            Design a front and back card or badge, put your contact in a QR code, and print a sheet with crop marks. Does not order printing or check your printer&apos;s margins. Saved only in this browser.
          </p>

          <div className="grid gap-4 lg:grid-cols-[1fr_minmax(0,22rem)]">
            <Page className="order-2 lg:order-1">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="bc-name" label="Name"><TextInput id="bc-name" value={d.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" className="h-11" /></Field>
                <Field id="bc-title" label="Job title"><TextInput id="bc-title" value={d.title} onChange={(e) => set({ title: e.target.value })} autoComplete="off" className="h-11" /></Field>
                <Field id="bc-company" label="Company"><TextInput id="bc-company" value={d.company} onChange={(e) => set({ company: e.target.value })} autoComplete="off" className="h-11" /></Field>
                <Field id="bc-phone" label="Phone"><TextInput id="bc-phone" type="tel" inputMode="tel" value={d.phone} onChange={(e) => set({ phone: e.target.value })} autoComplete="off" className="h-11" /></Field>
                <Field id="bc-email" label="Email"><TextInput id="bc-email" type="email" inputMode="email" value={d.email} onChange={(e) => set({ email: e.target.value })} autoComplete="off" className="h-11" /></Field>
                <Field id="bc-web" label="Website"><TextInput id="bc-web" type="url" inputMode="url" value={d.website} onChange={(e) => set({ website: e.target.value })} autoComplete="off" className="h-11" /></Field>
                <div className="sm:col-span-2"><Field id="bc-addr" label="Address"><TextInput id="bc-addr" value={d.address} onChange={(e) => set({ address: e.target.value })} autoComplete="off" className="h-11" /></Field></div>
                <div className="sm:col-span-2"><Field id="bc-tag" label="Back tagline"><TextArea id="bc-tag" rows={2} value={d.tagline} onChange={(e) => set({ tagline: e.target.value })} /></Field></div>
                <Field id="bc-layout" label="Front layout">
                  <Select id="bc-layout" value={d.layout} onChange={(e) => set({ layout: e.target.value as Layout })} className="h-11">
                    <option value="classic">Classic (side bar)</option><option value="centered">Centered</option><option value="band">Header band</option>
                  </Select>
                </Field>
                <Field id="bc-font" label="Font">
                  <Select id="bc-font" value={d.font} onChange={(e) => set({ font: e.target.value as FontId })} className="h-11">
                    {Object.entries(FONTS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
                  </Select>
                </Field>
                <Field id="bc-accent" label="Accent colour" error={colorErr}>
                  <div className="flex items-center gap-2">
                    <input type="color" aria-label="Pick accent colour" value={HEX.test(d.accent) ? d.accent : '#1d4ed8'} onChange={(e) => set({ accent: e.target.value })} className="h-11 w-14 cursor-pointer rounded border border-d-border bg-transparent" />
                    <TextInput id="bc-accent" value={d.accent} onChange={(e) => set({ accent: e.target.value })} className="h-11" mono />
                  </div>
                </Field>
                <div className="flex flex-col justify-end gap-2">
                  <Switch checked={d.qr} onChange={(v) => set({ qr: v })} label="vCard QR code on the back" />
                </div>
                <div className="sm:col-span-2">
                  <FilePicker accept="image/*" onFiles={loadLogo} label={d.logo ? 'Replace logo' : 'Add a logo (optional)'} hint="Shrunk to under 150 KB. Stays on your device." />
                  {logoErr && <Notice tone="error" className="mt-2">{logoErr}</Notice>}
                  {d.logo && <Btn variant="quiet" size="lg" className="mt-2" onClick={() => set({ logo: '' })}>Remove logo</Btn>}
                </div>
              </div>
            </Page>

            <div className="order-1 flex flex-col gap-3 lg:order-2">
              <Seg label="Card size" value={size} onChange={setSize} options={(Object.keys(CARD_SIZES) as CardSizeId[]).map((k) => ({ value: k, label: k === 'us' ? 'US card' : k === 'eu' ? 'EU card' : 'Badge' }))} className="self-start" />
              <p className="text-xs text-d-muted">{CARD_SIZES[size].label} ({CARD_SIZES[size].w} x {CARD_SIZES[size].h} mm)</p>
              <figure className="max-w-sm"><figcaption className="mb-1 text-xs font-semibold text-d-muted">Front</figcaption><div className="shadow ring-1 ring-d-border"><Front d={d} size={size} /></div></figure>
              <figure className="max-w-sm"><figcaption className="mb-1 text-xs font-semibold text-d-muted">Back</figcaption><div className="shadow ring-1 ring-d-border"><Back d={d} size={size} qr={qr} /></div></figure>
              {qrErr && <Notice tone="error">{qrErr}</Notice>}
            </div>
          </div>

          <Section title="Print sheet">
            <div className="flex flex-wrap items-center gap-3">
              <Seg label="Paper" value={paper} onChange={setPaper} options={[{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }]} />
              <Seg label="Pages" value={mode} onChange={setMode} options={[{ value: 'front', label: 'Front sheet' }, { value: 'back', label: 'Back sheet' }, { value: 'both', label: 'Both' }]} />
              <Btn variant="primary" size="lg" onClick={() => window.print()} disabled={layout.cells.length === 0}><Printer className="h-4 w-4" aria-hidden /> Print / Save as PDF</Btn>
            </div>
            <p className="text-xs text-d-muted">
              {layout.cells.length} per sheet ({layout.cols} x {layout.rows}). Choose Save as PDF in the print dialog and set scale to 100% (Actual size), margins None.
              For double-sided printing choose &quot;flip on long edge&quot;: the back page is mirrored left to right so each back lines up behind its front.
            </p>
            {layout.cells.length === 0 && <Notice tone="error">This size does not fit on {paper}.</Notice>}
          </Section>
        </Column>
      </Scroll>

      <PrintSheet size={paper} orientation="portrait" margin="0">
        {pages.map((side, pi) => (
          <div key={side} className={pi < pages.length - 1 ? 'break-after-page' : ''} style={{ position: 'relative', width: `${p.w}mm`, height: `${p.h - 1}mm`, overflow: 'hidden' }}>
            {layout.cells.map((c) => (
              <div key={`${c.row}-${c.col}`} style={{ position: 'absolute', left: `${side === 'back' ? c.backX : c.x}mm`, top: `${c.y}mm`, width: `${layout.cardW}mm` }}>
                {side === 'front' ? <Front d={d} size={size} /> : <Back d={d} size={size} qr={qr} />}
              </div>
            ))}
            <svg width={`${p.w}mm`} height={`${p.h}mm`} viewBox={`0 0 ${p.w} ${p.h}`} style={{ position: 'absolute', left: 0, top: 0 }} aria-hidden>
              {layout.marks.map((m, i) => <line key={i} x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2} stroke="#000" strokeWidth={0.2} />)}
            </svg>
          </div>
        ))}
      </PrintSheet>
    </>
  )
}
