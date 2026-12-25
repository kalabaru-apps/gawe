'use client'

/**
 * Brand Guidelines Sheet. Logo clear space and minimum size, colours in HEX, RGB and CMYK, fonts,
 * do and don't lines, exported as a multi-page A4 PDF. It does not check trademarks or registration.
 */

import { useState } from 'react'
import { Download, Plus, Sparkles, Trash2 } from 'lucide-react'
import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont } from 'pdf-lib'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, loadImage, canvasToBlob, baseName } from '@/lib/image/util'
import { clearSpaceBox, mmToPx, hexToRgb, rgbToCmyk, rgbToHex, wrapText, type Box } from '@/lib/uiux/brand'
import { Scroll, Column, Btn, Chip, Seg, Notice, Section, Field, TextInput, TextArea, IconBtn, Empty } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'

interface Colour { id: number; name: string; hex: string }
interface Logo { url: string; name: string; w: number; h: number }

const SAMPLE_LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 120"><circle cx="60" cy="60" r="44" fill="#0f766e"/><circle cx="60" cy="60" r="18" fill="#f0fdfa"/><text x="124" y="74" font-family="Helvetica,Arial,sans-serif" font-size="44" font-weight="700" fill="#111827">Contoh</text></svg>`
const SAMPLE_URL = `data:image/svg+xml;base64,${btoa(SAMPLE_LOGO)}`
const SAMPLE_COLOURS: Colour[] = [
  { id: 1, name: 'Teal', hex: '#0F766E' },
  { id: 2, name: 'Ink', hex: '#111827' },
  { id: 3, name: 'Paper', hex: '#F8FAFC' },
]
let seq = 10

const DO_EXAMPLE = 'Keep clear space on all sides\nUse the approved colours only'
const DONT_EXAMPLE = 'Do not stretch or rotate the logo\nDo not add shadows or outlines'

/** Rasterise any logo (SVG, PNG, JPG) to PNG bytes for pdf-lib, which cannot embed SVG. */
async function logoPngBytes(url: string, maxW = 1000): Promise<{ bytes: Uint8Array; w: number; h: number }> {
  const img = await loadImage(url)
  const nw = img.naturalWidth || 512
  const nh = img.naturalHeight || 512
  const k = Math.min(1, maxW / nw)
  const w = Math.round(nw * k)
  const h = Math.round(nh * k)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  if (!g) throw new Error('canvas')
  g.drawImage(img, 0, 0, w, h)
  const blob = await canvasToBlob(c, 'image/png')
  if (!blob) throw new Error('png')
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h }
}

const toPdfRgb = (hex: string) => {
  const c = hexToRgb(hex)
  return c ? rgb(c[0] / 255, c[1] / 255, c[2] / 255) : rgb(0, 0, 0)
}

interface PdfInput {
  name: string
  logo: Logo | null
  multiple: number
  minMm: number
  colours: Colour[]
  heading: string
  body: string
  dos: string
  donts: string
}

