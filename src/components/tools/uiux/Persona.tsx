'use client'

import { useState } from 'react'
import { Download, Printer, FileText, FolderOpen } from 'lucide-react'
import { Scroll, Column, Field, TextInput, TextArea, Btn, Section, Notice } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import {
  type Persona, PERSONA_DISCLAIMER, splitLines, examplePersona, emptyPersona, personaCard, personaToJson, parsePersonaJson,
} from '@/lib/uiux/persona'

/** Editable form keeps list fields as raw text so Enter works while typing. */
interface Form {
  name: string
  role: string
  ageRange: string
  summary: string
  goals: string
  frustrations: string
  behaviours: string
  quotes: string
}

const toForm = (p: Persona): Form => ({
  name: p.name,
  role: p.role,
  ageRange: p.ageRange,
  summary: p.summary,
  goals: p.goals.join('\n'),
  frustrations: p.frustrations.join('\n'),
  behaviours: p.behaviours.join('\n'),
  quotes: p.quotes.join('\n'),
})

const fromForm = (f: Form): Persona => ({
  name: f.name.trim(),
  role: f.role.trim(),
  ageRange: f.ageRange.trim(),
  summary: f.summary.trim(),
  goals: splitLines(f.goals),
  frustrations: splitLines(f.frustrations),
  behaviours: splitLines(f.behaviours),
  quotes: splitLines(f.quotes),
})

// WinAnsi only: Helvetica in pdf-lib cannot draw other characters.
const pdfSafe = (s: string) => s.replace(/[^\t\n\r\x20-\x7e\xa0-\xff]/g, '?')

/** One-page A4 card. ponytail: text past the bottom margin is cut with a note, add multi-page when long personas are needed. */
async function personaPdf(p: Persona, lang: 'en' | 'id') {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  const page = doc.addPage([595.28, 841.89])
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const card = personaCard(p, lang)
  const M = 48
  const maxW = 595.28 - 2 * M
  let y = 841.89 - M
  let cut = false

  const write = (text: string, size: number, font = regular, gap = 4) => {
    const words = pdfSafe(text).split(/\s+/)
    let line = ''
    const lines: string[] = []
    for (const w of words) {
      const next = line ? `${line} ${w}` : w
      if (font.widthOfTextAtSize(next, size) > maxW && line) { lines.push(line); line = w } else line = next
    }
    if (line) lines.push(line)
    for (const l of lines) {
      if (y < M + 40) { cut = true; return }
      page.drawText(l, { x: M, y, size, font, color: rgb(0.07, 0.07, 0.1) })
      y -= size * 1.35
    }
    y -= gap
  }

  write(card.title, 22, bold, 6)
  write(card.sub, 10, regular, 14)
  for (const s of card.sections) {
    write(s.label, 11, bold, 2)
    for (const l of s.lines) write(`- ${l}`, 10, regular, 2)
    y -= 8
  }
  write(card.disclaimer, 8, regular, 0)
  if (cut) page.drawText(pdfSafe(lang === 'id' ? 'Dipotong: persona terlalu panjang untuk satu halaman.' : 'Cut: persona too long for one page.'), { x: M, y: M, size: 8, font: regular, color: rgb(0.6, 0.1, 0.1) })
  return doc.save()
}

