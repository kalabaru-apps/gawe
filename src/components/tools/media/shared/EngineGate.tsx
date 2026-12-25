'use client'

import { useState, type ReactNode } from 'react'
import { Btn, Notice } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { ENGINE_MB, engineLoaded, loadEngine } from '@/lib/media/ffmpeg'

/**
 * Consent step before the first video engine download. Shows children once the engine is running.
 * The download happens once; after that the tool works offline.
 */
export function EngineGate({ children }: { children: ReactNode }) {
  const tx = useInlineText()
  const [ready, setReady] = useState(() => engineLoaded())
  const [ratio, setRatio] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)

  const start = async () => {
    setFailed(false)
    setRatio(0)
    try {
      await loadEngine((r) => setRatio(r))
      setReady(true)
    } catch {
      setFailed(true)
      setRatio(null)
    }
  }

  if (ready) return <>{children}</>

  const busy = ratio !== null
  return (
    <div className="space-y-3 rounded-lg border border-border p-4">
      <p className="text-sm">
        {tx(
          `This tool uses a video engine (about ${ENGINE_MB} MB). It downloads once from this site, then works offline. Your files are never uploaded.`,
          `Alat ini memakai mesin video (sekitar ${ENGINE_MB} MB). Diunduh sekali dari situs ini, lalu bisa dipakai offline. File Anda tidak pernah diunggah.`,
        )}
      </p>
      {failed && (
        <Notice tone="error">
          {tx('The engine could not be downloaded. Check your connection and try again.', 'Mesin tidak bisa diunduh. Periksa koneksi Anda lalu coba lagi.')}
        </Notice>
      )}
      <Btn variant="primary" onClick={start} disabled={busy}>
        {busy
          ? tx(`Downloading… ${Math.round((ratio ?? 0) * 100)}%`, `Mengunduh… ${Math.round((ratio ?? 0) * 100)}%`)
          : tx('Download video engine', 'Unduh mesin video')}
      </Btn>
      {busy && (
        <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((ratio ?? 0) * 100)} className="h-2 w-full overflow-hidden rounded bg-muted">
          <div className="h-full bg-foreground transition-all" style={{ width: `${Math.round((ratio ?? 0) * 100)}%` }} />
        </div>
      )}
    </div>
  )
}
