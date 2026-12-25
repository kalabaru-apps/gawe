'use client'

import { useEffect } from 'react'

/**
 * Registers the offline service worker (public/gawe-sw.js).
 * Offline use depends on it.
 * Production only: development has no worker (next.config.ts disables PWA in dev).
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/gawe-sw.js', { scope: '/' }).catch(() => {
      // Offline support is a bonus: the app works online without it.
    })
  }, [])
  return null
}
