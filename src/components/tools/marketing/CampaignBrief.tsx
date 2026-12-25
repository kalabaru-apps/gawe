'use client'

import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { Scroll, Column, Field, TextInput, TextArea, Btn, IconBtn, Chip, Notice, Section, Seg, CopyBtn } from '@/components/domain/kit'
import { channelTotal, emptyBrief, formatMoney, preset, toMarkdown, toText, validate, PRESET_IDS, type Brief, type Lang, type PresetId } from '@/lib/marketing/brief'

const PRESET_NAMES: Record<PresetId, [string, string]> = {
  launch: ['Product launch', 'Peluncuran produk'], event: ['Event promo', 'Promosi acara'],
  awareness: ['Brand awareness', 'Kesadaran merek'], promo: ['SME discount promo', 'Promo diskon UMKM'],
}

// pdf-lib standard fonts are WinAnsi only; anything else becomes '?'.
const winAnsi = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')

async function buildPdf(md: string): Promise<Blob> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  const reg = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const W = 595.28, H = 841.89, M = 56
  let page = doc.addPage([W, H])
  let y = H - M
  const draw = (text: string, size: number, font = reg, indent = 0, gap = 4) => {
    const words = winAnsi(text).split(/\s+/)
    let line = ''
    const flush = () => {
      if (y < M + size) { page = doc.addPage([W, H]); y = H - M }
      page.drawText(line, { x: M + indent, y, size, font, color: rgb(0.1, 0.1, 0.1) })
      y -= size + gap
      line = ''
    }
    for (const w of words) {
      const t = line ? `${line} ${w}` : w
      if (font.widthOfTextAtSize(t, size) > W - 2 * M - indent && line) { flush(); line = w } else line = t
    }
    if (line) flush()
  }
  for (const raw of md.split('\n')) {
    if (raw.startsWith('# ')) { draw(raw.slice(2), 20, bold, 0, 8) }
    else if (raw.startsWith('## ')) { y -= 6; draw(raw.slice(3), 12.5, bold, 0, 4) }
    else if (/^\|[ :|-]+\|$/.test(raw)) continue
    else if (raw.startsWith('|')) draw(raw.split('|').map((c) => c.trim()).filter(Boolean).join('   |   '), 10, reg, 8)
    else if (raw.startsWith('- ')) draw(`- ${raw.slice(2)}`, 10.5, reg, 8)
    else if (raw.trim()) draw(raw, 10.5)
  }
  const bytes = await doc.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}

