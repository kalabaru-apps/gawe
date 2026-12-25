'use client'

/** Letterhead & Stationery Designer: live paper preview drawn from the same ops the PDF writer uses. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, ImageDown, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Select, Seg, Btn, Chip, Notice, Switch } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { canvasToBlob, downloadBlob, loadImage } from '@/lib/image/util'
import { downloadBytes } from '@/lib/pdf/pdfjs'
import { PAPERS, PT, composePages, headerOps, type Letterhead, type Measure, type Op } from '@/lib/documents/letterhead'
import { buildLetterheadPdf, makeMeasure } from '@/lib/documents/letterhead-pdf'

const card = 'rounded-d border border-d-border bg-d-raised p-4'
const FAMILY = { helvetica: 'Helvetica, Arial, sans-serif', times: '"Times New Roman", Times, serif', courier: '"Courier New", Courier, monospace' }
const clampN = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d)

type Logo = { img: HTMLImageElement; bytes: Uint8Array; w: number; h: number }

function paint(ctx: CanvasRenderingContext2D, ops: Op[], S: number, font: Letterhead['font'], logo: HTMLImageElement | null) {
  for (const op of ops) {
    if (op.k === 'line') {
      ctx.strokeStyle = op.color; ctx.lineWidth = op.w * S
      ctx.beginPath(); ctx.moveTo(op.x1 * S, op.y1 * S); ctx.lineTo(op.x2 * S, op.y2 * S); ctx.stroke()
    } else if (op.k === 'logo') {
      if (logo) ctx.drawImage(logo, op.x * S, op.y * S, op.w * S, op.h * S)
    } else {
      ctx.fillStyle = op.color
      ctx.font = `${op.bold ? 'bold ' : ''}${op.size * PT * S}px ${FAMILY[font]}`
      ctx.textAlign = op.align
      ctx.textBaseline = 'alphabetic'
      ctx.fillText(op.text, op.x * S, op.y * S)
    }
  }
}

const PRESETS: { key: string; en: string; id: string; v: Partial<Letterhead>; layout: Letterhead['layout'] }[] = [
  { key: 'co', en: 'Company', id: 'Perusahaan', layout: 'left', v: { name: 'PT Maju Bersama', tagline: 'Solusi usaha untuk Anda', address: 'Jl. Merdeka No. 10, Bandung 40111', phone: '022 555 0100', email: 'info@majubersama.example', website: 'majubersama.example', accent: '#1f4e8c', rule: 'line' } },
  { key: 'law', en: 'Law office', id: 'Kantor hukum', layout: 'center', v: { name: 'Kantor Hukum Sentosa & Rekan', tagline: 'Advokat dan Konsultan Hukum', address: 'Jl. Sudirman Kav. 5, Jakarta Selatan 12190', phone: '021 555 0123', email: 'kontak@sentosa.example', website: '', accent: '#3a2a1a', rule: 'double' } },
  { key: 'cafe', en: 'Small shop', id: 'Usaha kecil', layout: 'right', v: { name: 'Kopi Pagi', tagline: 'Kopi lokal, roti hangat', address: 'Jl. Kenanga 3, Yogyakarta', phone: '0812 0000 0000', email: 'halo@kopipagi.example', website: '', accent: '#9a4a1a', rule: 'thick' } },
]

export default function LetterheadDesigner({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const s = (initialState ?? {}) as Record<string, unknown>
  const [lh, setLh] = useState<Letterhead>(() => ({
    name: 'PT Maju Bersama', tagline: 'Solusi usaha untuk Anda', address: 'Jl. Merdeka No. 10, Bandung 40111', phone: '022 555 0100', email: 'info@majubersama.example', website: 'majubersama.example', npwp: '',
    accent: /^#[0-9a-f]{6}$/i.test(str(s.accent, '')) ? str(s.accent, '') : '#1f4e8c',
    layout: (['left', 'center', 'right'] as const).find((x) => x === s.layout) ?? 'left',
    rule: (['none', 'line', 'double', 'thick'] as const).find((x) => x === s.rule) ?? 'line',
    footerLine: s.footerLine !== false, footerText: '',
    paper: (['a4', 'letter', 'f4'] as const).find((x) => x === s.paper) ?? 'a4',
    font: (['helvetica', 'times', 'courier'] as const).find((x) => x === s.font) ?? 'helvetica',
    logo: null, logoH: 18, contHeader: true,
    margin: typeof s.margin === 'number' ? clampN(s.margin, 10, 35) : 20,
  }))
  const [body, setBody] = useState(() => tx(
    'Bandung, 25 December 2026\n\nDear Sir or Madam,\n\nThis is where your letter goes. Type or paste plain text, and it flows under the letterhead with page breaks.\n\nSincerely,\n\nYour name',
    'Bandung, 25 Desember 2026\n\nYth. Bapak/Ibu,\n\nDi sini isi surat Anda. Ketik atau tempel teks biasa, lalu teks mengalir di bawah kop surat lengkap dengan pindah halaman.\n\nHormat kami,\n\nNama Anda',
  ))
  const [logo, setLogo] = useState<Logo | null>(null)
  const [measure, setMeasure] = useState<Measure | null>(null)
  const [pageIdx, setPageIdx] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const set = <K extends keyof Letterhead>(k: K, v: Letterhead[K]) => setLh((o) => ({ ...o, [k]: v }))
  const cfg = useMemo<Letterhead>(() => ({ ...lh, logo: logo ? { w: logo.w, h: logo.h } : null }), [lh, logo])

  useEffect(() => {
    let live = true
    makeMeasure(lh.font).then((m) => { if (live) setMeasure(() => m) })
    return () => { live = false }
  }, [lh.font])

  useEffect(() => { onOutput({ accent: lh.accent, layout: lh.layout, rule: lh.rule, footerLine: lh.footerLine, paper: lh.paper, font: lh.font, margin: lh.margin }, {}) }, [lh.accent, lh.layout, lh.rule, lh.footerLine, lh.paper, lh.font, lh.margin, onOutput])

  const idLoc = tx('0', '1') === '1'
  const contLabel = useMemo(() => (n: number) => (idLoc ? `Hal. ${n}` : `Page ${n}`), [idLoc])
  const composed = useMemo(() => (measure ? composePages(cfg, body, measure, contLabel) : null), [cfg, body, measure, contLabel])
  const pages = composed?.pages ?? []
  const idx = Math.min(pageIdx, Math.max(0, pages.length - 1))
  const P = PAPERS[lh.paper]
  const S = 3

  useEffect(() => {
    const cv = canvasRef.current
    if (!cv || !composed) return
    cv.width = Math.round(P.w * S); cv.height = Math.round(P.h * S)
    const ctx = cv.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height)
    paint(ctx, composed.pages[idx] ?? [], S, lh.font, logo?.img ?? null)
  }, [composed, idx, P, lh.font, logo])

  async function pickLogo(files: File[]) {
    const f = files[0]
    if (!f) return
    setError('')
    const url = URL.createObjectURL(f)
    try {
      const raw = await loadImage(url)
      const k = Math.min(1, 800 / Math.max(raw.naturalWidth, raw.naturalHeight))
      const cv = document.createElement('canvas')
      cv.width = Math.max(1, Math.round(raw.naturalWidth * k)); cv.height = Math.max(1, Math.round(raw.naturalHeight * k))
      cv.getContext('2d')!.drawImage(raw, 0, 0, cv.width, cv.height)
      const blob = await canvasToBlob(cv, 'image/png')
      if (!blob) throw new Error('png')
      const img = await loadImage(URL.createObjectURL(blob))
      setLogo({ img, bytes: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height })
    } catch {
      setError(tx('This image could not be read. Try a PNG or JPG file.', 'Gambar tidak bisa dibaca. Coba berkas PNG atau JPG.'))
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  async function exportPdf() {
    setBusy(true); setError('')
    try {
      const r = await buildLetterheadPdf(cfg, body, logo ? { bytes: logo.bytes, png: true } : null, contLabel)
      downloadBytes(r.bytes, 'letterhead.pdf')
    } catch { setError(tx('Could not build the PDF.', 'PDF tidak bisa dibuat.')) } finally { setBusy(false) }
  }

  async function exportStrip() {
    if (!measure) return
    setBusy(true); setError('')
    try {
      const h = headerOps(cfg, measure)
      const k = 8
      const cv = document.createElement('canvas')
      cv.width = Math.round(P.w * k); cv.height = Math.round((h.endY + 4) * k)
      const ctx = cv.getContext('2d')!
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height)
      paint(ctx, h.ops, k, lh.font, logo?.img ?? null)
      const blob = await canvasToBlob(cv, 'image/png')
      if (blob) downloadBlob(blob, 'letterhead-header.png')
    } finally { setBusy(false) }
  }

  const noName = !lh.name.trim()
  const replaced = composed?.replaced ?? 0

  return (
    <Scroll>
      <Column width="xl">
        <div className="text-sm text-d-muted">
          <p>{tx('Design a letterhead, see it on paper, and export a blank letterhead PDF or a letter with your text under it.', 'Rancang kop surat, lihat di kertas, lalu ekspor PDF kop kosong atau surat dengan teks Anda di bawahnya.')}</p>
          <p>{tx('Not done: only the built-in PDF fonts (Latin letters). No Word (.docx) export; use the PNG header strip there.', 'Belum ada: hanya font bawaan PDF (huruf Latin). Tidak ada ekspor Word (.docx); pakai gambar PNG kop untuk Word.')}</p>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
              {PRESETS.map((p) => <Chip key={p.key} on={false} onClick={() => setLh((o) => ({ ...o, ...p.v, layout: p.layout }))}>{tx(p.en, p.id)}</Chip>)}
            </div>
            <section className={`${card} flex flex-col gap-3`}>
              <Field label={tx('Name', 'Nama')} id="lh-name"><TextInput id="lh-name" value={lh.name} onChange={(e) => set('name', e.target.value)} /></Field>
              <Field label={tx('Tagline', 'Slogan')} id="lh-tag"><TextInput id="lh-tag" value={lh.tagline} onChange={(e) => set('tagline', e.target.value)} /></Field>
              <Field label={tx('Address', 'Alamat')} id="lh-addr"><TextInput id="lh-addr" value={lh.address} onChange={(e) => set('address', e.target.value)} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={tx('Phone', 'Telepon')} id="lh-tel"><TextInput id="lh-tel" value={lh.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
                <Field label="Email" id="lh-mail"><TextInput id="lh-mail" value={lh.email} onChange={(e) => set('email', e.target.value)} /></Field>
                <Field label="Website" id="lh-web"><TextInput id="lh-web" value={lh.website} onChange={(e) => set('website', e.target.value)} /></Field>
                <Field label={tx('Tax ID (NPWP), optional', 'NPWP (opsional)')} id="lh-npwp"><TextInput id="lh-npwp" value={lh.npwp} onChange={(e) => set('npwp', e.target.value)} /></Field>
              </div>
            </section>
            <section className={`${card} flex flex-col gap-3`}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={tx('Layout', 'Tata letak')} id="lh-layout">
                  <Select id="lh-layout" value={lh.layout} onChange={(e) => set('layout', e.target.value as Letterhead['layout'])}>
                    <option value="left">{tx('Logo left', 'Logo kiri')}</option><option value="center">{tx('Centered', 'Tengah')}</option><option value="right">{tx('Logo right', 'Logo kanan')}</option>
                  </Select>
                </Field>
                <Field label={tx('Header rule', 'Garis kop')} id="lh-rule">
                  <Select id="lh-rule" value={lh.rule} onChange={(e) => set('rule', e.target.value as Letterhead['rule'])}>
                    <option value="none">{tx('None', 'Tanpa garis')}</option><option value="line">{tx('Single line', 'Garis tunggal')}</option><option value="double">{tx('Double line', 'Garis ganda')}</option><option value="thick">{tx('Thick bar', 'Garis tebal')}</option>
                  </Select>
                </Field>
                <Field label={tx('Paper', 'Kertas')} id="lh-paper">
                  <Select id="lh-paper" value={lh.paper} onChange={(e) => set('paper', e.target.value as Letterhead['paper'])}>
                    {(Object.keys(PAPERS) as (keyof typeof PAPERS)[]).map((k) => <option key={k} value={k}>{PAPERS[k].name} ({PAPERS[k].w} x {PAPERS[k].h} mm)</option>)}
                  </Select>
                </Field>
                <Field label={tx('Font', 'Font')} id="lh-font">
                  <Select id="lh-font" value={lh.font} onChange={(e) => set('font', e.target.value as Letterhead['font'])}>
                    <option value="helvetica">Helvetica (sans)</option><option value="times">Times (serif)</option><option value="courier">Courier (mono)</option>
                  </Select>
                </Field>
                <Field label={tx('Accent colour', 'Warna aksen')} id="lh-accent">
                  <input id="lh-accent" type="color" value={lh.accent} onChange={(e) => set('accent', e.target.value)} className="h-11 w-full cursor-pointer rounded-d border border-d-border bg-d-raised p-1" />
                </Field>
                <Field label={tx('Margin (mm)', 'Margin (mm)')} id="lh-margin">
                  <TextInput id="lh-margin" type="number" inputMode="decimal" min={10} max={35} value={lh.margin} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) set('margin', clampN(n, 10, 35)) }} />
                </Field>
                <Field label={tx('Logo height (mm)', 'Tinggi logo (mm)')} id="lh-logoh">
                  <TextInput id="lh-logoh" type="number" inputMode="decimal" min={8} max={40} value={lh.logoH} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) set('logoH', clampN(n, 8, 40)) }} />
                </Field>
              </div>
              {logo ? (
                <div className="flex items-center gap-3">
                  <span className="rounded-sm border border-d-border bg-white p-1"><img src={logo.img.src} alt={tx('Your logo', 'Logo Anda')} className="h-10 w-auto" /></span>
                  <Btn variant="danger" onClick={() => setLogo(null)}><Trash2 className="h-4 w-4" aria-hidden />{tx('Remove logo', 'Hapus logo')}</Btn>
                </div>
              ) : <FilePicker accept="image/*" onFiles={pickLogo} label={tx('Add a logo (optional)', 'Tambah logo (opsional)')} hint={tx('PNG or JPG. Stays on your device.', 'PNG atau JPG. Tetap di perangkat Anda.')} />}
            </section>
            <section className={`${card} flex flex-col gap-3`}>
              <Switch checked={lh.footerLine} onChange={(v) => set('footerLine', v)} label={tx('Footer line', 'Garis kaki')} />
              <Field label={tx('Footer text', 'Teks kaki')} id="lh-foot"><TextInput id="lh-foot" value={lh.footerText} onChange={(e) => set('footerText', e.target.value)} /></Field>
              <Switch checked={lh.contHeader} onChange={(v) => set('contHeader', v)} label={tx('Small header on later pages', 'Kop kecil di halaman berikutnya')} />
            </section>
            <section className={`${card} flex flex-col gap-3`}>
              <Field label={tx('Apply to my letter (plain text)', 'Terapkan ke surat saya (teks biasa)')} id="lh-body" hint={tx('Leave a blank line between paragraphs. Letterhead appears on page 1 only.', 'Beri baris kosong antar paragraf. Kop hanya muncul di halaman 1.')}>
                <TextArea id="lh-body" rows={9} value={body} onChange={(e) => setBody(e.target.value)} />
              </Field>
            </section>
          </div>
          <div className="mt-4 flex min-w-0 flex-col gap-3 lg:sticky lg:top-0 lg:mt-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Seg label={tx('Preview page', 'Halaman pratinjau')} value={String(idx)} onChange={(v) => setPageIdx(Number(v))} options={pages.map((_, i) => ({ value: String(i), label: String(i + 1) }))} />
              <p className="text-xs text-d-muted" aria-live="polite">{pages.length ? tx(`${pages.length} page(s)`, `${pages.length} halaman`) : ''}</p>
            </div>
            <div className="overflow-hidden rounded-sm border border-d-border bg-white shadow-sm">
              <canvas ref={canvasRef} className="block h-auto w-full" aria-label={tx('Letterhead preview', 'Pratinjau kop surat')} />
            </div>
            {replaced > 0 && <Notice tone="info">{tx(`${replaced} character(s) cannot be drawn by the built-in PDF font and are replaced with ?.`, `${replaced} karakter tidak bisa digambar font bawaan PDF dan diganti dengan ?.`)}</Notice>}
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" size="lg" disabled={busy || !measure || noName} onClick={exportPdf}><Download className="h-4 w-4" aria-hidden />{tx('Download PDF', 'Unduh PDF')}</Btn>
              <Btn size="lg" disabled={busy || !measure || noName} onClick={exportStrip}><ImageDown className="h-4 w-4" aria-hidden />{tx('Header as PNG', 'Kop sebagai PNG')}</Btn>
            </div>
            {noName && <p className="text-xs text-d-muted" role="status">{tx('Enter a company name to enable the downloads.', 'Isi nama perusahaan untuk mengaktifkan unduhan.')}</p>}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
