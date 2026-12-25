'use client'

/** Markdown or HTML to a print-ready page. Preview runs in a sandboxed frame; printing opens a window with inline CSS only. */
import { useEffect, useMemo, useState } from 'react'
import DOMPurify from 'dompurify'
import { Printer, Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextArea, TextInput, Select, Seg, Btn, Notice, Section, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { markdownToHtml, printDocument, safeHtml, type PageSize } from '@/lib/documents/markup'

type Mode = 'md' | 'html'

const SAMPLES: Record<string, { mode: Mode; src: string }> = {
  memo: {
    mode: 'md',
    src: '# Q4 team memo\n\nThis page is printed from the browser. Nothing leaves this device.\n\n## Highlights\n\n- Renewals closed: **14**\n- Open invoices: 3\n\n> Figures are preliminary.\n',
  },
  table: {
    mode: 'md',
    src: '# Regional targets\n\n| Region | Target | Actual | Gap |\n|---|---|---|---|\n| Jakarta | 120 | 134 | +14 |\n| Bandung | 80 | 72 | -8 |\n| Surabaya | 95 | 95 | 0 |\n',
  },
  html: {
    mode: 'html',
    src: '<h1>Notice</h1><p>Office closed on <strong>25 Dec</strong>.</p><script>alert("removed")</script><p><a href="javascript:alert(1)">unsafe link</a></p>',
  },
}

const PAGE_SIZES: PageSize[] = ['A4', 'Letter', 'A5']

export default function HtmlPrint({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [mode, setMode] = useState<Mode>(initialState?.mode === 'html' ? 'html' : 'md')
  const [src, setSrc] = useState(SAMPLES.memo.src)
  const [pageSize, setPageSize] = useState<PageSize>(PAGE_SIZES.includes(initialState?.pageSize as PageSize) ? (initialState?.pageSize as PageSize) : 'A4')
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(initialState?.orientation === 'landscape' ? 'landscape' : 'portrait')
  const [marginMm, setMarginMm] = useState(typeof initialState?.marginMm === 'number' ? initialState.marginMm : 15)
  const [error, setError] = useState('')

  useEffect(() => {
    onOutput({ mode, pageSize, orientation, marginMm }, {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, pageSize, orientation, marginMm])

  const margin = Number.isFinite(marginMm) ? Math.min(40, Math.max(0, marginMm)) : 15
  const body = useMemo(() => {
    const raw = mode === 'md' ? markdownToHtml(src) : src
    return safeHtml(raw, (s) => String(DOMPurify.sanitize(s)))
  }, [mode, src])
  const title = tx('Print preview', 'Pratinjau cetak')
  const preview = useMemo(() => printDocument(body, { pageSize, orientation, marginMm: margin, title, preview: true }), [body, pageSize, orientation, margin, title])

  const print = () => {
    setError('')
    const w = window.open('', '_blank')
    if (!w) { setError(tx('The browser blocked the print window. Allow pop-ups for this site.', 'Browser memblokir jendela cetak. Izinkan pop-up untuk situs ini.')); return }
    w.document.open()
    w.document.write(printDocument(body, { pageSize, orientation, marginMm: margin, title }))
    w.document.close()
    setTimeout(() => { w.focus(); w.print() }, 300)
  }
  const download = () => downloadBlob(new Blob([printDocument(body, { pageSize, orientation, marginMm: margin, title })], { type: 'text/html' }), 'document.html')

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Turns Markdown or HTML into a clean page and prints it or saves it as PDF. It does not upload anything and does not run scripts from your text.',
            'Mengubah Markdown atau HTML menjadi halaman rapi, lalu dicetak atau disimpan sebagai PDF. Tidak mengunggah apa pun dan tidak menjalankan skrip dari teks Anda.')}
        </p>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-6">
            <Section title={tx('Content', 'Isi')}>
              <div className="flex flex-wrap items-center gap-2">
                <Seg<Mode> label={tx('Input format', 'Format input')} value={mode} onChange={setMode} options={[{ value: 'md', label: 'Markdown' }, { value: 'html', label: 'HTML' }]} />
                <span className="text-xs text-d-muted">{tx('Try:', 'Coba:')}</span>
                <Chip on={false} onClick={() => { setMode(SAMPLES.memo.mode); setSrc(SAMPLES.memo.src) }}>{tx('Memo', 'Memo')}</Chip>
                <Chip on={false} onClick={() => { setMode(SAMPLES.table.mode); setSrc(SAMPLES.table.src) }}>{tx('Table', 'Tabel')}</Chip>
                <Chip on={false} onClick={() => { setMode(SAMPLES.html.mode); setSrc(SAMPLES.html.src) }}>{tx('HTML with script', 'HTML dengan skrip')}</Chip>
              </div>
              <Field id="hp-src" label={tx('Your text', 'Teks Anda')} hint={tx('Scripts, event handlers and javascript: links are removed.', 'Skrip, event handler, dan tautan javascript: dihapus.')}>
                <TextArea id="hp-src" mono rows={14} value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} />
              </Field>
            </Section>

            <Section title={tx('Page', 'Halaman')}>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field id="hp-size" label={tx('Size', 'Ukuran')}>
                  <Select id="hp-size" value={pageSize} onChange={(e) => setPageSize(e.target.value as PageSize)}>
                    {PAGE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </Select>
                </Field>
                <Field id="hp-orient" label={tx('Orientation', 'Orientasi')}>
                  <Seg<'portrait' | 'landscape'> label={tx('Orientation', 'Orientasi')} value={orientation} onChange={setOrientation} options={[{ value: 'portrait', label: tx('Portrait', 'Potret') }, { value: 'landscape', label: tx('Landscape', 'Lanskap') }]} />
                </Field>
                <Field id="hp-margin" label={tx('Margin (mm)', 'Margin (mm)')}>
                  <TextInput id="hp-margin" type="number" min={0} max={40} step={1} value={marginMm} onChange={(e) => setMarginMm(Number(e.target.value))} />
                </Field>
              </div>
            </Section>

            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" size="lg" onClick={print}><Printer className="h-4 w-4" aria-hidden />{tx('Print or save as PDF', 'Cetak atau simpan sebagai PDF')}</Btn>
              <Btn size="lg" onClick={download}><Download className="h-4 w-4" aria-hidden />{tx('Download .html', 'Unduh .html')}</Btn>
            </div>
            <p className="text-xs text-d-muted">{tx('In the print dialog choose "Save as PDF" as the destination. Turn off headers and footers for a clean page.', 'Di dialog cetak pilih "Simpan sebagai PDF" sebagai tujuan. Matikan header dan footer agar halaman bersih.')}</p>
          </div>

          <Section title={tx('Preview', 'Pratinjau')}>
            <iframe
              title={title}
              srcDoc={preview}
              sandbox=""
              className="h-[70vh] w-full rounded-d border border-d-border bg-white"
            />
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
