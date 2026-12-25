'use client'

import { useEffect, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ChevronDown, ChevronUp, CornerDownRight, Download, Plus, Trash2 } from 'lucide-react'
import { Scroll, Column, Btn, Notice, TextInput, IconBtn } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBytes, withSuffix } from '@/lib/pdf/pdfjs'
import {
  addChild, canMove, flatten, fromRaw, makeNode, moveNode, pageError, removeNode, updateNode,
  writeOutline, type BookmarkNode, type RawOutline,
} from '@/lib/pdf/outline'
import { usePdfFile, type PdfFile } from './parts/usePdfFile'
import { FileBar, Problem } from './parts/parts'

interface PdfOutlineNode { title: string; dest: string | unknown[] | null; items?: PdfOutlineNode[] }

/** Named destinations and explicit destinations both become a 1-based page. Unresolvable ones give null. */
async function resolvePages(doc: PDFDocumentProxy, items: PdfOutlineNode[]): Promise<RawOutline[]> {
  const out: RawOutline[] = []
  for (const it of items) {
    let page: number | null = null
    try {
      const dest = typeof it.dest === 'string' ? await doc.getDestination(it.dest) : it.dest
      if (Array.isArray(dest) && dest[0]) page = (await doc.getPageIndex(dest[0] as Parameters<PDFDocumentProxy['getPageIndex']>[0])) + 1
    } catch {
      page = null
    }
    out.push({ title: String(it.title ?? ''), page, items: await resolvePages(doc, it.items ?? []) })
  }
  return out
}

interface Loaded { file: PdfFile; tree: BookmarkNode[]; failed: boolean }

