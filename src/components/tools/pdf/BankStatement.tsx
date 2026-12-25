'use client'

import { useEffect, useState } from 'react'
import { Download, AlertTriangle } from 'lucide-react'
import { Scroll, Column, Btn, Notice, Field, TextInput, TextArea, Stat } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { withSuffix } from '@/lib/pdf/pdfjs'
import { parseAmount, parseStatement, toBankCsv, formatId, type BankRow } from '@/lib/pdf/bank'
import { groupLines, type TextRun } from '@/lib/pdf/text'
import { runsFromItems } from '@/lib/pdf/tables'
import { usePdfFile, type PdfFile } from './parts/usePdfFile'
import { Card, FileBar, Problem } from './parts/parts'

const SAMPLE = [
  'Rekening Tabungan 0123456789, periode Maret 2026',
  'Saldo awal 1.000.000,00',
  '05/03/2026 SETORAN TUNAI 500.000,00 CR 1.500.000,00',
  '06/03/2026 BIAYA ADMIN 15.000,00 DB 1.485.000,00',
  '07/03/2026 TRANSFER KE BUDI 200.000,00 DB 1.285.000,00',
  '07/03/2026 BUNGA 2.500,00 CR 1.287.500,00',
  '08/03/2026 PEMBAYARAN QRIS 50.000,00 DB 1.200.000,00',
].join('\n')

const FLAG_TEXT: Record<string, [string, string]> = {
  'balance mismatch': ['Balance does not follow from the row before', 'Saldo tidak sesuai dengan baris sebelumnya'],
  direction: ['Debit or credit not clear: check the row', 'Debit atau kredit tidak jelas: periksa baris'],
  'no balance': ['No balance on this row', 'Tidak ada saldo di baris ini'],
  'no amount': ['No amount found on this row', 'Tidak ada nominal di baris ini'],
}

interface Extracted { file: PdfFile; text: string; done: number; failed: boolean }

