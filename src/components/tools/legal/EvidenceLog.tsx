'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Scroll, Column, Field, TextInput, Btn, IconBtn, CopyBtn, Notice, Empty, Section } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, formatBytes } from '@/lib/image/util'
import { sha256Hex, evidenceCsv, evidenceJson, type EvidenceRow } from '@/lib/legal/evidence'

type Meta = Pick<EvidenceRow, 'description' | 'source' | 'date' | 'custodian' | 'note'>
type Item = Omit<EvidenceRow, 'no'> & { id: string }

const todayIso = () => new Date().toISOString().slice(0, 10)

export default function EvidenceLog() {
  const tx = useInlineText()
  const [items, setItems] = useState<Item[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const rows = items.map((it, i) => ({ ...it, no: i + 1 }))
  const exportRows: EvidenceRow[] = rows.map((r) => {
    const { id, ...row } = r
    void id
    return row
  })

  async function addFiles(files: File[]) {
    setBusy(true)
    setError('')
    try {
      const added: Item[] = []
      for (const f of files) {
        const sha256 = await sha256Hex(await f.arrayBuffer())
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          fileName: f.name, size: f.size, sha256,
          description: '', source: '', date: todayIso(), custodian: '', note: '',
        })
      }
      setItems((prev) => [...prev, ...added])
    } catch {
      setError(tx('Could not read one of the files. Nothing was added for it.', 'Gagal membaca salah satu berkas. Berkas itu tidak ditambahkan.'))
    } finally {
      setBusy(false)
    }
  }

  function update(id: string, patch: Partial<Meta>) {
    setItems((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  const stamp = todayIso()

  return (
    <Scroll>
      <Column width="lg">
        <div className="space-y-1">
          <p className="text-sm text-d-ink">
            {tx('Hashes each file with SHA-256 on this device and keeps a register: what it is, where it came from, when, and who holds it.', 'Menghitung SHA-256 setiap berkas di perangkat ini dan menyimpan daftar: isi, asal, tanggal, dan pemegangnya.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('Files are not uploaded and the register lives in memory only. Export before you close the tab.', 'Berkas tidak diunggah dan daftar hanya di memori. Ekspor sebelum menutup tab.')}
          </p>
        </div>

        <FilePicker
          accept="*/*"
          multiple
          onFiles={addFiles}
          label={tx('Add evidence files', 'Tambah berkas bukti')}
          hint={busy ? tx('Hashing...', 'Menghitung hash...') : tx('Drop, click, or paste. Hashed locally.', 'Seret, klik, atau tempel. Dihitung di perangkat.')}
          disabled={busy}
        />
        {error && <Notice tone="error">{error}</Notice>}

        {rows.length === 0 ? (
          <Empty title={tx('No evidence yet', 'Belum ada bukti')}>
            {tx('Add a file to start the register. Each row gets a hash you can compare later.', 'Tambahkan berkas untuk memulai daftar. Setiap baris mendapat hash untuk dibandingkan nanti.')}
          </Empty>
        ) : (
          <Section title={tx(`Register (${rows.length})`, `Daftar (${rows.length})`)} actions={
            <div className="flex gap-2">
              <Btn size="sm" onClick={() => downloadBlob(new Blob([evidenceCsv(exportRows)], { type: 'text/csv' }), 'evidence-log.csv')}>CSV</Btn>
              <Btn size="sm" onClick={() => downloadBlob(new Blob([evidenceJson(exportRows)], { type: 'application/json' }), 'evidence-log.json')}>JSON</Btn>
            </div>
          }>
            <ol className="space-y-4">
              {rows.map((r) => (
                <li key={r.id} className="space-y-3 rounded-d border border-d-border bg-d-raised p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-d-ink">{r.no}. {r.fileName}</p>
                      <p className="text-xs text-d-muted">{formatBytes(r.size)}</p>
                    </div>
                    <IconBtn label={tx(`Remove ${r.fileName}`, `Hapus ${r.fileName}`)} onClick={() => setItems((prev) => prev.filter((x) => x.id !== r.id))}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </IconBtn>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="min-w-0 flex-1 break-all rounded bg-d-surface px-2 py-1 font-mono text-[11px] text-d-muted">SHA-256 {r.sha256}</code>
                    <CopyBtn value={r.sha256} label={tx('Copy hash', 'Salin hash')} />
                  </div>
                  <Field id={`ev-desc-${r.no}`} label={tx('Description', 'Uraian')}>
                    <TextInput id={`ev-desc-${r.no}`} value={r.description} onChange={(e) => update(r.id, { description: e.target.value })} />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id={`ev-src-${r.no}`} label={tx('Source / obtained from', 'Sumber / diperoleh dari')}>
                      <TextInput id={`ev-src-${r.no}`} value={r.source} onChange={(e) => update(r.id, { source: e.target.value })} />
                    </Field>
                    <Field id={`ev-date-${r.no}`} label={tx('Date obtained', 'Tanggal diperoleh')} hint={tx(`Default today (${stamp}).`, `Default hari ini (${stamp}).`)}>
                      <TextInput id={`ev-date-${r.no}`} type="date" value={r.date} onChange={(e) => update(r.id, { date: e.target.value })} />
                    </Field>
                    <Field id={`ev-cust-${r.no}`} label={tx('Custodian', 'Pemegang')}>
                      <TextInput id={`ev-cust-${r.no}`} value={r.custodian} onChange={(e) => update(r.id, { custodian: e.target.value })} />
                    </Field>
                    <Field id={`ev-note-${r.no}`} label={tx('Note', 'Catatan')}>
                      <TextInput id={`ev-note-${r.no}`} value={r.note} onChange={(e) => update(r.id, { note: e.target.value })} />
                    </Field>
                  </div>
                </li>
              ))}
            </ol>
          </Section>
        )}
        <p className="text-xs text-d-muted">{tx('A hash shows the file did not change since it was logged. It does not prove authenticity or chain of custody on its own.', 'Hash menunjukkan berkas tidak berubah sejak dicatat. Hash saja tidak membuktikan keaslian atau rantai pengawasan.')}</p>
      </Column>
    </Scroll>
  )
}
