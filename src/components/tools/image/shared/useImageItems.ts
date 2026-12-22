'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { loadImage } from '@/lib/image/util'

export interface ImageItem {
  id: number
  file: File
  url: string
  w: number
  h: number
  /** false when the browser could not decode it (e.g. HEIC outside Safari) */
  ok: boolean
}

let nextId = 1

/** Holds loaded image files with object URLs, revokes them on remove/unmount, and accepts pasted images. */
export function useImageItems(opts?: { accept?: (f: File) => boolean; max?: number; paste?: boolean }) {
  const [items, setItems] = useState<ImageItem[]>([])
  const urls = useRef<string[]>([])
  const accept = opts?.accept
  const max = opts?.max ?? 100

  const add = useCallback(async (files: File[]) => {
    const good = files.filter((f) => (accept ? accept(f) : f.type.startsWith('image/')))
    const out: ImageItem[] = []
    for (const file of good) {
      const url = URL.createObjectURL(file)
      urls.current.push(url)
      let w = 0, h = 0, ok = false
      try { const img = await loadImage(url); w = img.naturalWidth; h = img.naturalHeight; ok = true } catch { /* undecodable */ }
      out.push({ id: nextId++, file, url, w, h, ok })
    }
    if (out.length) setItems((prev) => [...prev, ...out].slice(0, max))
    return { added: out.length, skipped: files.length - good.length }
  }, [accept, max])

  const remove = useCallback((id: number) => {
    setItems((prev) => {
      const gone = prev.find((i) => i.id === id)
      if (gone) { URL.revokeObjectURL(gone.url); urls.current = urls.current.filter((u) => u !== gone.url) }
      return prev.filter((i) => i.id !== id)
    })
  }, [])

  const clear = useCallback(() => {
    urls.current.forEach((u) => URL.revokeObjectURL(u))
    urls.current = []
    setItems([])
  }, [])

  useEffect(() => () => { urls.current.forEach((u) => URL.revokeObjectURL(u)) }, [])

  const paste = opts?.paste !== false
  useEffect(() => {
    if (!paste) return
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable)) return
      const files = Array.from(e.clipboardData?.files ?? [])
      if (!files.length) return
      e.preventDefault()
      void add(files)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [paste, add])

  return { items, add, remove, clear }
}
