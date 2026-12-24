'use client'

import { useEffect, useState } from 'react'
import { filesFor, sharedDepth } from '@/lib/paste-files'

/**
 * Global Ctrl/Cmd+V for files: routes pasted files into the file input on the page that accepts them,
 * preferring the one nearest to where the user last clicked or focused. Tools that already handle paste
 * themselves call preventDefault, and are left alone.
 */
export function PasteFiles() {
  const [msg, setMsg] = useState('')

  useEffect(() => {
    let last: Node | null = null
    const mark = (e: Event) => { last = e.target as Node }
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable)) return
      const files = Array.from(e.clipboardData?.files ?? [])
      if (!files.length) return
      // clipboard data is cleared after dispatch, so files are read first; wait for tool-level handlers to claim the event
      setTimeout(() => {
        if (e.defaultPrevented) return
        const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input[type=file]:not([disabled])'))
          .filter((i) => i.parentElement?.checkVisibility?.() !== false)
        const ref = last && document.contains(last) ? last : null
        const ranked = inputs
          .map((input, idx) => ({ input, idx, files: filesFor(files, input.accept, input.multiple) }))
          .filter((c) => c.files.length)
          .sort((a, b) => (ref ? sharedDepth(b.input, ref) - sharedDepth(a.input, ref) : 0) || a.idx - b.idx)
        const hit = ranked[0]
        if (!hit) { setMsg('Nothing on this page accepts that kind of file.'); return }
        const dt = new DataTransfer()
        hit.files.forEach((f) => dt.items.add(f))
        hit.input.files = dt.files
        hit.input.dispatchEvent(new Event('change', { bubbles: true }))
        setMsg(`Pasted ${hit.files.length} file${hit.files.length > 1 ? 's' : ''}.`)
      }, 0)
    }
    document.addEventListener('pointerdown', mark, true)
    document.addEventListener('focusin', mark, true)
    document.addEventListener('paste', onPaste)
    return () => {
      document.removeEventListener('pointerdown', mark, true)
      document.removeEventListener('focusin', mark, true)
      document.removeEventListener('paste', onPaste)
    }
  }, [])

  useEffect(() => {
    if (!msg) return
    const id = setTimeout(() => setMsg(''), 2500)
    return () => clearTimeout(id)
  }, [msg])

  return (
    <div id="paste-toast" role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 print:hidden">
      {msg && <span className="rounded-lg border border-border bg-background px-3 py-2 text-sm shadow-lg">{msg}</span>}
    </div>
  )
}
