'use client'

import { useState } from 'react'
import { Scissors, Loader2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Btn, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBytes, withSuffix } from '@/lib/pdf/pdfjs'
import { usePdfFile, useReset } from './usePdfFile'
import { PageGrid, PageSelector, usePageSelection } from './PageGrid'
import { ActionBar, Card, DownloadBtn, FileBar, Intro, Problem, sizeLine } from './parts'

interface Result { bytes: Uint8Array; pages: number; sig: string }

export default function SplitTab({ onOutput }: ToolProps) {
  const { file, loading, error, load, clear } = usePdfFile()
  const sel = usePageSelection(file?.pageCount ?? 0)
  const [busy, setBusy] = useState(false)
  const [fail, setFail] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  useReset(file, () => { sel.setSelected(new Set()); setResult(null); setFail('') })

  const sig = [...sel.selected].sort((a, b) => a - b).join(',')
  const fresh = result && result.sig === sig ? result : null
  const n = sel.selected.size

  async function extract() {
    if (!file || n === 0) return
    setBusy(true)
    setFail('')
    try {
      await new Promise((r) => setTimeout(r))
      const { PDFDocument } = await import('pdf-lib')
      const src = await PDFDocument.load(file.bytes)
      const out = await PDFDocument.create()
      const copied = await out.copyPages(src, [...sel.selected].sort((a, b) => a - b))
      copied.forEach((p) => out.addPage(p))
      const bytes = await out.save()
      setResult({ bytes, pages: n, sig })
      analytics.buttonClick('pdf-tools', 'split')
      onOutput({ mode: 'split', selected: n }, { pageCount: n, size: bytes.byteLength })
    } catch {
      setFail('Could not build the new PDF. The file may be damaged or protected. Try another PDF.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {file
        ? <FileBar name={file.name} size={file.size} pages={file.pageCount} onChange={clear} />
        : <FilePicker accept="application/pdf" label={loading ? 'Reading PDF…' : 'Choose a PDF to split'} disabled={loading} onFiles={(f) => void load(f[0])} />}
      <Intro purpose="Pick the pages you want and save them as a new PDF." not="Your original file is not changed." />
      <Problem>{error}</Problem>

      <Card title="Pages to keep">
        <PageSelector id="split-range" pageCount={file?.pageCount ?? 0} selected={sel.selected} onSelect={sel.setSelected} shortcut={sel.shortcut} disabled={!file || busy} />
      </Card>

      {file ? <PageGrid doc={file.doc} selected={sel.selected} onClick={sel.click} disabled={busy} /> : (
        <p className="rounded-d border border-dashed border-d-border p-6 text-center text-sm text-d-muted">Page thumbnails appear here after you choose a file.</p>
      )}

      {fail && <Notice tone="error">{fail}</Notice>}
      {fresh && <Notice tone="ok">Done: {sizeLine(fresh.pages, fresh.bytes.byteLength, file?.size)}</Notice>}

      <ActionBar status={file ? (n === 0 ? 'Select at least one page.' : undefined) : undefined}>
        {fresh && file
          ? <DownloadBtn onClick={() => downloadBytes(fresh.bytes, withSuffix(file.name, '-extracted'))} />
          : (
            <Btn variant="primary" size="lg" disabled={!file || n === 0 || busy} onClick={() => void extract()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Scissors className="h-4 w-4" aria-hidden />}
              {busy ? 'Working…' : `Extract ${n} page${n === 1 ? '' : 's'}`}
            </Btn>
          )}
      </ActionBar>
    </div>
  )
}