export default function CampaignBrief({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [lang, setLang] = useState<Lang>(initialState?.lang === 'id' ? 'id' : 'en')
  const [b, setB] = useState<Brief>(() => ({ ...preset('promo', 'en'), budget: 5000000 }))
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof Brief>(k: K, v: Brief[K]) => setB((x) => ({ ...x, [k]: v }))
  const issues = useMemo(() => validate(b), [b])
  const md = useMemo(() => toMarkdown(b, lang), [b, lang])
  const txt = useMemo(() => toText(b, lang), [b, lang])
  useEffect(() => { onOutput({ lang }, { chars: md.length }) }, [lang, md.length, onOutput])
  const total = channelTotal(b)
  const msg = (c: string) => ({
    title: tx('Add a campaign title.', 'Isi judul kampanye.'),
    objective: tx('Write a measurable objective.', 'Tulis tujuan yang terukur.'),
    audience: tx('Describe the target audience.', 'Jelaskan target audiens.'),
    percent: tx(`Channel shares add up to ${total}%, not 100%.`, `Porsi kanal berjumlah ${total}%, bukan 100%.`),
    'date-order': tx('Timeline dates are not in order.', 'Tanggal linimasa tidak berurutan.'),
  }[c])
  const slug = (b.title || 'brief').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'brief'

  const area = (id: keyof Brief, label: string, rows = 2) => (
    <Field id={`cb-${id}`} label={label}><TextArea id={`cb-${id}`} rows={rows} value={b[id] as string} onChange={(e) => set(id, e.target.value as never)} /></Field>
  )
  type Pair = { a: string; b: string }
  const list = <K extends 'channels' | 'deliverables' | 'kpis' | 'timeline'>(k: K, title: string, la: string, lb: string, to: (x: Brief[K][number]) => Pair, from: (p: Pair) => Brief[K][number], numeric = false) => (
    <Section title={title} actions={<Btn size="sm" onClick={() => set(k, [...b[k], from({ a: '', b: '' })] as Brief[K])}><Plus className="h-4 w-4" aria-hidden />{tx('Add', 'Tambah')}</Btn>}>
      <div className="flex flex-col gap-2">
        {b[k].map((it, i) => {
          const p = to(it as Brief[K][number])
          const put = (q: Pair) => set(k, b[k].map((x, j) => (j === i ? from(q) : x)) as Brief[K])
          return (
            <div key={i} className="grid grid-cols-[1fr_8rem_auto] items-end gap-2">
              <Field id={`cb-${k}-a${i}`} label={la}><TextInput id={`cb-${k}-a${i}`} value={p.a} onChange={(e) => put({ ...p, a: e.target.value })} /></Field>
              <Field id={`cb-${k}-b${i}`} label={lb}><TextInput id={`cb-${k}-b${i}`} type={numeric ? 'number' : k === 'deliverables' || k === 'timeline' ? 'date' : 'text'} value={p.b} onChange={(e) => put({ ...p, b: e.target.value })} /></Field>
              <IconBtn label={tx('Remove row', 'Hapus baris')} className="h-11 w-11" onClick={() => set(k, b[k].filter((_, j) => j !== i) as Brief[K])}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
            </div>
          )
        })}
      </div>
    </Section>
  )

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Fill in a guided form and get a one-page campaign brief as PDF, Markdown or text. ', 'Isi formulir terpandu dan dapatkan brief kampanye satu halaman dalam PDF, Markdown, atau teks. ')}
          {tx('It does not plan media or write your creative; it organises your decisions.', 'Alat ini tidak merencanakan media atau membuat materi kreatif; hanya merapikan keputusan Anda.')}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={tx('Templates', 'Templat')}>
          {PRESET_IDS.map((id) => <Chip key={id} on={false} onClick={() => setB({ ...preset(id, lang), budget: b.budget })}>{tx(...PRESET_NAMES[id])}</Chip>)}
          <Chip on={false} onClick={() => setB({ ...emptyBrief(), budget: b.budget })}>{tx('Blank', 'Kosong')}</Chip>
        </div>
        <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="flex flex-col gap-3">
            <Field id="cb-title" label={tx('Campaign title', 'Judul kampanye')}><TextInput id="cb-title" value={b.title} onChange={(e) => set('title', e.target.value)} /></Field>
            {area('background', tx('Background', 'Latar belakang'))}
            {area('objective', tx('Objective (specific, measurable, with a date)', 'Tujuan (spesifik, terukur, ada tenggat)'))}
            {area('audience', tx('Target audience', 'Target audiens'))}
            {area('message', tx('Key message', 'Pesan utama'))}
            {area('tone', tx('Tone of voice', 'Gaya bahasa'), 1)}
            <Field id="cb-budget" label={tx('Total budget', 'Total anggaran')}><TextInput id="cb-budget" inputMode="numeric" value={b.budget || ''} onChange={(e) => set('budget', Math.max(0, Number(e.target.value.replace(/\D/g, ''))))} /></Field>
            {list('channels', tx('Channels and budget share (%)', 'Kanal dan porsi anggaran (%)'), tx('Channel', 'Kanal'), '%', (x) => ({ a: x.channel, b: String(x.percent) }), (p) => ({ channel: p.a, percent: Number(p.b) || 0 }), true)}
            <p className={`text-xs ${Math.abs(total - 100) < 1e-9 || !b.channels.length ? 'text-d-muted' : 'text-red-700 dark:text-red-300'}`} role="status">{tx('Total', 'Total')}: {total}%</p>
            {list('deliverables', tx('Deliverables', 'Deliverables'), tx('Item', 'Butir'), tx('Due', 'Tenggat'), (x) => ({ a: x.item, b: x.date }), (p) => ({ item: p.a, date: p.b }))}
            {list('kpis', tx('KPIs and targets', 'KPI dan target'), 'KPI', tx('Target', 'Target'), (x) => ({ a: x.kpi, b: x.target }), (p) => ({ kpi: p.a, target: p.b }))}
            {list('timeline', tx('Timeline', 'Linimasa'), tx('Milestone', 'Tonggak'), tx('Date', 'Tanggal'), (x) => ({ a: x.item, b: x.date }), (p) => ({ item: p.a, date: p.b }))}
            {area('approvals', tx('Approvals (who signs off)', 'Persetujuan (siapa yang menyetujui)'), 1)}
            {area('risks', tx('Risks', 'Risiko'))}
            {area('dos', tx("Do (one per line)", 'Lakukan (satu per baris)'))}
            {area('donts', tx("Don't (one per line)", 'Hindari (satu per baris)'))}
          </div>
          <div className="mt-4 lg:mt-0">
            <div className="flex flex-wrap items-center gap-2">
              <Seg<Lang> label={tx('Brief language', 'Bahasa brief')} value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'id', label: 'Indonesia' }]} />
            </div>
            {issues.length > 0 && <div className="mt-3 flex flex-col gap-1">{issues.map((i) => <Notice key={i.code} tone="error">{msg(i.code)}</Notice>)}</div>}
            <div className="mt-3 flex flex-wrap gap-2">
              <Btn variant="primary" disabled={busy} onClick={async () => { setBusy(true); try { downloadBlob(await buildPdf(md), `${slug}.pdf`) } finally { setBusy(false) } }}><Download className="h-4 w-4" aria-hidden />PDF</Btn>
              <Btn onClick={() => downloadBlob(new Blob([md], { type: 'text/markdown' }), `${slug}.md`)}><Download className="h-4 w-4" aria-hidden />Markdown</Btn>
              <Btn onClick={() => downloadBlob(new Blob([txt], { type: 'text/plain' }), `${slug}.txt`)}><Download className="h-4 w-4" aria-hidden />TXT</Btn>
              <CopyBtn value={md} label={tx('Copy Markdown', 'Salin Markdown')} />
              <CopyBtn value={txt} label={tx('Copy text', 'Salin teks')} />
            </div>
            <p className="mt-2 text-xs text-d-muted">{tx('PDF uses a standard font; characters outside Western Latin are replaced with ?. Budget amount shows as ', 'PDF memakai font standar; karakter di luar Latin Barat diganti ?. Jumlah anggaran tampil sebagai ')}{formatMoney(b.budget, lang)}.</p>
            <pre className="mt-3 max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-d border border-d-border bg-d-raised p-3 text-xs text-d-ink" aria-label={tx('Brief preview', 'Pratinjau brief')}>{md}</pre>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