export default function PdfBookmarks() {
  const tx = useInlineText()
  const { file, loading, error, load, clear } = usePdfFile()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  // Edits are tagged with their file, so a new file starts from its own outline.
  const [edit, setEdit] = useState<{ file: PdfFile; tree: BookmarkNode[] } | null>(null)
  const [saveError, setSaveError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!file) return
    let alive = true
    void (async () => {
      try {
        const raw = ((await file.doc.getOutline()) ?? []) as PdfOutlineNode[]
        const tree = fromRaw(await resolvePages(file.doc, raw))
        if (alive) setLoaded({ file, tree, failed: false })
      } catch {
        if (alive) setLoaded({ file, tree: [], failed: true })
      }
    })()
    return () => { alive = false }
  }, [file])

  const ready = !!file && loaded?.file === file
  const tree: BookmarkNode[] = edit && edit.file === file ? edit.tree : ready && loaded ? loaded.tree : []
  const setTree = (next: BookmarkNode[]) => { if (file) setEdit({ file, tree: next }) }
  const total = file?.pageCount ?? 0
  const rows = flatten(tree)
  const problems = rows.map((r) => pageError(r.page, total) ?? (r.title.trim() ? null : tx('Give the bookmark a title.', 'Beri judul pada bookmark.')))
  const hasProblem = problems.some(Boolean)

  const save = async () => {
    if (!file || hasProblem) return
    setBusy(true)
    setSaveError('')
    try {
      const bytes = await writeOutline(file.bytes, tree)
      downloadBytes(bytes, withSuffix(file.name, '-bookmarks'))
    } catch {
      setSaveError(tx('Could not write the bookmarks. The file may be damaged or protected.', 'Bookmark tidak bisa ditulis. Mungkin rusak atau dilindungi.'))
    } finally {
      setBusy(false)
    }
  }

  const newNode = (page: number) => makeNode(tx('New bookmark', 'Bookmark baru'), page)

  return (
    <Scroll>
      <Column width="lg">
        <div className="flex flex-col gap-5">
          <p className="text-sm text-d-muted">
            {tx(
              'Shows the bookmarks (outline) of a PDF as a tree. Add, rename, move, or delete them, then save a copy.',
              'Menampilkan bookmark (daftar isi) PDF sebagai pohon. Tambah, ubah nama, pindahkan, atau hapus, lalu simpan salinan.',
            )}{' '}
            <span className="text-d-ink/70">
              {tx('It does NOT change the pages or their content. Each bookmark jumps to the top of its page. Stays on your device.', 'TIDAK mengubah halaman atau isinya. Setiap bookmark melompat ke bagian atas halamannya. Tetap di perangkat Anda.')}
            </span>
          </p>

          {file ? (
            <FileBar name={file.name} size={file.size} pages={file.pageCount} onChange={() => { clear(); setEdit(null); setLoaded(null) }} />
          ) : (
            <FilePicker
              accept="application/pdf,.pdf"
              label={loading ? tx('Reading PDF…', 'Membaca PDF…') : tx('Choose a PDF', 'Pilih PDF')}
              hint={tx('Drop, click, or paste. Stays on your device.', 'Seret, klik, atau tempel. Tetap di perangkat Anda.')}
              disabled={loading}
              onFiles={(f) => void load(f[0])}
            />
          )}
          <Problem>{error}</Problem>
          <Problem>{saveError}</Problem>
          {file && !ready && <Notice tone="info">{tx('Reading the outline…', 'Membaca daftar isi…')}</Notice>}
          {ready && loaded?.failed && <Notice tone="info">{tx('Could not read the existing outline. You can build a new one.', 'Daftar isi lama tidak bisa dibaca. Anda bisa membuat yang baru.')}</Notice>}
          {ready && !loaded?.failed && rows.length === 0 && (
            <Notice tone="info">{tx('This PDF has no bookmarks. Add the first one below.', 'PDF ini belum punya bookmark. Tambahkan yang pertama di bawah.')}</Notice>
          )}

          {ready && (
            <section className="flex flex-col gap-4 rounded-d border border-d-border bg-d-raised p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">{tx(`${rows.length} bookmarks`, `${rows.length} bookmark`)}</p>
                <Btn size="md" onClick={() => setTree(addChild(tree, null, newNode(1)))}>
                  <Plus className="h-4 w-4" aria-hidden />{tx('Add bookmark', 'Tambah bookmark')}
                </Btn>
              </div>

              <ul className="flex flex-col gap-2">
                {rows.map((r, i) => (
                  <li key={r.id} style={{ paddingLeft: `${r.depth * 1.25}rem` }} className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <TextInput
                        aria-label={tx('Bookmark title', 'Judul bookmark')}
                        value={r.title}
                        onChange={(e) => setTree(updateNode(tree, r.id, { title: e.target.value }))}
                        className="min-w-0 flex-1 basis-48"
                      />
                      <TextInput
                        aria-label={tx('Page number', 'Nomor halaman')}
                        type="number"
                        min={1}
                        max={total}
                        value={Number.isFinite(r.page) ? r.page : ''}
                        onChange={(e) => setTree(updateNode(tree, r.id, { page: Math.trunc(Number(e.target.value)) }))}
                        className="w-24 font-mono"
                      />
                      <IconBtn label={tx('Move up', 'Naikkan')} className="h-11 w-11 sm:h-8 sm:w-8" disabled={!canMove(tree, r.id, -1)} onClick={() => setTree(moveNode(tree, r.id, -1))}>
                        <ChevronUp className="h-4 w-4" aria-hidden />
                      </IconBtn>
                      <IconBtn label={tx('Move down', 'Turunkan')} className="h-11 w-11 sm:h-8 sm:w-8" disabled={!canMove(tree, r.id, 1)} onClick={() => setTree(moveNode(tree, r.id, 1))}>
                        <ChevronDown className="h-4 w-4" aria-hidden />
                      </IconBtn>
                      <IconBtn label={tx('Add inside this bookmark', 'Tambah di dalam bookmark ini')} className="h-11 w-11 sm:h-8 sm:w-8" onClick={() => setTree(addChild(tree, r.id, newNode(Number.isFinite(r.page) ? r.page : 1)))}>
                        <CornerDownRight className="h-4 w-4" aria-hidden />
                      </IconBtn>
                      <IconBtn label={tx('Delete bookmark and its children', 'Hapus bookmark beserta isinya')} className="h-11 w-11 sm:h-8 sm:w-8" onClick={() => setTree(removeNode(tree, r.id))}>
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </IconBtn>
                    </div>
                    {problems[i] && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{problems[i]}</p>}
                  </li>
                ))}
              </ul>

              <div className="flex flex-col gap-2 border-t border-d-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-d-muted">{tx('Move up/down only reorders bookmarks at the same level.', 'Naik/turun hanya mengubah urutan bookmark di tingkat yang sama.')}</p>
                <Btn variant="primary" size="lg" disabled={hasProblem || busy} onClick={() => void save()}>
                  <Download className="h-4 w-4" aria-hidden />{busy ? tx('Writing…', 'Menulis…') : tx('Download PDF', 'Unduh PDF')}
                </Btn>
              </div>
            </section>
          )}
        </div>
      </Column>
    </Scroll>
  )
}