export default function Persona() {
  const tx = useInlineText()
  const lang = tx('en', 'id') as 'en' | 'id'
  const [form, setForm] = useState<Form>(() => toForm(examplePersona()))
  const [error, setError] = useState<string | null>(null)
  const [pdfError, setPdfError] = useState<string | null>(null)

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const p = fromForm(form)
  const card = personaCard(p, lang)
  const slug = p.name ? p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : 'persona'

  const openJson = async (file: File) => {
    const r = parsePersonaJson(await file.text())
    if (r.ok) { setForm(toForm(r.persona)); setError(null) } else setError(r.error)
  }

  const downloadPdf = async () => {
    setPdfError(null)
    try {
      const bytes = await personaPdf(p, lang)
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `persona-${slug}.pdf`)
    } catch {
      setPdfError(tx('Could not build the PDF. Try shorter text.', 'Tidak bisa membuat PDF. Coba teks yang lebih pendek.'))
    }
  }

  return (
    <Scroll>
      {/* Print only the card: hide the rest of the page while printing. */}
      <style>{'@media print { body * { visibility: hidden !important } #persona-card, #persona-card * { visibility: visible !important } #persona-card { position: absolute; left: 0; top: 0; width: 100%; } }'}</style>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-xl font-semibold">{tx('Persona Builder', 'Pembuat Persona')}</h1>
          <p className="text-sm text-d-muted">
            {tx('Writes one fictional persona card with goals, frustrations, behaviours and quotes, ready to print or share.', 'Menyusun satu kartu persona fiktif berisi tujuan, frustrasi, perilaku, dan kutipan, siap dicetak atau dibagikan.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not describe a real person and does not replace research; fill it with findings from your own interviews.', 'Tidak menggambarkan orang sungguhan dan tidak menggantikan riset; isi dengan temuan dari wawancara Anda sendiri.')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" onClick={() => { setForm(toForm(examplePersona())); setError(null) }}>{tx('Try an example', 'Coba contoh')}</Btn>
            <Btn size="sm" variant="quiet" onClick={() => setForm(toForm(emptyPersona()))}>{tx('Start blank', 'Mulai kosong')}</Btn>
          </div>
        </header>

        <Notice tone="info">{lang === 'id' ? PERSONA_DISCLAIMER.id : PERSONA_DISCLAIMER.en}</Notice>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Details', 'Rincian')}>
            <Field id="pb-name" label={tx('Persona name (fictional)', 'Nama persona (fiktif)')}>
              <TextInput id="pb-name" value={form.name} onChange={set('name')} />
            </Field>
            <Field id="pb-role" label={tx('Role', 'Peran')}>
              <TextInput id="pb-role" value={form.role} onChange={set('role')} />
            </Field>
            <Field id="pb-age" label={tx('Age range', 'Rentang usia')}>
              <TextInput id="pb-age" value={form.ageRange} onChange={set('ageRange')} placeholder="30-39" />
            </Field>
            <Field id="pb-summary" label={tx('Summary', 'Ringkasan')}>
              <TextArea id="pb-summary" rows={2} value={form.summary} onChange={set('summary')} />
            </Field>
            <Field id="pb-goals" label={tx('Goals (one per line)', 'Tujuan (satu per baris)')}>
              <TextArea id="pb-goals" rows={3} value={form.goals} onChange={set('goals')} />
            </Field>
            <Field id="pb-frust" label={tx('Frustrations (one per line)', 'Frustrasi (satu per baris)')}>
              <TextArea id="pb-frust" rows={3} value={form.frustrations} onChange={set('frustrations')} />
            </Field>
            <Field id="pb-beh" label={tx('Behaviours (one per line)', 'Perilaku (satu per baris)')}>
              <TextArea id="pb-beh" rows={3} value={form.behaviours} onChange={set('behaviours')} />
            </Field>
            <Field id="pb-quotes" label={tx('Quotes (one per line)', 'Kutipan (satu per baris)')}>
              <TextArea id="pb-quotes" rows={3} value={form.quotes} onChange={set('quotes')} />
            </Field>
          </Section>

          <Section title={tx('Card preview', 'Pratinjau kartu')}>
            <article id="persona-card" className="flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-5">
              <h2 className="font-display text-lg font-semibold">{card.title}</h2>
              <p className="text-xs text-d-muted">{card.sub}</p>
              {card.sections.map((s) => (
                <div key={s.label}>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-d-muted">{s.label}</h3>
                  <ul className="list-disc pl-5 text-sm">
                    {s.lines.map((l, i) => <li key={i}>{l}</li>)}
                  </ul>
                </div>
              ))}
              <p className="mt-2 border-t border-d-border pt-2 text-xs text-d-muted">{card.disclaimer}</p>
            </article>
            <div className="flex flex-wrap gap-2">
              <Btn onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden />{tx('Print card', 'Cetak kartu')}</Btn>
              <Btn onClick={downloadPdf}><FileText className="h-4 w-4" aria-hidden />{tx('Download PDF', 'Unduh PDF')}</Btn>
              <Btn onClick={() => downloadBlob(new Blob([personaToJson(p)], { type: 'application/json' }), `persona-${slug}.json`)}>
                <Download className="h-4 w-4" aria-hidden />{tx('Export JSON', 'Ekspor JSON')}
              </Btn>
            </div>
            {pdfError && <Notice tone="error">{pdfError}</Notice>}
            <FilePicker
              accept="application/json,.json"
              label={tx('Open a saved persona (JSON)', 'Buka persona tersimpan (JSON)')}
              hint={tx('Choose a file saved by Export JSON.', 'Pilih file yang dibuat lewat Ekspor JSON.')}
              onFiles={(files) => openJson(files[0])}
            />
            {error && <Notice tone="error">{error}</Notice>}
            <p className="flex items-center gap-2 text-xs text-d-muted"><FolderOpen className="h-3.5 w-3.5" aria-hidden />{tx('Nothing is uploaded; files are made in this browser.', 'Tidak ada yang diunggah; file dibuat di browser ini.')}</p>
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