export default function BankStatement() {
  const tx = useInlineText()
  const { file, loading, error, load, clear } = usePdfFile()
  const [extracted, setExtracted] = useState<Extracted | null>(null)
  // Typed or sample text. Tagged with the file it belongs to; null file = typed without a PDF.
  const [edit, setEdit] = useState<{ file: PdfFile | null; text: string } | null>(null)
  const [opening, setOpening] = useState('')

  useEffect(() => {
    if (!file) return
    let alive = true
    void (async () => {
      const lines: string[] = []
      try {
        for (let i = 1; i <= file.doc.numPages; i++) {
          const page = await file.doc.getPage(i)
          const tc = await page.getTextContent()
          const runs: TextRun[] = runsFromItems(tc.items)
          lines.push(`--- ${i} ---`, ...groupLines(runs))
          page.cleanup()
          if (!alive) return
          setExtracted({ file, text: lines.join('\n'), done: i, failed: false })
        }
      } catch {
        if (alive) setExtracted({ file, text: lines.join('\n'), done: lines.length, failed: true })
      }
    })()
    return () => { alive = false }
  }, [file])

  const fromPdf = file && extracted && extracted.file === file ? extracted.text : ''
  const text = edit && edit.file === file ? edit.text : fromPdf
  const openAmt = opening.trim() ? parseAmount(opening) : null
  const openError = opening.trim() !== '' && !openAmt
  const openCents = openAmt ? (openAmt.neg ? -openAmt.cents : openAmt.cents) : null
  const result = parseStatement(text, openCents)
  const rows = result.rows
  const flagged = rows.filter((r) => r.flags.length > 0).length
  const busy = !!file && !(extracted && extracted.file === file && !extracted.failed && extracted.done === file.pageCount)

  const save = () => {
    downloadBlob(new Blob([toBankCsv(rows)], { type: 'text/csv;charset=utf-8' }), withSuffix(file?.name ?? 'bank-statement', '-statement', 'csv'))
  }

  const setText = (t: string) => setEdit({ file, text: t })

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-5">
          <p className="text-sm text-d-muted">
            {tx(
              'Turns a bank statement or invoice PDF into rows: date, description, debit, credit, balance. Amounts use Indonesian format (1.250.000,00).',
              'Mengubah PDF rekening koran atau faktur menjadi baris: tanggal, keterangan, debit, kredit, saldo. Nominal memakai format Indonesia (1.250.000,00).',
            )}{' '}
            <span className="text-d-ink/70">
              {tx('It does NOT check the bank\u2019s totals or read scanned pages. Layouts vary: check every flagged row against the original. Guide only, not financial advice. Stays on your device.', 'TIDAK memeriksa total bank atau membaca hasil scan. Tata letak berbeda-beda: periksa setiap baris bertanda dengan dokumen asli. Panduan, bukan nasihat keuangan. Tetap di perangkat Anda.')}
            </span>
          </p>

          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-start lg:gap-6">
            <div className="flex flex-col gap-5">
              {file ? (
                <FileBar name={file.name} size={file.size} pages={file.pageCount} onChange={clear} />
              ) : (
                <FilePicker
                  accept="application/pdf,.pdf"
                  label={loading ? tx('Reading PDF…', 'Membaca PDF…') : tx('Choose a statement PDF', 'Pilih PDF rekening koran')}
                  hint={tx('Text-based PDF. Drop, click, or paste.', 'PDF berbasis teks. Seret, klik, atau tempel.')}
                  disabled={loading}
                  onFiles={(f) => void load(f[0])}
                />
              )}
              <Problem>{error}</Problem>
              {file && busy && <Notice tone="info">{tx('Reading text…', 'Membaca teks…')}</Notice>}
              {extracted?.failed && <Notice tone="error">{tx('Could not read text from this PDF. Paste the text below instead.', 'Teks PDF ini tidak bisa dibaca. Tempel teksnya di bawah.')}</Notice>}

              <Card title={tx('Text from the PDF', 'Teks dari PDF')}>
                {!file && (
                  <Btn size="md" onClick={() => setEdit({ file: null, text: SAMPLE })}>{tx('Try the sample text', 'Coba teks contoh')}</Btn>
                )}
                <Field id="bank-text" label={tx('One line per row. Fix a line here and the table updates.', 'Satu baris per transaksi. Perbaiki baris di sini dan tabel ikut berubah.')}>
                  <TextArea id="bank-text" mono rows={14} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
                </Field>
              </Card>

              <Field id="bank-opening" label={tx('Opening balance (optional)', 'Saldo awal (opsional)')}
                hint={tx('Lets the first row be checked too. Format 1.000.000,00.', 'Agar baris pertama ikut diperiksa. Format 1.000.000,00.')}
                error={openError ? tx('Use the format 1.000.000,00', 'Gunakan format 1.000.000,00') : undefined}>
                <TextInput id="bank-opening" mono inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0,00" />
              </Field>
            </div>

            <div className="mt-5 flex min-w-0 flex-col gap-4 lg:mt-0">
              <div className="grid grid-cols-2 gap-4 rounded-d border border-d-border bg-d-raised p-4 sm:grid-cols-4">
                <Stat label={tx('Rows', 'Baris')} value={rows.length} />
                <Stat label={tx('Flagged', 'Bertanda')} value={flagged} tone="mono" note={result.mismatches ? tx(`${result.mismatches} balance mismatch`, `${result.mismatches} saldo tidak sesuai`) : undefined} />
                <Stat label={tx('Skipped lines', 'Baris dilewati')} value={result.skipped} tone="mono" />
                <div className="flex items-end">
                  <Btn variant="primary" disabled={rows.length === 0} onClick={save} className="w-full"><Download className="h-4 w-4" aria-hidden />CSV</Btn>
                </div>
              </div>

              {openError && <Notice tone="error">{tx('The opening balance is not a number in Indonesian format. It is ignored for now.', 'Saldo awal bukan angka format Indonesia. Diabaikan sementara.')}</Notice>}
              {rows.length === 0 && !busy && text.trim() !== '' && (
                <Notice tone="error">{tx('No row starts with a date (dd/mm/yyyy or dd Mon yyyy). Check the text on the left.', 'Tidak ada baris yang diawali tanggal (dd/mm/yyyy atau dd Mon yyyy). Periksa teks di kiri.')}</Notice>
              )}

              <div className="overflow-x-auto rounded-d border border-d-border bg-d-raised">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead className="text-xs text-d-muted">
                    <tr className="border-b border-d-border">
                      <th className="px-3 py-2 font-medium">{tx('Date', 'Tanggal')}</th>
                      <th className="px-3 py-2 font-medium">{tx('Description', 'Keterangan')}</th>
                      <th className="px-3 py-2 text-right font-medium">{tx('Debit', 'Debit')}</th>
                      <th className="px-3 py-2 text-right font-medium">{tx('Credit', 'Kredit')}</th>
                      <th className="px-3 py-2 text-right font-medium">{tx('Balance', 'Saldo')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => <StatementRow key={r.line} row={r} tx={tx} />)}
                  </tbody>
                </table>
              </div>
              {rows.length === 0 && <p className="text-sm text-d-muted">{tx('Rows appear here as soon as the text has a dated line.', 'Baris muncul begitu teks memuat baris bertanggal.')}</p>}
            </div>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}

function StatementRow({ row, tx }: { row: BankRow; tx: (en: string, id: string) => string }) {
  const bad = row.flags.length > 0
  const money = (c: number | null) => (c === null ? '' : formatId(c))
  return (
    <tr className={bad ? 'border-b border-d-border/60 bg-red-600/10 align-top' : 'border-b border-d-border/60 align-top'}>
      <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{row.date ?? row.dateRaw}</td>
      <td className="px-3 py-2">
        {row.description || <span className="text-d-muted">-</span>}
        {bad && (
          <span className="mt-1 flex items-start gap-1 text-xs text-red-800 dark:text-red-200">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
            <span>{row.flags.map((f) => (FLAG_TEXT[f] ? tx(...FLAG_TEXT[f]) : f)).join('; ')}</span>
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums">{money(row.debit)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums">{money(row.credit)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums">{money(row.balance)}</td>
    </tr>
  )
}
