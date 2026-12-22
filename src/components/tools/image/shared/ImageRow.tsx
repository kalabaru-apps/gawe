'use client'

import { Download, X, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { Btn, IconBtn } from '@/components/domain'
import { formatBytes } from '@/lib/image/util'
import type { ImageItem } from './useImageItems'

export type RowStatus = { kind: 'idle' | 'busy' | 'done' | 'error'; text?: string }

/** One loaded image: 48px thumbnail, name, dimensions, size, status, Download and Remove. `children` render below the row. */
export function ImageRow({ item, status, onDownload, onRemove, children }: {
  item: ImageItem
  status?: RowStatus
  onDownload?: () => void
  onRemove: () => void
  children?: React.ReactNode
}) {
  const s = status ?? { kind: 'idle' }
  return (
    <li className="rounded-d border border-d-border bg-d-raised p-2.5">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-d-border bg-white">
          {item.ok
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={item.url} alt="" className="h-full w-full object-cover" />
            : <span className="text-[10px] text-d-muted">no preview</span>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={item.file.name}>{item.file.name}</p>
          <p className="text-xs text-d-muted">
            {item.ok ? `${item.w}×${item.h} · ` : ''}{formatBytes(item.file.size)}
          </p>
          {s.text && (
            <p role={s.kind === 'error' ? 'alert' : undefined} className={`mt-0.5 flex items-start gap-1 break-words text-xs ${s.kind === 'error' ? 'text-red-700 dark:text-red-300' : s.kind === 'done' ? 'text-emerald-800 dark:text-emerald-300' : 'text-d-muted'}`}>
              {s.kind === 'error' && <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />}
              {s.kind === 'done' && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />}
              {s.kind === 'busy' && <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />}
              <span>{s.text}</span>
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onDownload && (
            <Btn size="sm" className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-0" onClick={onDownload} aria-label={`Download ${item.file.name}`}>
              <Download className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">Download</span>
            </Btn>
          )}
          <IconBtn label={`Remove ${item.file.name}`} className="h-11 w-11 sm:h-8 sm:w-8" onClick={onRemove}><X className="h-4 w-4" aria-hidden /></IconBtn>
        </div>
      </div>
      {children}
    </li>
  )
}
