'use client'

import { useEffect, useState } from 'react'
import { Download, Table2 } from 'lucide-react'
import { Scroll, Column, Section, Btn, Notice, Switch } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { NumberSlider } from '@/components/tools/image/shared/NumberSlider'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { withSuffix } from '@/lib/pdf/pdfjs'
import { buildGrid, runsFromItems, toCsv, DEFAULT_TABLE_OPTIONS, type TableOptions } from '@/lib/pdf/tables'
import type { TextRun } from '@/lib/pdf/text'
import { usePdfFile, type PdfFile } from './parts/usePdfFile'
import { Card, FileBar, Problem } from './parts/parts'

// ponytail: preview shows the first 30 pages; the exports always include every page.
const PREVIEW_PAGES = 30

interface Extracted { file: PdfFile; pages: TextRun[][]; done: number; failed: boolean }

export default function PdfTableExtract() {
  const tx = useInlineText()
  const { file, loading, error, load, clear } = usePdfFile()
  const [opts, setOpts] = useState<TableOptions>(DEFAULT_TABLE_OPTIONS)
  const [extracted, setExtracted] = useState<Extracted | null>(null)
  const [withPage, setWithPage] = useState(true)

  // Read the text positions of every page once per file. Tagged with the file so an old result never shows.
  useEffect(() => {
    if (!file) return
    let alive = true
    void (async () => {
      const pages: TextRun[][] = []
      try {
        for (let i = 1; i <= file.doc.numPages; i++) {
          const page = await file.doc.getPage(i)
          const tc = await page.getTextContent()
          pages.push(runsFromItems(tc.items))
          page.cleanup()
          if (!alive) return
          setExtracted({ file, pages: [...pages], done: i, failed: false })
        }
      } catch {
        if (alive) setExtracted({ file, pages, done: pages.length, failed: true })
      }
    })()
    return () => { alive = false }
  }, [file])

  const current = extracted && file && extracted.file === file ? extracted : null
  const total = file?.pageCount ?? 0
  const finished = !!current && !current.failed && current.done === total
  // Recomputed on every option change: cheap for a few hundred pages of text runs.
  const tables = finished && current ? current.pages.map((runs) => buildGrid(runs, opts)) : []
  const rows = tables.flatMap((t, i) => t.grid.map((r) => (withPage ? [String(i + 1), ...r] : r)))
  const emptyPages = tables.flatMap((t, i) => (t.grid.length === 0 ? [i + 1] : []))

  const saveCsv = () => {
    if (!file) return
    downloadBlob(new Blob(['\uFEFF' + toCsv(rows)], { type: 'text/csv;charset=utf-8' }), withSuffix(file.name, '-tables', 'csv'))
  }

  const saveXlsx = async () => {
    if (!file) return
    const XLSX = await import('xlsx')
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Tables')
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
    downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), withSuffix(file.name, '-tables', 'xlsx'))
  }

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-5">
          <p className="text-sm text-d-muted">
            {tx(
              'Finds the table in a text-based PDF and turns it into rows and columns, page by page. Export to CSV or XLSX.',
              'Mencari tabel di PDF berbasis teks lalu mengubahnya menjadi baris dan kolom per halaman. Ekspor ke CSV atau XLSX.',
            )}{' '}
            <span className="text-d-ink/70">
              {tx('It does NOT read scanned pages (use PDF OCR first) and does not rebuild merged cells. Check the preview against the PDF. Stays on your device.', 'TIDAK membaca halaman hasil scan (jalankan PDF OCR dulu) dan tidak menggabungkan sel. Periksa pratinjau terhadap PDF. Tetap di perangkat Anda.')}
            </span>
          </p>

          {file ? (
            <FileBar name={file.name} size={file.size} pages={file.pageCount} onChange={clear} />
          ) : (
            <FilePicker
              accept="application/pdf,.pdf"
              label={loading ? tx('Reading PDF…', 'Membaca PDF…') : tx('Choose a PDF', 'Pilih PDF')}
              hint={tx('Text-based PDF with a table. Drop, click, or paste.', 'PDF berbasis teks dengan tabel. Seret, klik, atau tempel.')}
              disabled={loading}
              onFiles={(f) => void load(f[0])}
            />
          )}
          <Problem>{error}</Problem>
          {current?.failed && (
            <Notice tone="error">{tx('Could not read text from this PDF. It may be damaged or protected.', 'Teks PDF ini tidak bisa dibaca. Mungkin rusak atau dilindungi.')}</Notice>
          )}
          {file && !finished && !current?.failed && (
            <Notice tone="info">{tx(`Reading page ${(current?.done ?? 0) + 1} of ${total}…`, `Membaca halaman ${(current?.done ?? 0) + 1} dari ${total}…`)}</Notice>
          )}

          {finished && (
            <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-start lg:gap-6">
              <div className="flex flex-col gap-5">
                <Card title={tx('Settings', 'Pengaturan')}>
                  <NumberSlider label={tx('Row tolerance', 'Toleransi baris')} unit="pt" value={opts.rowTol} min={1} max={10} step={0.5}
                    showLabel onChange={(v) => setOpts({ ...opts, rowTol: v })} />
                  <NumberSlider label={tx('Column gap', 'Jarak kolom')} unit="pt" value={opts.colGap} min={2} max={30} step={1}
                    showLabel onChange={(v) => setOpts({ ...opts, colGap: v })} />
                  <p className="text-xs text-d-muted">
                    {tx('Text whose baselines differ by less than the row tolerance shares a row. Text closer than the column gap shares a column.', 'Teks yang garis dasarnya selisih kurang dari toleransi baris berada di baris yang sama. Teks yang lebih rapat dari jarak kolom berada di kolom yang sama.')}
                  </p>
                  <Switch checked={withPage} onChange={setWithPage} label={tx('Add a page column', 'Tambah kolom halaman')} />
                </Card>

                <Card title={tx('Export', 'Ekspor')}>
                  <p className="text-sm">{tx(`${rows.length} rows from ${total} pages.`, `${rows.length} baris dari ${total} halaman.`)}</p>
                  {emptyPages.length > 0 && (
                    <Notice tone="info">{tx(`No table text on page ${emptyPages.join(', ')}.`, `Tidak ada teks tabel di halaman ${emptyPages.join(', ')}.`)}</Notice>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Btn variant="primary" disabled={rows.length === 0} onClick={saveCsv}><Download className="h-4 w-4" aria-hidden />CSV</Btn>
                    <Btn disabled={rows.length === 0} onClick={() => void saveXlsx()}><Download className="h-4 w-4" aria-hidden />XLSX</Btn>
                  </div>
                  <p className="text-xs text-d-muted">{tx('CSV opens in Excel with UTF-8. Numbers are exported as the text printed in the PDF.', 'CSV dibuka di Excel dengan UTF-8. Angka diekspor sebagai teks seperti tercetak di PDF.')}</p>
                </Card>
              </div>

              <Section title={tx('Preview', 'Pratinjau')} className="mt-5 lg:mt-0">
                {tables.slice(0, PREVIEW_PAGES).map((t, i) => (
                  <article key={i} className="flex min-w-0 flex-col gap-2 rounded-d border border-d-border bg-d-raised p-4">
                    <h3 className="flex items-center gap-2 text-xs font-semibold text-d-muted">
                      <Table2 className="h-3.5 w-3.5" aria-hidden />
                      {tx(`Page ${i + 1} · ${t.grid.length} rows · ${t.columns} columns`, `Halaman ${i + 1} · ${t.grid.length} baris · ${t.columns} kolom`)}
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="min-w-full border-collapse text-left text-sm">
                        <tbody>
                          {t.grid.map((r, ri) => (
                            <tr key={ri} className="border-b border-d-border/60 last:border-b-0">
                              {r.map((c, ci) => (
                                <td key={ci} className="px-2 py-1.5 align-top whitespace-pre-wrap">{c}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </article>
                ))}
                {tables.length > PREVIEW_PAGES && (
                  <p className="text-xs text-d-muted">{tx(`Showing the first ${PREVIEW_PAGES} pages. The export has all of them.`, `Menampilkan ${PREVIEW_PAGES} halaman pertama. Ekspor berisi semua halaman.`)}</p>
                )}
              </Section>
            </div>
          )}
        </div>
      </Column>
    </Scroll>
  )
}
