'use client'

/** Exhibit Stamper & Index: stamp P-1, P-2 ... on the first page of each PDF and write an index page. All local. */
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Download, FileText, Stamp, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Btn, IconBtn, Notice, Chip, Section } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBytes, formatBytes } from '@/lib/pdf/pdfjs'
import { buildExhibitPack, exhibitLabel, pageCount, validPrefix, type IndexText } from '@/lib/legal/exhibit'

interface Item { id: string; name: string; bytes: Uint8Array; size: number; pages: number; description: string }

const PREFIXES = ['P-', 'T-', 'A-']
let seq = 0

export default function ExhibitStamper({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const init = (initialState ?? {}) as Record<string, unknown>
  const [prefix, setPrefix] = useState(typeof init.prefix === 'string' ? init.prefix : 'P-')
  const [start, setStart] = useState(typeof init.start === 'number' && init.start >= 0 ? Math.floor(init.start) : 1)
  const [items, setItems] = useState<Item[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')

  const prefixOk = validPrefix(prefix)
  const labels = useMemo(() => items.map((_, i) => exhibitLabel(prefix, start, i)), [items, prefix, start])

  async function add(files: File[]) {
    setError(''); setDone('')
    const added: Item[] = []
    const failed: string[] = []
    for (const f of files) {
      try {
        const bytes = new Uint8Array(await f.arrayBuffer())
        added.push({ id: `${++seq}`, name: f.name, bytes, size: f.size, pages: await pageCount(bytes), description: f.name.replace(/\.pdf$/i, '') })
      } catch {
        failed.push(f.name)
      }
    }
    if (failed.length) setError(tx(`Could not read: ${failed.join(', ')}. They may be encrypted or damaged. Try PDF Unlock & Repair first.`, `Tidak bisa dibaca: ${failed.join(', ')}. Mungkin terenkripsi atau rusak. Coba Buka Kunci & Perbaiki PDF dulu.`))
    setItems((prev) => [...prev, ...added])
  }

  function move(i: number, d: -1 | 1) {
    setItems((prev) => {
      const j = i + d
      if (j < 0 || j >= prev.length) return prev
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]]
      return next
    })
  }

  function patch(id: string, description: string) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, description } : it)))
  }

  const indexText: IndexText = {
    title: tx('Exhibit index', 'Daftar bukti'),
    exhibit: tx('Exhibit', 'Bukti'),
    file: tx('File', 'Berkas'),
    pages: tx('Pages', 'Hal.'),
    startPage: tx('Starts at page', 'Mulai hal.'),
    description: tx('Description', 'Keterangan'),
    empty: tx('No exhibits added.', 'Belum ada bukti.'),
    note: tx('Each exhibit is stamped on its first page. Labels outside Latin letters show as ?.', 'Tiap bukti diberi cap di halaman pertama. Huruf di luar Latin tampil sebagai ?.'),
  }

  async function run(kind: 'bundle' | 'index') {
    if (busy || !items.length || !prefixOk) return
    setBusy(true); setError(''); setDone('')
    try {
      const pack = await buildExhibitPack(items.map((it) => ({ name: it.name, bytes: it.bytes, description: it.description })), labels, indexText)
      if (kind === 'bundle') downloadBytes(pack.merged, 'exhibit-bundle.pdf')
      else downloadBytes(pack.index, 'exhibit-index.pdf')
      setDone(tx(`Done. ${pack.entries.length} exhibits, ${formatBytes(pack.merged.length)}.`, `Selesai. ${pack.entries.length} bukti, ${formatBytes(pack.merged.length)}.`))
      onOutput({ prefix, start }, { exhibits: pack.entries.length, kind, bytes: pack.merged.length })
    } catch {
      setError(tx('The bundle could not be built. One of the PDFs may be damaged or encrypted.', 'Berkas tidak bisa dibuat. Salah satu PDF mungkin rusak atau terenkripsi.'))
    } finally {
      setBusy(false)
    }
  }

  const total = items.reduce((n, it) => n + it.pages, 0)

  return (
    <Scroll>
      <Column width="lg">
        <div className="-mt-2 text-sm text-d-muted">
          <p>{tx('Stamp an exhibit label on the first page of each PDF, then add an index page in front. Everything runs on this device.', 'Beri cap label bukti di halaman pertama tiap PDF, lalu tambahkan halaman daftar di depan. Semua berjalan di perangkat ini.')}</p>
          <p>{tx('Not done: no OCR, no bookmarks, no Bates sequence across files. Check numbering against your court or agency rule.', 'Tidak dilakukan: tanpa OCR, tanpa bookmark, tanpa nomor Bates lintas berkas. Cek penomoran dengan aturan pengadilan atau instansi Anda.')}</p>
          <p className="mt-1 text-xs">{tx('Guide, not legal advice.', 'Panduan, bukan nasihat hukum.')}</p>
        </div>

        <Section title={tx('Exhibit label', 'Label bukti')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx('Prefix', 'Awalan')} id="ex-prefix" error={prefixOk ? undefined : tx('Use up to 10 letters, digits, space, dot, dash or underscore.', 'Maksimal 10 huruf, angka, spasi, titik, strip, atau garis bawah.')}>
              <TextInput id="ex-prefix" value={prefix} onChange={(e) => setPrefix(e.target.value)} />
            </Field>
            <Field label={tx('First number', 'Nomor pertama')} id="ex-start">
              <TextInput id="ex-start" type="number" inputMode="numeric" min={0} value={start} onChange={(e) => setStart(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-d-muted">{tx('Try:', 'Coba:')}</span>
            {PREFIXES.map((p) => (
              <Chip key={p} on={prefix === p} onClick={() => setPrefix(p)} title={p === 'P-' ? tx('Plaintiff', 'Penggugat') : p === 'T-' ? tx('Defendant', 'Tergugat') : tx('Alternative', 'Alternatif')}>{p}</Chip>
            ))}
          </div>
        </Section>

        <FilePicker accept="application/pdf" multiple onFiles={add} label={tx('Add PDFs', 'Tambah PDF')} hint={tx('Choose several PDFs in the order you want. Stays on your device.', 'Pilih beberapa PDF sesuai urutan. Tetap di perangkat Anda.')} />

        {error && <Notice tone="error">{error}</Notice>}

        {items.length === 0 ? (
          <Notice tone="info">{tx(`Example: with prefix ${prefix || 'P-'} and first number ${start}, three files become ${exhibitLabel(prefix, start, 0)}, ${exhibitLabel(prefix, start, 1)}, ${exhibitLabel(prefix, start, 2)}.`, `Contoh: dengan awalan ${prefix || 'P-'} dan nomor pertama ${start}, tiga berkas menjadi ${exhibitLabel(prefix, start, 0)}, ${exhibitLabel(prefix, start, 1)}, ${exhibitLabel(prefix, start, 2)}.`)}</Notice>
        ) : (
          <ul className="flex flex-col gap-2" aria-label={tx('Exhibits in order', 'Bukti sesuai urutan')}>
            {items.map((it, i) => (
              <li key={it.id} className="flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="w-16 shrink-0 font-mono text-sm font-semibold">{labels[i]}</span>
                  <FileText className="h-4 w-4 shrink-0 text-d-muted" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{it.name}</p>
                    <p className="text-xs text-d-muted">{tx(`${it.pages} pages, ${formatBytes(it.size)}`, `${it.pages} halaman, ${formatBytes(it.size)}`)}</p>
                  </div>
                </div>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <label htmlFor={`ex-desc-${it.id}`} className="sr-only">{tx(`Description for ${labels[i]}`, `Keterangan untuk ${labels[i]}`)}</label>
                  <TextInput id={`ex-desc-${it.id}`} value={it.description} onChange={(e) => patch(it.id, e.target.value)} className="min-w-0 flex-1" placeholder={tx('Description', 'Keterangan')} />
                  <IconBtn label={tx(`Move ${labels[i]} up`, `Naikkan ${labels[i]}`)} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                  <IconBtn label={tx(`Move ${labels[i]} down`, `Turunkan ${labels[i]}`)} disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                  <IconBtn label={tx(`Remove ${it.name}`, `Hapus ${it.name}`)} onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Btn variant="primary" size="lg" disabled={busy || !items.length || !prefixOk} onClick={() => run('bundle')}>
            <Stamp className="h-4 w-4" aria-hidden />{busy ? tx('Building...', 'Membuat...') : tx('Download bundle', 'Unduh berkas gabungan')}
          </Btn>
          <Btn disabled={busy || !items.length || !prefixOk} onClick={() => run('index')}>
            <Download className="h-4 w-4" aria-hidden />{tx('Index only', 'Daftar saja')}
          </Btn>
          <p className="min-w-0 flex-1 text-sm text-d-muted" aria-live="polite">
            {done || (items.length ? tx(`${items.length} files, ${total} pages in total. Index page is added in front.`, `${items.length} berkas, ${total} halaman. Halaman daftar ditambahkan di depan.`) : tx('Add PDFs to start.', 'Tambahkan PDF untuk mulai.'))}
          </p>
        </div>
      </Column>
    </Scroll>
  )
}