async function buildPdf(d: PdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const A4: [number, number] = [595.28, 841.89]
  const M = 56
  const dim = (c: [number, number, number]) => rgb(c[0] / 255, c[1] / 255, c[2] / 255)
  const ink = dim([17, 24, 39])
  const muted = dim([100, 116, 139])

  const text = (p: PDFPage, s: string, x: number, y: number, size: number, f: PDFFont, color = ink) =>
    p.drawText(s, { x, y, size, font: f, color })
  const paragraph = (p: PDFPage, lines: string[], x: number, y: number, size = 11) => {
    let cy = y
    for (const ln of lines) {
      text(p, ln, x, cy, size, font)
      cy -= size * 1.5
    }
    return cy
  }
  const wrapAll = (s: string, max: number) => s.split('\n').flatMap((ln) => (ln.trim() ? wrapText(ln, max) : []))

  // Page 1: cover with logo and clear space
  const p1 = doc.addPage(A4)
  text(p1, d.name || 'Brand', M, A4[1] - M - 20, 28, bold)
  text(p1, 'Brand guidelines', M, A4[1] - M - 42, 10, font, muted)
  if (d.logo) {
    const logo = await logoPngBytes(d.logo.url)
    const img = await doc.embedPng(logo.bytes)
    const maxW = A4[0] - 2 * M - 80
    const scale = Math.min(maxW / logo.w, 260 / logo.h)
    const lw = logo.w * scale
    const lh = logo.h * scale
    const x = (A4[0] - lw) / 2
    const y = (A4[1] - lh) / 2 + 40
    const box = clearSpaceBox({ w: lw, h: lh }, d.multiple)
    const c = (box.w - lw) / 2
    const ch = (box.h - lh) / 2
    p1.drawRectangle({ x: x - c, y: y - ch, width: box.w, height: box.h, borderColor: muted, borderWidth: 0.75, borderDashArray: [4, 3] })
    p1.drawImage(img, { x, y, width: lw, height: lh })
    text(p1, `Clear space: ${d.multiple}x logo height (dashed area stays empty)`, M, M + 40, 10, font, muted)
  } else {
    text(p1, 'No logo added yet.', M, A4[1] / 2, 12, font, muted)
  }

  // Page 2: minimum size and clear-space rule
  const p2 = doc.addPage(A4)
  text(p2, 'Clear space and minimum size', M, A4[1] - M - 20, 18, bold)
  const minPx = Math.round(mmToPx(d.minMm, 96))
  paragraph(p2, [
    `Clear space: keep ${d.multiple}x the logo height empty on every side.`,
    `Minimum size in print: ${d.minMm} mm wide.`,
    `Minimum size on screen: ${minPx} px wide (at 96 dpi).`,
  ], M, A4[1] - M - 60)

  // Page 3: colours
  const p3 = doc.addPage(A4)
  text(p3, 'Colour palette', M, A4[1] - M - 20, 18, bold)
  let y = A4[1] - M - 60
  for (const c of d.colours) {
    const rgbv = hexToRgb(c.hex)
    if (!rgbv) continue
    p3.drawRectangle({ x: M, y: y - 36, width: 60, height: 40, color: toPdfRgb(c.hex), borderColor: muted, borderWidth: 0.5 })
    text(p3, c.name || 'Colour', M + 76, y + 2, 12, bold)
    const cm = rgbToCmyk(rgbv)
    text(p3, `HEX ${rgbToHex(rgbv).toUpperCase()}   RGB ${rgbv.join(', ')}`, M + 76, y - 14, 10, font)
    text(p3, `CMYK approx. ${cm.join(', ')} (check with the printer's profile)`, M + 76, y - 28, 9, font, muted)
    y -= 60
  }

  // Page 4: typography and do / don't
  const p4 = doc.addPage(A4)
  text(p4, 'Typography', M, A4[1] - M - 20, 18, bold)
  paragraph(p4, [`Heading: ${d.heading || '-'}`, `Body: ${d.body || '-'}`], M, A4[1] - M - 50)
  text(p4, 'Do', M, A4[1] - M - 130, 14, bold)
  paragraph(p4, wrapAll(d.dos, 90).map((l) => `- ${l}`), M, A4[1] - M - 150)
  text(p4, "Don't", M, A4[1] / 2 - 20, 14, bold)
  paragraph(p4, wrapAll(d.donts, 90).map((l) => `- ${l}`), M, A4[1] / 2 - 40)
  text(p4, 'Fictional sample guideline. Not a trademark or legal brand registration.', M, M, 9, font, muted)

  return doc.save()
}

