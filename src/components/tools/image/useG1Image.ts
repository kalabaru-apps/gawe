'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { loadImage } from '@/lib/image/util'
import { sampleFile } from '@/lib/image/sample-g1'

export interface LoadedImage { img: HTMLImageElement; url: string; name: string; w: number; h: number }
const MAX_PIXELS = 40e6

/** One decoded image (EXIF applied by the browser), with paste support, size guard and a sample generator. */
export function useG1Image() {
  const [image, setImage] = useState<LoadedImage | null>(null)
  const [error, setError] = useState('')
  const urlRef = useRef<string | null>(null)

  const load = useCallback(async (files: File[]) => {
    const f = files.find((x) => x.type.startsWith('image/'))
    if (!f) { setError('That file is not an image.'); return }
    const url = URL.createObjectURL(f)
    try {
      const img = await loadImage(url)
      if (img.naturalWidth * img.naturalHeight > MAX_PIXELS) {
        URL.revokeObjectURL(url)
        setError('This image is over 40 megapixels. Please use a smaller one.')
        return
      }
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      urlRef.current = url
      setError('')
      setImage({ img, url, name: f.name, w: img.naturalWidth, h: img.naturalHeight })
    } catch {
      URL.revokeObjectURL(url)
      setError('This browser cannot open that image.')
    }
  }, [])

  const clear = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = null
    setImage(null); setError('')
  }, [])

  const sample = useCallback(async (kind: 'scene' | 'subject') => { await load([await sampleFile(kind)]) }, [load])

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable)) return
      const files = Array.from(e.clipboardData?.files ?? [])
      if (!files.length) return
      e.preventDefault()
      void load(files)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [load])

  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current) }, [])

  return { image, error, load, clear, sample }
}
