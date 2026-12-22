'use client'

import { useState } from 'react'
import { Archive, Loader2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { analytics } from '@/lib/analytics'
import { Btn, Notice } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBytes, formatBytes, withSuffix } from '@/lib/pdf/pdfjs'
import { compressPdf, type CompressLevel } from './compress'
import { usePdfFile, useReset } from './usePdfFile'
import { ActionBar, Card, DownloadBtn, FileBar, Intro, Problem } from './parts'

const PRESETS: { value: CompressLevel; label: string; desc: string }[] = [
  { value: 'extreme', label: 'Small', desc: 'Smallest file. Pictures get softer, fine for screens and email.' },
  { value: 'recommended', label: 'Balanced', desc: 'Good size savings and pictures still look sharp.' },
  { value: 'low', label: 'High quality', desc: 'Keeps pictures crisp. Saves less space.' },
]

interface Result { bytes: Uint8Array; before: number; after: number; images: number; kept: boolean; sig: string }

export default function CompressTab({ onOutput, initialState }: ToolProps) {
  const { file, loading, error, load, clear } = usePdfFile()
  const saved = initialState?.level
  const [level, setLevel] = useState<CompressLevel>(PRESETS.some((p) => p.value === saved) ? (saved as CompressLevel) : 'recommended')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [fail, setFail] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [abort, setAbort] = useState<AbortController | null>(null)

  useReset(file, () => { setResult(null); setFail('') })

  const sig = `${level}`
  const fresh = result && result.sig === sig ? result : null

  async function run() {
    if (!file) return
    const ac = new AbortController()
    setAbort(ac)
    setBusy(true)
    setFail('')
    setProgress('Reading images…')
    try {
      const r = await compressPdf(file.bytes.slice().buffer, level, {
        signal: ac.signal,
        onProgress: (d, n) => setProgress(`Image ${Math.min(d + 1, n)} of ${n}`),
      })
      const kept = r.outputSize >= r.originalSize
      setResult({ bytes: kept ? file.bytes : r.bytes, before: r.originalSize, after: kept ? r.originalSize : r.outputSize, images: r.imagesProcessed, kept, sig })
      analytics.buttonClick('pdf-tools', 'compress')
      onOutput({ level }, { before: r.originalSize, after: kept ? r.originalSize : r.outputSize, images: r.imagesProcessed })
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setFail('Could not compress this PDF. It may be damaged or protected. Try another file.')
    } finally {
      setBusy(false)
      setProgress('')
      setAbort(null)
    }
  }

  const pct = fresh && !fresh.kept ? Math.round((1 - fresh.after / fresh.before) * 100) : 0

  return (
    <div className="flex flex-col gap-4">
      {file
        ? <FileBar name={file.name} size={file.size} pages={file.pageCount} onChange={clear} />
        : <FilePicker accept="application/pdf" label={loading ? 'Reading PDF…' : 'Choose a PDF to shrink'} disabled={loading} onFiles={(f) => void load(f[0])} />}
      <Intro purpose="Make a PDF smaller by shrinking the pictures inside it." not="Text and drawings are not touched. PDFs without pictures will not get smaller." />
      <Problem>{error}</Problem>

      <Card title="How small?">
        <div role="radiogroup" aria-label="Compression preset" className="grid gap-2 sm:grid-cols-3">
          {PRESETS.map((p) => {
            const on = level === p.value
            return (
              <button
                key={p.value}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!file || busy}
                onClick={() => setLevel(p.value)}
                className={cn(
                  'flex min-h-11 cursor-pointer flex-col gap-1 rounded-d border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent',
                  on ? 'border-d-accent bg-d-accent/10' : 'border-d-border bg-d-surface hover:border-d-muted',
                )}
              >
                <span className="text-sm font-semibold">{p.label}</span>
                <span className="text-xs text-d-muted">{p.desc}</span>
              </button>
            )
          })}
        </div>
      </Card>

      {fail && <Notice tone="error">{fail}</Notice>}
      {fresh && (
        fresh.kept
          ? <Notice tone="info">This PDF is already compact. The compressed copy would be larger, so we kept the original ({formatBytes(fresh.before)}).</Notice>
          : <Notice tone="ok">Done: {formatBytes(fresh.after)}, was {formatBytes(fresh.before)} ({pct}% smaller). {fresh.images} picture{fresh.images === 1 ? '' : 's'} shrunk.</Notice>
      )}
      {fresh && fresh.images === 0 && <Notice tone="info">No shrinkable pictures were found, so nothing changed.</Notice>}

      <ActionBar status={busy ? progress : file ? `Original ${formatBytes(file.size)}` : undefined}>
        {busy && <Btn size="lg" onClick={() => abort?.abort()}>Cancel</Btn>}
        {fresh && file
          ? <DownloadBtn label={fresh.kept ? 'Download original' : 'Download'} onClick={() => downloadBytes(fresh.bytes, fresh.kept ? file.name : withSuffix(file.name, '-compressed'))} />
          : (
            <Btn variant="primary" size="lg" disabled={!file || busy} onClick={() => void run()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Archive className="h-4 w-4" aria-hidden />}
              {busy ? 'Compressing…' : 'Compress'}
            </Btn>
          )}
      </ActionBar>
    </div>
  )
}
