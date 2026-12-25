'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { getToolState, setToolState } from '@/lib/preferences'
import { decodeState } from '@/lib/share/state'

/** Reads a #s=<value> share link once, removes it from the address bar, returns the decoded state. */
function takeSharedState(): Record<string, unknown> | null {
  if (typeof window === 'undefined' || !window.location.hash.startsWith('#s=')) return null
  const shared = decodeState(window.location.hash.slice(3))
  history.replaceState(null, '', window.location.pathname + window.location.search)
  return shared
}

export function useToolState(toolId: string) {
  const [state, setState] = useState<Record<string, unknown>>({})
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const shared = takeSharedState()
    if (shared) {
      // Saved first so a second mount (StrictMode) reads the same settings back.
      try { setToolState(toolId, shared) } catch { /* storage blocked: still show the shared settings */ }
      setState(shared)
      return
    }
    setState(getToolState(toolId))
  }, [toolId])

  const update = useCallback((patch: Record<string, unknown>) => {
    setState((prev) => {
      const next = { ...prev, ...patch }
      if (debounceRef.current) clearTimeout(debounceRef.current)
      debounceRef.current = setTimeout(() => setToolState(toolId, next), 500)
      return next
    })
  }, [toolId])

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current)
      }
    }
  }, [toolId])

  return { state, update }
}
