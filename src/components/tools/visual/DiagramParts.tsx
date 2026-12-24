'use client'

/** Small UI pieces shared by the three diagram editors. */
import { useRef, useState } from 'react'
import { Download, FileJson, FileUp, Maximize, Redo2, Undo2, ZoomIn, ZoomOut } from 'lucide-react'
import { Btn, IconBtn, Notice, Seg } from '@/components/domain'
import { downloadBlob, formatBytes } from '@/lib/image/util'
import { cn } from '@/lib/utils'
import type { View } from '@/lib/visual/viewport'
import { svgToPngBlob } from './useDiagramView'

/** Square toggle button for a toolbar. */
export function ToolBtn({ active, label, onClick, children, disabled, className }: { active?: boolean; label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-10 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-d border px-2 text-xs font-medium transition-colors sm:h-9 sm:min-w-9',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent disabled:cursor-not-allowed disabled:opacity-40',
        active ? 'border-d-accent bg-d-accent text-d-accent-ink' : 'border-d-border bg-d-raised text-d-ink hover:bg-d-border/40',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function HistoryBar({ undo, redo, canUndo, canRedo }: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean }) {
  return (
    <div className="flex items-center">
      <IconBtn label="Undo (Ctrl+Z)" onClick={undo} disabled={!canUndo}><Undo2 className="h-4 w-4" aria-hidden /></IconBtn>
      <IconBtn label="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={!canRedo}><Redo2 className="h-4 w-4" aria-hidden /></IconBtn>
    </div>
  )
}

export function ZoomBar({ view, zoomBy, fit }: { view: View; zoomBy: (f: number) => void; fit: () => void }) {
  return (
    <div className="flex items-center">
      <IconBtn label="Zoom out" onClick={() => zoomBy(1 / 1.25)}><ZoomOut className="h-4 w-4" aria-hidden /></IconBtn>
      <span className="w-11 text-center font-mono text-xs tabular-nums text-d-muted" aria-live="off">{Math.round(view.k * 100)}%</span>
      <IconBtn label="Zoom in" onClick={() => zoomBy(1.25)}><ZoomIn className="h-4 w-4" aria-hidden /></IconBtn>
      <IconBtn label="Fit to view" onClick={fit}><Maximize className="h-4 w-4" aria-hidden /></IconBtn>
    </div>
  )
}

/** SVG / PNG export (1x, 2x, 4x) and optional JSON save/load. Preview and export share one SVG string. */
export function ExportBar({ name, build, json }: {
  name: string
  build: () => { svg: string; w: number; h: number }
  json?: { save: () => string; load: (text: string) => boolean }
}) {
  const [scale, setScale] = useState<'1' | '2' | '4'>('2')
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  const saveSvg = () => {
    const { svg } = build()
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${name}.svg`)
    setMsg({ tone: 'ok', text: `SVG saved (${formatBytes(svg.length)}).` })
  }
  const savePng = async () => {
    setBusy(true)
    try {
      const { svg, w, h } = build()
      const r = await svgToPngBlob(svg, w, h, Number(scale))
      downloadBlob(r.blob, `${name}@${scale}x.png`)
      setMsg({ tone: 'ok', text: `PNG ${r.w} x ${r.h} px, ${formatBytes(r.blob.size)}${r.capped ? ' (scale lowered to fit the browser limit)' : ''}.` })
    } catch {
      setMsg({ tone: 'error', text: 'Could not make the PNG. Try a smaller scale, or export SVG instead.' })
    } finally {
      setBusy(false)
    }
  }
  const onFile = async (f: File | undefined) => {
    if (!f || !json) return
    if (f.size > 20 * 1024 * 1024) { setMsg({ tone: 'error', text: 'That file is too big to be a saved drawing.' }); return }
    const ok = json.load(await f.text())
    setMsg(ok ? { tone: 'ok', text: 'Drawing loaded. Undo brings the previous one back.' } : { tone: 'error', text: 'That file is not a saved drawing from this tool.' })
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Seg label="PNG scale" value={scale} onChange={setScale} options={[{ value: '1', label: '1x' }, { value: '2', label: '2x' }, { value: '4', label: '4x' }]} />
        <Btn variant="primary" size="sm" onClick={savePng} disabled={busy}><Download className="h-3.5 w-3.5" aria-hidden /> {busy ? 'Working' : 'PNG'}</Btn>
        <Btn size="sm" onClick={saveSvg}><Download className="h-3.5 w-3.5" aria-hidden /> SVG</Btn>
        {json && (
          <>
            <Btn size="sm" onClick={() => downloadBlob(new Blob([json.save()], { type: 'application/json' }), `${name}.json`)}><FileJson className="h-3.5 w-3.5" aria-hidden /> Save JSON</Btn>
            <Btn size="sm" onClick={() => file.current?.click()}><FileUp className="h-3.5 w-3.5" aria-hidden /> Load JSON</Btn>
            <input ref={file} type="file" accept="application/json,.json" className="sr-only" aria-label="Load saved drawing" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
          </>
        )}
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </div>
  )
}
