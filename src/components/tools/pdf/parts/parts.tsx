'use client'

/** Small pieces shared by the PDF tool tabs. */
import { Download, FileText } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Btn, Notice } from '@/components/domain'
import { formatBytes } from '@/lib/pdf/pdfjs'

export function Card({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('flex flex-col gap-3 rounded-d border border-d-border bg-d-raised p-4', className)}>
      {title && <h3 className="font-display text-sm font-semibold">{title}</h3>}
      {children}
    </section>
  )
}

/** One sentence of purpose plus what the tool does NOT do. */
export function Intro({ purpose, not }: { purpose: string; not: string }) {
  return (
    <p className="text-sm text-d-muted">
      {purpose} <span className="text-d-ink/70">{not}</span> Stays on your device.
    </p>
  )
}

export function FileBar({ name, size, pages, onChange }: { name: string; size: number; pages: number; onChange: () => void }) {
  return (
    <div className="flex min-h-14 items-center gap-3 rounded-d border border-d-border bg-d-raised px-4 py-2">
      <FileText className="h-5 w-5 shrink-0 text-d-muted" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold" title={name}>{name}</p>
        <p className="text-xs text-d-muted">{pages} page{pages === 1 ? '' : 's'} · {formatBytes(size)}</p>
      </div>
      <Btn size="md" onClick={onChange}>Change file</Btn>
    </div>
  )
}

/** Sticky bottom bar so the primary action stays reachable on phones. */
export function ActionBar({ children, status }: { children: React.ReactNode; status?: React.ReactNode }) {
  return (
    <div className="sticky bottom-2 z-10 flex flex-wrap items-center gap-3 rounded-d border border-d-border bg-d-raised/95 p-3 shadow-lg backdrop-blur">
      {status && <div className="min-w-0 flex-1 basis-40 text-sm text-d-muted" aria-live="polite">{status}</div>}
      <div className="flex w-full flex-1 gap-2 sm:w-auto sm:flex-none [&>*]:flex-1 sm:[&>*]:flex-none">{children}</div>
    </div>
  )
}

export function DownloadBtn({ onClick, label = 'Download' }: { onClick: () => void; label?: string }) {
  return (
    <Btn variant="primary" size="lg" onClick={onClick}>
      <Download className="h-4 w-4" aria-hidden />{label}
    </Btn>
  )
}

export function Problem({ children }: { children: React.ReactNode }) {
  return children ? <Notice tone="error">{children}</Notice> : null
}

/** Before/after line, e.g. "12 pages, 1.2 MB (was 3.4 MB)". */
export function sizeLine(pages: number, outSize: number, inSize?: number): string {
  return `${pages} page${pages === 1 ? '' : 's'}, ${formatBytes(outSize)}${inSize !== undefined ? ` (was ${formatBytes(inSize)})` : ''}`
}
