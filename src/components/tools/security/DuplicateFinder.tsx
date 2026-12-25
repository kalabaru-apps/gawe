'use client'

import { useState } from 'react'
import { Download, Search, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Btn, Notice, Stat, IconBtn } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, formatBytes } from '@/lib/image/util'
import { sha256Hex } from '@/lib/privacy/hash'
import { sizeGroups, hashGroups, reclaimable, toCsv } from '@/lib/privacy/dupes'

interface Entry { id: number; name: string; size: number; hash?: string }
interface Hashed extends Entry { hash: string }
interface Group { hash: string; size: number; files: Hashed[] }

export default function DuplicateFinder({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [files, setFiles] = useState<File[]>([])
  const [groups, setGroups] = useState<Group[] | null>(null)
  const [keepPick, setKeepPick] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')

  const addFiles = (list: File[]) => { setFiles((p) => [...p, ...list]); setGroups(null) }
  const removeAt = (i: number) => { setFiles((p) => p.filter((_, k) => k !== i)); setGroups(null) }

  const scan = async () => {
    setBusy(true)
    setError('')
    setGroups(null)
    setKeepPick({})
    try {
      // Size first: a file whose size is unique cannot have a duplicate, so it is never read.
      const candidates = sizeGroups(files.map((f, id) => ({ id, name: f.name, size: f.size }))).flat()
      const hashed: Hashed[] = []
      for (let n = 0; n < candidates.length; n++) {
        const c = candidates[n]
        setProgress(`${n + 1} / ${candidates.length}`)
        const hash = await sha256Hex(new Uint8Array(await files[c.id].arrayBuffer()))
        hashed.push({ ...c, hash })
      }
      const found: Group[] = hashGroups(hashed).map((g) => ({ hash: g[0].hash, size: g[0].size, files: g }))
      setGroups(found)
      onOutput({ files: files.length }, { groups: found.length, reclaimableBytes: reclaimable(found.map((g) => ({ size: g.size, count: g.files.length }))) })
    } catch (e) {
      setError((e as Error).message || tx('Could not read one of the files.', 'Tidak dapat membaca salah satu file.'))
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  // The first file in each group is kept unless the user picks another one.
  const keepFor = (g: Group) => keepPick[g.hash] ?? g.files[0].id
  const dupCount = (groups ?? []).reduce((n, g) => n + g.files.length - 1, 0)
  const freed = groups ? reclaimable(groups.map((g) => ({ size: g.size, count: g.files.length }))) : 0

  const downloadCsv = () => {
    if (!groups) return
    const rows: (string | number)[][] = [['group', 'sha256', 'size_bytes', 'file_name', 'status']]
    groups.forEach((g, gi) => g.files.forEach((f) => rows.push([gi + 1, g.hash, g.size, f.name, keepFor(g) === f.id ? 'keep' : 'duplicate'])))
    // BOM so Excel reads UTF-8 file names correctly.
    downloadBlob(new Blob(['\uFEFF' + toCsv(rows)], { type: 'text/csv;charset=utf-8' }), 'gawe-duplicates.csv')
  }

  return (
    <Scroll>
      <Column width="lg">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-d-muted">
            {tx(
              'Finds files that are exactly identical. Files are grouped by size, then compared by SHA-256 hash.',
              'Mencari file yang benar-benar identik. File dikelompokkan dulu per ukuran, lalu dibandingkan dengan hash SHA-256.',
            )}
          </p>
          <p className="text-sm text-d-muted">
            {tx(
              'This tool never deletes anything. It only reports. You choose which copy to keep and remove the rest in your file manager.',
              'Alat ini tidak pernah menghapus apa pun. Alat hanya melaporkan. Anda memilih salinan yang disimpan, lalu menghapus sisanya di pengelola file Anda.',
            )}
          </p>
        </section>

        <Section title={tx('Files', 'File')}>
          <FilePicker
            accept="*/*"
            multiple
            onFiles={addFiles}
            label={files.length ? tx('Add more files', 'Tambah file') : tx('Choose files to check', 'Pilih file untuk diperiksa')}
            hint={tx('Drop, click, or paste. Files stay on your device and are only read, never changed.', 'Seret, klik, atau tempel. File tetap di perangkat Anda dan hanya dibaca, tidak diubah.')}
          />
          {files.length > 0 && (
            <ul className="flex flex-col divide-y divide-d-border rounded-d border border-d-border bg-d-raised">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-2 px-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-d-muted">{formatBytes(f.size)}</span>
                  <IconBtn label={tx(`Remove ${f.name}`, `Hapus ${f.name} dari daftar`)} onClick={() => removeAt(i)} disabled={busy}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </IconBtn>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Btn variant="primary" size="lg" onClick={() => void scan()} disabled={busy || files.length < 2}>
              <Search className="h-4 w-4" aria-hidden />
              {busy ? `${tx('Hashing', 'Menghitung hash')} ${progress}` : tx('Find duplicates', 'Cari duplikat')}
            </Btn>
            {files.length < 2 && <span className="text-sm text-d-muted">{tx('Add at least two files.', 'Tambahkan minimal dua file.')}</span>}
          </div>
        </Section>

        {error && <Notice tone="error">{error}</Notice>}

        {groups && (
          <Section title={tx('Result', 'Hasil')}>
            {groups.length === 0 ? (
              <Notice tone="ok">{tx('No identical files found.', 'Tidak ada file identik.')}</Notice>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-4 rounded-d border border-d-border bg-d-surface p-4">
                  <Stat label={tx('Groups', 'Grup')} value={groups.length} />
                  <Stat label={tx('Extra copies', 'Salinan lebih')} value={dupCount} />
                  <Stat label={tx('Space to free', 'Ruang yang bisa dibebaskan')} value={formatBytes(freed)} />
                </div>
                {groups.map((g, gi) => (
                  <fieldset key={g.hash} className="flex flex-col gap-1 rounded-d border border-d-border p-3">
                    <legend className="px-1 text-sm font-medium">
                      {tx('Group', 'Grup')} {gi + 1} · {formatBytes(g.size)} · {g.files.length} {tx('identical files', 'file identik')}
                    </legend>
                    <p className="break-all font-mono text-xs text-d-muted">SHA-256 {g.hash}</p>
                    {g.files.map((f) => (
                      <label key={f.id} className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-sm">
                        <input
                          type="radio"
                          name={`keep-${g.hash}`}
                          checked={keepFor(g) === f.id}
                          onChange={() => setKeepPick((p) => ({ ...p, [g.hash]: f.id }))}
                          className="h-4 w-4 shrink-0 accent-d-accent"
                        />
                        <span className="min-w-0 flex-1 break-all">{f.name}</span>
                        <span className="shrink-0 text-xs text-d-muted">
                          {keepFor(g) === f.id ? tx('Keep', 'Simpan') : tx('Duplicate', 'Duplikat')}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ))}
                <div>
                  <Btn size="md" onClick={downloadCsv}>
                    <Download className="h-4 w-4" aria-hidden />
                    {tx('Download CSV report', 'Unduh laporan CSV')}
                  </Btn>
                </div>
              </>
            )}
          </Section>
        )}

        <Notice tone="info">
          {tx(
            'Each file is read fully into memory to hash it, so very large files (about 1 GB or more) can fail on some devices.',
            'Setiap file dibaca penuh ke memori untuk dihitung hash-nya, jadi file sangat besar (sekitar 1 GB atau lebih) bisa gagal di sebagian perangkat.',
          )}
        </Notice>
      </Column>
    </Scroll>
  )
}
