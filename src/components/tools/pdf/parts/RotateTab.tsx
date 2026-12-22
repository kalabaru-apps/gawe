'use client'

import { useState } from 'react'
import { RotateCcw, RotateCw, Loader2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Btn, IconBtn, Notice, Seg } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBytes, withSuffix } from '@/lib/pdf/pdfjs'
import { usePdfFile, useReset } from './usePdfFile'
import { PageGrid, PageSelector, usePageSelection } from './PageGrid'
import { ActionBar, Card, DownloadBtn, FileBar, Intro, Problem, sizeLine } from './parts'

type Scope = 'all' | 'selected'
interface Result { bytes: Uint8Array; changed: number; sig: string }

const norm = (d: number) => ((d % 360) + 360) % 360

export default function RotateTab({ onOutput }: ToolProps) {
  const { file, loading, error, load, clear } = usePdfFile()
  const sel = usePageSelection(file?.pageCount ?? 0)
  const [rot, setRot] = useState<Record<number, number>>({})
  const [scope, setScope] = useState<Scope>('all')
  const [busy, setBusy] = useState(false)
  const [fail, setFail] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  useReset(file, () => { sel.setSelected(new Set()); setRot({}); setResult(null); setFail('') })

  const count = file?.pageCount ?? 0
  const changed = Object.values(rot).filter((d) => d !== 0).length
  const sig = JSON.stringify(rot)
  const fresh = result && result.sig === sig ? result : null

  const turn = (indices: number[], d: number) => setRot((cur) => {
    const next = { ...cur }
    for (const i of indices) next[i] = norm((next[i] ?? 0) + d)
    return next
  })
  const targets = () => scope === 'all' ? Array.from({ length: count }, (_, i) => i) : [...sel.selected]

  async function apply() {
    if (!file || changed === 0) return
    setBusy(true)
    setFail('')
    try {
      await new Promise((r) => setTimeout(r))
      const { PDFDocument, degrees } = await import('pdf-lib')
      const doc = await PDFDocument.load(file.bytes)
      doc.getPages().forEach((p, i) => { if (rot[i]) p.setRotation(degrees(norm(p.getRotation().angle + rot[i]))) })
      const bytes = await doc.save()
      setResult({ bytes, changed, sig })
      analytics.buttonClick('pdf-tools', 'rotate')
      onOutput({ mode: 'rotate', scope }, { pages: count, rotated: changed, size: bytes.byteLength })
    } catch {
      setFail('Could not rotate this PDF. The file may be damaged or protected. Try another PDF.')
    } finally {
      setBusy(false)
    }
  }

  const off = !file || busy
  const none = scope === 'selected' && sel.selected.size === 0

  return (
    <div className="flex flex-col gap-4">
      {file
        ? <FileBar name={file.name} size={file.size} pages={file.pageCount} onChange={clear} />
        : <FilePicker accept="application/pdf" label={loading ? 'Reading PDF…' : 'Choose a PDF to rotate'} disabled={loading} onFiles={(f) => void load(f[0])} />}
      <Intro purpose="Turn pages the right way up, one by one or all at once." not="Text and images are not changed, only the page direction." />
      <Problem>{error}</Problem>

      <Card title="Rotate">
        <div className="flex flex-wrap items-center gap-3">
          <Seg<Scope> label="Apply to" value={scope} onChange={setScope} options={[{ value: 'all', label: 'All pages' }, { value: 'selected', label: 'Selected pages' }]} />
          <Btn size="lg" disabled={off || none} onClick={() => turn(targets(), -90)}><RotateCcw className="h-4 w-4" aria-hidden />Left</Btn>
          <Btn size="lg" disabled={off || none} onClick={() => turn(targets(), 90)}><RotateCw className="h-4 w-4" aria-hidden />Right</Btn>
          <Btn variant="quiet" size="lg" disabled={off || changed === 0} onClick={() => setRot({})}>Reset</Btn>
        </div>
        <PageSelector id="rotate-range" pageCount={count} selected={sel.selected} onSelect={sel.setSelected} shortcut={sel.shortcut} disabled={off} />
        <p className="text-xs text-d-muted">Each thumbnail also has its own left and right buttons. Thumbnails show the result.</p>
      </Card>

      {file ? (
        <PageGrid
          doc={file.doc}
          selected={sel.selected}
          onClick={sel.click}
          rotations={rot}
          disabled={busy}
          footer={(i) => (
            <div className="flex gap-1.5">
              <IconBtn label={`Rotate page ${i + 1} left`} className="h-11 flex-1 border border-d-border bg-d-raised" onClick={() => turn([i], -90)}><RotateCcw className="h-4 w-4" aria-hidden /></IconBtn>
              <IconBtn label={`Rotate page ${i + 1} right`} className="h-11 flex-1 border border-d-border bg-d-raised" onClick={() => turn([i], 90)}><RotateCw className="h-4 w-4" aria-hidden /></IconBtn>
            </div>
          )}
        />
      ) : (
        <p className="rounded-d border border-dashed border-d-border p-6 text-center text-sm text-d-muted">Page thumbnails appear here after you choose a file.</p>
      )}

      {fail && <Notice tone="error">{fail}</Notice>}
      {fresh && file && <Notice tone="ok">Done: {fresh.changed} page{fresh.changed === 1 ? '' : 's'} rotated. {sizeLine(file.pageCount, fresh.bytes.byteLength, file.size)}</Notice>}

      <ActionBar status={file ? (changed === 0 ? 'Rotate a page to enable saving.' : `${changed} page${changed === 1 ? '' : 's'} turned`) : undefined}>
        {fresh && file
          ? <DownloadBtn onClick={() => downloadBytes(fresh.bytes, withSuffix(file.name, '-rotated'))} />
          : (
            <Btn variant="primary" size="lg" disabled={off || changed === 0} onClick={() => void apply()}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {busy ? 'Working…' : 'Apply rotation'}
            </Btn>
          )}
      </ActionBar>
    </div>
  )
}
