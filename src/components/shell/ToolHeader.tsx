'use client'

import { useState } from 'react'
import { Star, History, Link } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store'
import { usePreferences } from '@/hooks/usePreferences'
import type { ToolDefinition, CategoryDefinition } from '@/types'
import { localizedCategory, localizedTool } from '@/config/tools'
import { useTranslation } from '@/lib/i18n'
import { getToolState } from '@/lib/preferences'
import { encodeState } from '@/lib/share/state'

interface ToolHeaderProps {
  tool: ToolDefinition
  category: CategoryDefinition
}

/** Sits inside the tool's data-domain region, so it takes the domain surface. */
export function ToolHeader({ tool, category }: ToolHeaderProps) {
  const { openHistoryDrawer } = useAppStore()
  const { prefs, toggleFavorite } = usePreferences()
  const { locale } = useTranslation()
  const localTool = localizedTool(tool, locale)
  const localCategory = localizedCategory(category, locale)
  const isFav = prefs.favorites.includes(tool.id)
  const [shareMsg, setShareMsg] = useState<{ ok: boolean; text: string } | null>(null)

  /** Shares only this tool's saved settings, as #s=<base64url> on the current page. */
  const copySetupLink = async () => {
    const id = locale === 'id'
    const share = encodeState(getToolState(tool.id))
    let msg: { ok: boolean; text: string }
    if (!share.ok) {
      msg = share.reason === 'too-large'
        ? { ok: false, text: id ? 'Pengaturan ini terlalu besar untuk dibagikan sebagai tautan.' : 'These settings are too big to share as a link.' }
        : { ok: false, text: id ? 'Pengaturan ini tidak bisa dibagikan.' : 'These settings cannot be shared.' }
    } else {
      const url = `${window.location.origin}${window.location.pathname}#s=${share.value}`
      try {
        await navigator.clipboard.writeText(url)
        msg = { ok: true, text: id ? 'Tautan pengaturan disalin.' : 'Setup link copied.' }
      } catch {
        msg = { ok: false, text: id ? 'Gagal menyalin. Browser memblokir papan klip.' : 'Copy failed. The browser blocked clipboard access.' }
      }
    }
    setShareMsg(msg)
    setTimeout(() => setShareMsg(null), 3000)
  }
  const btn = 'inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-d text-d-muted transition-colors hover:bg-d-border/50 hover:text-d-ink focus-visible:outline-2 focus-visible:outline-d-accent'

  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-d-border bg-d-raised px-4 py-2.5 sm:px-5">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-xs text-d-muted">
          <span className={cn('h-1.5 w-1.5 rounded-full', category.accentBg)} aria-hidden />
          {localCategory.label}
        </p>
        <h1 className="truncate font-display text-lg font-semibold leading-tight">{localTool.name}</h1>
        {shareMsg && (
          <p role="status" className={cn('mt-0.5 text-xs', shareMsg.ok ? 'text-d-muted' : 'text-red-600 dark:text-red-400')}>{shareMsg.text}</p>
        )}
      </div>
      <button
        className={btn}
        onClick={() => toggleFavorite(tool.id)}
        aria-pressed={isFav}
        aria-label={locale === 'id'
          ? (isFav ? `Hapus ${localTool.name} dari favorit` : `Tambahkan ${localTool.name} ke favorit`)
          : (isFav ? `Remove ${localTool.name} from favorites` : `Add ${localTool.name} to favorites`)}
        title={locale === 'id' ? (isFav ? 'Hapus dari favorit' : 'Tambahkan ke favorit') : (isFav ? 'Remove from favorites' : 'Add to favorites')}
      >
        <Star className={cn('h-4 w-4', isFav && 'fill-current text-d-accent')} aria-hidden />
      </button>
      <button className={btn} onClick={() => openHistoryDrawer(tool.id)} aria-label={locale === 'id' ? 'Buka riwayat' : 'Open history'} title={locale === 'id' ? 'Riwayat' : 'History'}>
        <History className="h-4 w-4" aria-hidden />
      </button>
      <button
        className={btn}
        onClick={copySetupLink}
        aria-label={locale === 'id' ? 'Salin tautan ke pengaturan ini' : 'Copy link to these settings'}
        title={locale === 'id' ? 'Salin tautan pengaturan' : 'Copy setup link'}
      >
        <Link className="h-4 w-4" aria-hidden />
      </button>
    </header>
  )
}
