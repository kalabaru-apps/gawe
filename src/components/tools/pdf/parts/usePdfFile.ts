'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { openPdf } from '@/lib/pdf/pdfjs'

export interface PdfFile { name: string; size: number; bytes: Uint8Array; doc: PDFDocumentProxy; pageCount: number }

export function friendlyPdfError(e: unknown): string {
  const name = (e as { name?: string })?.name
  const msg = e instanceof Error ? e.message : ''
  if (name === 'PasswordException' || /encrypt|password/i.test(msg)) return 'This PDF is password-protected. Remove the password in your PDF reader, then try again.'
  return 'This file could not be read as a PDF. It may be damaged. Try opening it in a PDF reader first.'
}

/** Reads one PDF into memory and opens it with pdfjs. Errors come back as plain-words strings. */
export function usePdfFile() {
  const [file, setFile] = useState<PdfFile | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const token = useRef(0)
  const current = useRef<PdfFile | null>(null)

  const drop = () => { void current.current?.doc.loadingTask.destroy().catch(() => {}); current.current = null }

  const clear = useCallback(() => { token.current++; drop(); setFile(null); setError(''); setLoading(false) }, [])

  const load = useCallback(async (f: File) => {
    const mine = ++token.current
    setError('')
    if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) { setError('That is not a PDF file. Choose a file ending in .pdf.'); return }
    setLoading(true)
    try {
      const bytes = new Uint8Array(await f.arrayBuffer())
      const doc = await openPdf(bytes)
      if (mine !== token.current) { void doc.loadingTask.destroy(); return }
      drop()
      const next = { name: f.name, size: f.size, bytes, doc, pageCount: doc.numPages }
      current.current = next
      setFile(next)
    } catch (e) {
      if (mine === token.current) setError(friendlyPdfError(e))
    } finally {
      if (mine === token.current) setLoading(false)
    }
  }, [])

  useEffect(() => () => { token.current++; drop() }, [])

  return { file, loading, error, load, clear }
}

/** Run fn once each time dep changes. Done during render (not in an effect) so state resets without an extra paint. */
export function useReset(dep: unknown, fn: () => void) {
  const [prev, setPrev] = useState(dep)
  if (prev !== dep) { setPrev(dep); fn() }
}
