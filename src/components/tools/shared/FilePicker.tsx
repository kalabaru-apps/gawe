'use client'

/** Compact drop target + button. Replaces the full-screen empty drop zone so options stay visible before a file is chosen. */
import { useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import { cn } from '@/lib/utils'

export function FilePicker({ accept, multiple, onFiles, label, hint, className, disabled }: {
  accept: string
  multiple?: boolean
  onFiles: (files: File[]) => void
  label: string
  hint?: string
  className?: string
  disabled?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const pick = (list: FileList | null) => {
    if (!list || list.length === 0) return
    onFiles(multiple ? Array.from(list) : [list[0]])
  }
  return (
    <>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-disabled={disabled}
        onClick={() => !disabled && input.current?.click()}
        onKeyDown={(e) => {
          if (disabled) return
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click() }
        }}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) pick(e.dataTransfer.files) }}
        className={cn(
          'flex min-h-20 cursor-pointer items-center gap-3 rounded-d border-2 border-dashed border-d-border bg-d-raised px-4 py-3 text-left transition-colors',
          'hover:border-d-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent',
          over && 'border-d-accent bg-d-accent/10',
          disabled && 'cursor-not-allowed opacity-50',
          className,
        )}
      >
        <Upload className="h-5 w-5 shrink-0 text-d-muted" aria-hidden />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{label}</span>
          <span className="block text-xs text-d-muted">{hint ?? 'Drop, click, or paste (Ctrl+V). Stays on your device.'}</span>
        </span>
      </div>
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => { pick(e.target.files); e.target.value = '' }}
      />
    </>
  )
}
