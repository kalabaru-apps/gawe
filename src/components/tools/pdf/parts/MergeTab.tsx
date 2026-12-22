'use client'

import { useRef, useState } from 'react'
import { Loader2, Merge, Plus } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { analytics } from '@/lib/analytics'
import { Btn, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBytes, formatBytes } from '@/lib/pdf/pdfjs'
import { friendlyPdfError } from './usePdfFile'
import { ReorderList } from './ReorderList'
import { ActionBar, Card, DownloadBtn, Intro, sizeLine } from './parts'

interface Item { id: string; file: File; pages: number }
interface Result { bytes: Uint8Array; pages: number; sig: string; inSize: number }

let seq = 0

export default function MergeTab({ onOutput }: ToolProps) {
  const [items, setItems] = useState<Item[]>([])
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [problems, setProblems] = useState<string[]>([])
  const [fail, setFail] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [over, setOver] = useState(false)
  const more = useRef<HTMLInputElement>(null)
  const cancel = useRef(false)

  async function add(list: File[]) {
    setReading(true)
    const bad: string[] = []
    const good: Item[] = []
    const { PDFDocument } = await import('pdf-lib')
    for (const f of list) {
      if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) { bad.push(`${f.name} is not a PDF.`); continue }
      try {
        const doc = await PDFDocument.load(await f.arrayBuffer())
        good.push({ id: `f${++seq}`, file: f, pages: doc.getPageCount() })
      } catch (e) {
        bad.push(`${f.name}: ${friendlyPdfError(e)}`)
      }
      await new Promise((r) => setTimeout(r))
    }
    setItems((cur) => [...cur, ...good])
    setProblems(bad)
    setReading(false)
  }

  const totalPages = items.reduce((s, x) => s + x.pages, 0)
  const totalSize = items.reduce((s, x) => s + x.file.size, 0)
  const sig = items.map((x) => x.id).join('|')
  const fresh = result && result.sig === sig ? result : null

  async function merge() {
    if (items.length < 2) return
    setBusy(true)
    setFail('')
    cancel.current = false
    try {
      const { PDFDocument } = await import('pdf-lib')
      const out = await PDFDocument.create()
      for (let i = 0; i < items.length; i++) {
        if (cancel.current) { setProgress(''); setBusy(false); return }
        setProgress(`Adding file ${i + 1} of ${items.length}`)
        await new Promise((r) => setTimeout(r))
        const src = await PDFDocument.load(await items[i].file.arrayBuffer())
        const copied = await out.copyPages(src, src.getPageIndices())
        copied.forEach((p) => out.addPage(p))
      }
      const bytes = await out.save()
      setResult({ bytes, pages: out.getPageCount(), sig, inSize: totalSize })
      analytics.buttonClick('pdf-tools', 'merge')
      onOutput({ mode: 'merge', files: items.length }, { pageCount: out.getPageCount(), size: bytes.byteLength })
    } catch {
      setFail('Could not join these PDFs. One of them may be damaged. Remove files one at a time to find it.')
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  const hint = items.length === 0 ? 'Add two or more PDFs.' : items.length === 1 ? 'Add at least one more PDF.' : `${items.length} files, ${totalPages} pages, ${formatBytes(totalSize)}`

  return (
    <div className="flex flex-col gap-4">
      <FilePicker accept="application/pdf" multiple label={reading ? 'Reading PDFs…' : 'Choose PDFs to join'} hint="Drop several files, or click to choose. Stays on your device." disabled={reading || busy} onFiles={(f) => void add(f)} />
      <Intro purpose="Join several PDFs into one, in the order shown below." not="Bookmarks and form fields of the originals are not kept." />
      {problems.map((p) => <Notice key={p} tone="error">{p}</Notice>)}

      <Card title={`Files to join${items.length ? ` (${items.length})` : ''}`}>
        <div
          onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) void add(Array.from(e.dataTransfer.files)) }}
          className={cn('rounded-d', over && 'outline-2 outline-dashed outline-d-accent')}
        >
          {items.length === 0 ? (
            <p className="rounded-d border border-dashed border-d-border p-6 text-center text-sm text-d-muted">Your files will be listed here. Drag the grip or use the arrows to change the order.</p>
          ) : (
            <ReorderList
              items={items}
              onChange={setItems}
              label="Files to join, in order"
              disabled={busy}
              nameOf={(it) => it.file.name}
              info={(it) => (
                <>
                  <p className="truncate text-sm font-medium" title={it.file.name}>{it.file.name}</p>
                  <p className="text-xs text-d-muted">{it.pages} page{it.pages === 1 ? '' : 's'} · {formatBytes(it.file.size)}</p>
                </>
              )}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Btn size="lg" disabled={reading || busy} onClick={() => more.current?.click()}><Plus className="h-4 w-4" aria-hidden />Add more files</Btn>
          <Btn variant="quiet" size="lg" disabled={items.length === 0 || busy} onClick={() => { setItems([]); setProblems([]); setFail('') }}>Clear all</Btn>
          <input ref={more} type="file" accept="application/pdf" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { void add(Array.from(e.target.files ?? [])); e.target.value = '' }} />
        </div>
      </Card>

      {fail && <Notice tone="error">{fail}</Notice>}
      {fresh && <Notice tone="ok">Done: {sizeLine(fresh.pages, fresh.bytes.byteLength, fresh.inSize)} from {items.length} files.</Notice>}

      <ActionBar status={busy ? progress : hint}>
        {busy && <Btn size="lg" onClick={() => { cancel.current = true }}>Cancel</Btn>}
        {fresh
          ? <DownloadBtn onClick={() => downloadBytes(fresh.bytes, 'merged.pdf')} />
          : (
            <Btn variant="primary" size="lg" disabled={items.length < 2 || busy || reading} onClick={() => void merge()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Merge className="h-4 w-4" aria-hidden />}
              {busy ? 'Joining…' : `Join ${items.length || ''} PDFs`.replace('  ', ' ')}
            </Btn>
          )}
      </ActionBar>
    </div>
  )
}
