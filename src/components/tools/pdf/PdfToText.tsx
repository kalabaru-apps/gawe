'use client'

import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { Scroll, Column, Section, Btn, Notice, Switch, CopyBtn } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { withSuffix } from '@/lib/pdf/pdfjs'
import { pageText, pagesToMd, pagesToTxt, type PageText, type TextRun } from '@/lib/pdf/text'
import { usePdfFile, type PdfFile } from './parts/usePdfFile'
import { Card, FileBar, Problem } from './parts/parts'

// ponytail: preview shows the first 30 pages only; exports always include every page.
const PREVIEW_PAGES = 30

interface TextItem { str: string; transform: number[]; width: number; height: number }
interface Run { file: PdfFile; done: number; pages: PageText[]; failed: boolean }

export default function PdfToText() {
  const tx = useInlineText()
  const { file, loading, error, load, clear } = usePdfFile()
  const [keepEmpty, setKeepEmpty] = useState(true)
  const [run, setRun] = useState<Run | null>(null)

  // Extract every page once per file. The state is tagged with the file, so a new file never shows old text.
  useEffect(() => {
    if (!file) return
    let alive = true
    void (async () => {
      const pages: PageText[] = []
      try {
        for (let i = 1; i <= file.doc.numPages; i++) {
          const page = await file.doc.getPage(i)
          const tc = await page.getTextContent()
          const runs: TextRun[] = (tc.items as (TextItem | { type?: string })[])
            .filter((it): it is TextItem => 'str' in it)
            .map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5], width: it.width, height: it.height || Math.abs(it.transform[3]) }))
          pages.push(pageText(i, runs))
          page.cleanup()
          if (!alive) return
          setRun({ file, done: i, pages: [...pages], failed: false })
        }
      } catch {
        if (alive) setRun({ file, done: pages.length, pages, failed: true })
      }
    })()
    return () => { alive = false }
  }, [file])

  const current = run && file && run.file === file ? run : null
  const total = file?.pageCount ?? 0
  const finished = current && !current.failed && current.done === total
  const blank = current ? current.pages.filter((p) => p.empty).map((p) => p.page) : []
  const shown = keepEmpty ? current?.pages ?? [] : (current?.pages ?? []).filter((p) => !p.empty)
  const txt = finished ? pagesToTxt(current.pages, keepEmpty) : ''
  const md = finished ? pagesToMd(current.pages, keepEmpty) : ''

  const save = (body: string, type: string, ext: string) => {
    if (!file) return
    downloadBlob(new Blob([body], { type: `${type};charset=utf-8` }), withSuffix(file.name, '', ext))
  }

  return (
    <Scroll>
      <Column width="lg">
        <div className="flex flex-col gap-5">
          <p className="text-sm text-d-muted">
            {tx(
              'Pulls the text out of a PDF page by page, into TXT or Markdown. It works on text-based PDFs.',
              'Mengambil teks dari PDF per halaman, menjadi TXT atau Markdown. Bekerja untuk PDF berbasis teks.',
            )}{' '}
            <span className="text-d-ink/70">
              {tx('It does NOT read scanned pages (no OCR), and does not keep fonts, pictures or exact layout. Stays on your device.', 'TIDAK membaca halaman hasil scan (tanpa OCR), dan tidak menyimpan font, gambar, atau tata letak persis. Tetap di perangkat Anda.')}
            </span>
          </p>

          {file ? (
            <FileBar name={file.name} size={file.size} pages={file.pageCount} onChange={clear} />
          ) : (
            <FilePicker
              accept="application/pdf,.pdf"
              label={loading ? tx('Reading PDF…', 'Membaca PDF…') : tx('Choose a PDF', 'Pilih PDF')}
              hint={tx('Text-based PDF. Drop, click, or paste.', 'PDF berbasis teks. Seret, klik, atau tempel.')}
              disabled={loading}
              onFiles={(f) => void load(f[0])}
            />
          )}
          <Problem>{error}</Problem>

          {file && !current && <Notice tone="info">{tx('Reading text…', 'Membaca teks…')}</Notice>}
          {current && !finished && !current.failed && (
            <Notice tone="info">{tx(`Reading page ${current.done + 1} of ${total}…`, `Membaca halaman ${current.done + 1} dari ${total}…`)}</Notice>
          )}
          {current?.failed && (
            <Notice tone="error">{tx('Could not read text from this PDF. It may be damaged or protected.', 'Teks PDF ini tidak bisa dibaca. Mungkin rusak atau dilindungi.')}</Notice>
          )}

          {finished && (
            <>
              <Card title={tx('Summary', 'Ringkasan')}>
                <p className="text-sm">
                  {tx(`${total} pages. ${total - blank.length} with text. ${blank.length} without text.`, `${total} halaman. ${total - blank.length} berisi teks. ${blank.length} tanpa teks.`)}
                </p>
                <Switch checked={keepEmpty} onChange={setKeepEmpty} label={tx('Keep pages with no text in the export', 'Simpan halaman tanpa teks di hasil ekspor')} />
              </Card>

              {blank.length > 0 && (
                <Notice tone="info">
                  {tx(
                    `Page${blank.length === 1 ? '' : 's'} ${blank.join(', ')} ${blank.length === 1 ? 'has' : 'have'} no text. ${blank.length === 1 ? 'It is' : 'They are'} probably a scan. Use Image OCR or PDF OCR to read ${blank.length === 1 ? 'it' : 'them'}.`,
                    `Halaman ${blank.join(', ')} tidak berisi teks. Kemungkinan hasil scan. Gunakan Image OCR atau PDF OCR untuk membacanya.`,
                  )}
                </Notice>
              )}

              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" onClick={() => save(txt, 'text/plain', 'txt')}><Download className="h-4 w-4" aria-hidden />{tx('Download .txt', 'Unduh .txt')}</Btn>
                <Btn onClick={() => save(md, 'text/markdown', 'md')}><Download className="h-4 w-4" aria-hidden />{tx('Download .md', 'Unduh .md')}</Btn>
                <CopyBtn value={txt} label={tx('Copy text', 'Salin teks')} size="md" />
              </div>

              <Section title={tx('Preview', 'Pratinjau')}>
                <div className="flex flex-col gap-4">
                  {shown.slice(0, PREVIEW_PAGES).map((p) => (
                    <article key={p.page} className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
                      <h3 className="text-xs font-semibold text-d-muted">{tx(`Page ${p.page}`, `Halaman ${p.page}`)}</h3>
                      {p.empty
                        ? <p className="text-sm text-d-muted">{tx('No text on this page.', 'Tidak ada teks di halaman ini.')}</p>
                        : <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">{p.text}</pre>}
                    </article>
                  ))}
                </div>
                {shown.length > PREVIEW_PAGES && (
                  <p className="text-xs text-d-muted">{tx(`Showing the first ${PREVIEW_PAGES} pages. The download has all of them.`, `Menampilkan ${PREVIEW_PAGES} halaman pertama. Unduhan berisi semua halaman.`)}</p>
                )}
              </Section>
            </>
          )}
        </div>
      </Column>
    </Scroll>
  )
}
