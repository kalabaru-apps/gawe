'use client'

import { useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Btn, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { baseName, downloadBlob } from '@/lib/image/util'
import { cleanPackage, readProps, PROP_TAGS, type PropKey, type ReportLine } from '@/lib/privacy/office'

const ACCEPT = '.docx,.xlsx,.pptx'

interface Result {
  name: string
  outName: string
  blob: Blob
  before: Record<PropKey, string>
  after: Record<PropKey, string>
  report: ReportLine[]
}

export default function OfficeCleaner({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  async function handle(f: File) {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const ext = /\.(docx|xlsx|pptx)$/i.exec(f.name)?.[1]?.toLowerCase()
      if (!ext) throw new Error('ext')
      // Loaded on first use so the zip library is not in the first load of other tools.
      const { default: JSZip } = await import('jszip')
      const zip = await JSZip.loadAsync(f)
      const names = Object.values(zip.files).filter((e) => !e.dir).map((e) => e.name)
      if (!names.includes('[Content_Types].xml')) throw new Error('shape')
      const texts: Record<string, string> = {}
      for (const n of names) {
        if (/\.(xml|rels)$/i.test(n)) texts[n] = await zip.file(n)!.async('string')
      }
      const cleaned = cleanPackage(texts, names)
      const out = new JSZip()
      for (const n of names) {
        if (cleaned.removed.includes(n)) continue
        if (n in cleaned.texts) out.file(n, cleaned.texts[n])
        else out.file(n, await zip.file(n)!.async('uint8array'))
      }
      const blob = await out.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: f.type || undefined })
      const changes = cleaned.report.reduce((n, r) => n + r.count, 0)
      setResult({
        name: f.name,
        outName: `${baseName(f.name)}-clean.${ext}`,
        blob,
        before: readProps(texts),
        after: readProps(cleaned.texts),
        report: cleaned.report,
      })
      onOutput({ kind: ext }, { changes })
    } catch (e) {
      const shape = e instanceof Error && e.message === 'shape'
      const badExt = e instanceof Error && e.message === 'ext'
      setError(
        badExt ? tx('Choose a .docx, .xlsx or .pptx file. Old .doc, .xls and .ppt files are not supported.', 'Pilih file .docx, .xlsx, atau .pptx. File .doc, .xls, dan .ppt lama tidak didukung.')
          : shape ? tx('This ZIP is not an Office document. Choose a real Word, Excel or PowerPoint file.', 'ZIP ini bukan dokumen Office. Pilih file Word, Excel, atau PowerPoint yang asli.')
          : tx('Could not open this file. It may be damaged, encrypted, or an old format.', 'File ini tidak bisa dibuka. Mungkin rusak, terenkripsi, atau format lama.'),
      )
    } finally {
      setBusy(false)
    }
  }

  function save() {
    if (result) downloadBlob(result.blob, result.outName)
  }

  const rows = Object.keys(PROP_TAGS) as PropKey[]
  const removedTotal = result ? result.report.reduce((n, r) => n + r.count, 0) : 0

  return (
    <Scroll>
      <Column width="lg">
        <div className="flex flex-col gap-5">
          <p className="text-sm text-d-muted">
            {tx(
              'Removes the author, editing history, comments, tracked changes, hidden text and thumbnail from a Word, Excel or PowerPoint file.',
              'Menghapus nama penulis, riwayat edit, komentar, perubahan terlacak, teks tersembunyi, dan thumbnail dari file Word, Excel, atau PowerPoint.',
            )}{' '}
            <span className="text-d-ink/70">
              {tx('Text, formatting and pictures are not changed. The file is cleaned in this browser and never uploaded.', 'Teks, format, dan gambar tidak diubah. File dibersihkan di browser ini dan tidak diunggah.')}
            </span>
          </p>

          <FilePicker
            accept={ACCEPT}
            label={busy ? tx('Cleaning…', 'Membersihkan…') : tx('Choose a Word, Excel or PowerPoint file', 'Pilih file Word, Excel, atau PowerPoint')}
            hint={tx('.docx, .xlsx or .pptx. Drop, click, or paste.', '.docx, .xlsx, atau .pptx. Seret, klik, atau tempel.')}
            disabled={busy}
            onFiles={(f) => void handle(f[0])}
          />

          {error && <Notice tone="error">{error}</Notice>}

          {!result && (
            <Section title={tx('What gets removed', 'Yang dihapus')}>
              <ul className="ml-5 list-disc space-y-1.5 text-sm">
                <li>{tx('Author, last editor, title, subject, keywords, comments, revision and dates (docProps/core.xml)', 'Penulis, pengedit terakhir, judul, subjek, kata kunci, komentar, revisi, dan tanggal (docProps/core.xml)')}</li>
                <li>{tx('Company and manager (docProps/app.xml)', 'Perusahaan dan manajer (docProps/app.xml)')}</li>
                <li>{tx('Custom document properties (docProps/custom.xml)', 'Properti dokumen kustom (docProps/custom.xml)')}</li>
                <li>{tx('Comments and reviewer name lists (comment and people parts)', 'Komentar dan daftar nama peninjau (bagian komentar dan people)')}</li>
                <li>{tx('Tracked deletions, and tracked insertions unwrapped so the new text stays', 'Penghapusan terlacak, dan sisipan terlacak dibuka agar teks barunya tetap ada')}</li>
                <li>{tx('Hidden text (runs marked as hidden)', 'Teks tersembunyi (run yang ditandai tersembunyi)')}</li>
                <li>{tx('Preview thumbnail (docProps/thumbnail)', 'Thumbnail pratinjau (docProps/thumbnail)')}</li>
              </ul>
            </Section>
          )}

          {result && (
            <>
              <Section
                title={tx('What was removed', 'Yang dihapus')}
                actions={<Btn variant="primary" onClick={save}><Download className="h-4 w-4" aria-hidden />{tx('Download cleaned file', 'Unduh file bersih')}</Btn>}
              >
                <p className="text-sm text-d-muted">
                  {tx(`${result.name}: ${removedTotal} change${removedTotal === 1 ? '' : 's'}. Saved as ${result.outName}.`, `${result.name}: ${removedTotal} perubahan. Disimpan sebagai ${result.outName}.`)}
                </p>
                {result.report.length === 0 ? (
                  <p className="text-sm">{tx('Nothing to remove. This file already has no personal metadata we check for.', 'Tidak ada yang perlu dihapus. File ini sudah tidak memiliki metadata pribadi yang kami cek.')}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="text-xs text-d-muted">
                        <tr><th scope="col" className="py-2 pr-3 font-medium">{tx('Part', 'Bagian')}</th><th scope="col" className="py-2 pr-3 font-medium">{tx('Action', 'Tindakan')}</th><th scope="col" className="py-2 text-right font-medium">{tx('Count', 'Jumlah')}</th></tr>
                      </thead>
                      <tbody>
                        {result.report.map((r, i) => (
                          <tr key={i} className="border-t border-d-border align-top">
                            <td className="py-2 pr-3 font-mono text-xs break-all">{r.part}</td>
                            <td className="py-2 pr-3">{r.action}</td>
                            <td className="py-2 text-right tabular-nums">{r.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Section>

              <Section title={tx('Before and after', 'Sebelum dan sesudah')}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs text-d-muted">
                      <tr><th scope="col" className="py-2 pr-3 font-medium">{tx('Property', 'Properti')}</th><th scope="col" className="py-2 pr-3 font-medium">{tx('Before', 'Sebelum')}</th><th scope="col" className="py-2 font-medium">{tx('After', 'Sesudah')}</th></tr>
                    </thead>
                    <tbody>
                      {rows.map((k) => (
                        <tr key={k} className="border-t border-d-border align-top">
                          <td className="py-2 pr-3">{PROP_TAGS[k].label}</td>
                          <td className="py-2 pr-3 break-all">{result.before[k] || '—'}</td>
                          <td className="py-2 break-all">{result.after[k] || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
              <Notice tone="info">
                {tx('Check the cleaned file in Word, Excel or PowerPoint once before sending it. Some apps write new metadata when you save.', 'Periksa file bersih di Word, Excel, atau PowerPoint sebelum mengirimnya. Beberapa aplikasi menulis metadata baru saat disimpan.')}
              </Notice>
            </>
          )}
        </div>
      </Column>
    </Scroll>
  )
}