export default function BrandGuide() {
  const tx = useInlineText()
  const [name, setName] = useState('')
  const [logo, setLogo] = useState<Logo | null>(null)
  const [multiple, setMultiple] = useState<0.5 | 1 | 2>(1)
  const [minMm, setMinMm] = useState(20)
  const [colours, setColours] = useState<Colour[]>(SAMPLE_COLOURS)
  const [heading, setHeading] = useState('')
  const [body, setBody] = useState('')
  const [dos, setDos] = useState('')
  const [donts, setDonts] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const pickLogo = (files: File[]) => {
    const f = files[0]
    const r = new FileReader()
    r.onload = async () => {
      try {
        const url = String(r.result)
        const img = await loadImage(url)
        setLogo({ url, name: baseName(f.name), w: img.naturalWidth || 400, h: img.naturalHeight || 120 })
        setError(null)
      } catch {
        setError(tx('This logo could not be read. Use SVG, PNG, or JPG.', 'Logo ini tidak bisa dibaca. Pakai SVG, PNG, atau JPG.'))
      }
    }
    r.readAsDataURL(f)
  }

  const useSample = async () => {
    setLogo({ url: SAMPLE_URL, name: 'sample-logo', w: 400, h: 120 })
    setName(tx('Sample Brand', 'Contoh Brand'))
    setColours(SAMPLE_COLOURS)
    setHeading('Inter')
    setBody('Source Serif 4')
    setDos(DO_EXAMPLE)
    setDonts(DONT_EXAMPLE)
    setError(null)
  }

  const box: Box = logo ? { w: logo.w, h: logo.h } : { w: 400, h: 120 }
  const outer = clearSpaceBox(box, multiple)
  const clearPx = box.h * multiple
  const validColours = colours.filter((c) => hexToRgb(c.hex))

  const exportPdf = async () => {
    setBusy(true)
    setError(null)
    try {
      const bytes = await buildPdf({ name, logo, multiple, minMm, colours: validColours, heading, body, dos, donts })
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${(name || 'brand').replace(/\s+/g, '-').toLowerCase()}-guidelines.pdf`)
    } catch {
      setError(tx('PDF export failed. Try a PNG logo.', 'Ekspor PDF gagal. Coba logo PNG.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold">{tx('Brand Guidelines Sheet', 'Lembar Panduan Brand')}</h2>
          <p className="text-sm text-d-muted">{tx('Builds a short A4 guideline PDF: logo clear space and minimum size, colours in HEX, RGB and CMYK, fonts, and do and don\'t lines.', 'Membuat PDF panduan A4 singkat: area bebas logo dan ukuran minimum, warna dalam HEX, RGB, dan CMYK, font, serta baris boleh dan tidak boleh.')}</p>
          <p className="text-sm text-d-muted">{tx('CMYK is an approximation, and this is not a trademark check.', 'CMYK hanya perkiraan, dan ini bukan pemeriksaan merek dagang.')}</p>
        </header>

        <div className="flex flex-wrap gap-2">
          <span className="self-center text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}:</span>
          <Chip on={false} onClick={useSample}><Sparkles className="mr-1 inline h-3.5 w-3.5" aria-hidden />{tx('Sample brand', 'Contoh brand')}</Chip>
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="flex flex-col gap-5">
            <Section title={tx('Logo and clear space', 'Logo dan area bebas')}>
              <Field label={tx('Brand name', 'Nama brand')} id="bg-name"><TextInput id="bg-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
              <FilePicker accept="image/svg+xml,image/png,image/jpeg" label={tx('Add logo (SVG, PNG or JPG)', 'Tambah logo (SVG, PNG, atau JPG)')} onFiles={pickLogo} />
              <Seg label={tx('Clear space', 'Area bebas')} value={String(multiple) as '0.5' | '1' | '2'} onChange={(v) => setMultiple(Number(v) as 0.5 | 1 | 2)} options={[
                { value: '0.5', label: '0.5x' }, { value: '1', label: '1x' }, { value: '2', label: '2x' },
              ]} />
              <p className="text-xs text-d-muted">{tx(`Clear space = ${multiple}x logo height = ${Math.round(clearPx)} px. Logo ${Math.round(box.w)} x ${Math.round(box.h)} px.`, `Area bebas = ${multiple}x tinggi logo = ${Math.round(clearPx)} px. Logo ${Math.round(box.w)} x ${Math.round(box.h)} px.`)}</p>
              <NumberSlider label={tx('Minimum print width (mm)', 'Lebar minimum cetak (mm)')} value={minMm} onChange={setMinMm} min={5} max={60} unit="mm" showLabel />
              <p className="text-xs text-d-muted">{tx(`Screen minimum about ${Math.round(mmToPx(minMm, 96))} px wide (96 dpi).`, `Minimum layar sekitar ${Math.round(mmToPx(minMm, 96))} px lebar (96 dpi).`)}</p>
              <svg viewBox={`0 0 ${outer.w} ${outer.h}`} role="img" aria-label={tx('Clear space diagram', 'Diagram area bebas')} className="w-full rounded-d border border-d-border bg-d-raised text-d-muted">
                <rect x="0.5" y="0.5" width={outer.w - 1} height={outer.h - 1} fill="none" stroke="currentColor" strokeDasharray="6 4" />
                <image href={logo?.url ?? SAMPLE_URL} x={(outer.w - box.w) / 2} y={(outer.h - box.h) / 2} width={box.w} height={box.h} preserveAspectRatio="xMidYMid meet" />
              </svg>
            </Section>

            <Section title={tx('Typography and rules', 'Tipografi dan aturan')}>
              <Field label={tx('Heading font', 'Font judul')} id="bg-h"><TextInput id="bg-h" value={heading} onChange={(e) => setHeading(e.target.value)} /></Field>
              <Field label={tx('Body font', 'Font isi')} id="bg-b"><TextInput id="bg-b" value={body} onChange={(e) => setBody(e.target.value)} /></Field>
              <Field label={tx('Do (one per line)', 'Boleh (satu per baris)')} id="bg-do"><TextArea id="bg-do" rows={3} value={dos} onChange={(e) => setDos(e.target.value)} /></Field>
              <Field label={tx("Don't (one per line)", 'Tidak boleh (satu per baris)')} id="bg-dont"><TextArea id="bg-dont" rows={3} value={donts} onChange={(e) => setDonts(e.target.value)} /></Field>
            </Section>
          </div>

          <div className="mt-6 flex flex-col gap-5 lg:mt-0">
            <Section title={tx('Colours', 'Warna')} actions={<Btn size="sm" onClick={() => setColours((all) => [...all, { id: ++seq, name: `Colour ${all.length + 1}`, hex: '#808080' }])}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add', 'Tambah')}</Btn>}>
              {colours.length === 0 && <Empty title={tx('No colours', 'Belum ada warna')} />}
              <ul className="flex flex-col gap-3">
                {colours.map((c) => {
                  const rgbv = hexToRgb(c.hex)
                  return (
                    <li key={c.id} className="grid grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
                      <span aria-hidden className="h-11 w-11 rounded-d border border-d-border" style={{ background: rgbv ? rgbToHex(rgbv) : 'transparent' }} />
                      <Field label={tx('Name', 'Nama')} id={`c-n-${c.id}`}><TextInput id={`c-n-${c.id}`} value={c.name} onChange={(e) => setColours((all) => all.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))} /></Field>
                      <Field label="HEX" id={`c-h-${c.id}`} error={rgbv ? undefined : tx('Use #RRGGBB', 'Pakai #RRGGBB')}>
                        <TextInput id={`c-h-${c.id}`} mono value={c.hex} onChange={(e) => setColours((all) => all.map((x) => (x.id === c.id ? { ...x, hex: e.target.value } : x)))} />
                      </Field>
                      <IconBtn label={tx(`Remove ${c.name}`, `Hapus ${c.name}`)} onClick={() => setColours((all) => all.filter((x) => x.id !== c.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                      {rgbv && (
                        <p className="col-span-4 font-mono text-xs text-d-muted">
                          RGB {rgbv.join(', ')} · CMYK≈ {rgbToCmyk(rgbv).join(', ')}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
            </Section>

            <Btn variant="primary" size="lg" disabled={busy} onClick={exportPdf}>
              <Download className="h-4 w-4" aria-hidden />{busy ? tx('Building PDF…', 'Membuat PDF…') : tx('Download guidelines PDF', 'Unduh PDF panduan')}
            </Btn>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
