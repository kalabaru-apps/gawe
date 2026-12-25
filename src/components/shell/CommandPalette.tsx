'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { useAppStore } from '@/store'
import { CATEGORIES, TOOLS, localizedCategory, localizedTool } from '@/config/tools'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { analytics } from '@/lib/analytics'
import { usePreferences } from '@/hooks/usePreferences'
import { countByCategory, search } from '@/lib/search'
import { buildSearchDocs } from '@/lib/search-index'
import { detect } from '@/lib/detect'
import type { ToolDefinition } from '@/types'

const byId = new Map(TOOLS.map((t) => [t.id, t]))

/** Shown when the user has no history yet. */
const STARTERS = ['json-formatter', 'pdf-compress', 'image-resize', 'letter-builder', 'income-tax-calculator', 'qr-code', 'password-generator', 'word-counter']

/** Example requests, one click to try. */
const EXAMPLES = {
  en: ['compress pdf', 'heic to jpg', 'format json', 'qr code', 'tax calculator'],
  id: ['kompres pdf', 'surat kuasa', 'pajak gaji', 'hitung cicilan', 'ubah heic'],
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Underline the parts of `text` that the query typed. */
function Mark({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>
  const parts = text.split(new RegExp(`(${terms.map(esc).join('|')})`, 'gi'))
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? <mark key={i} className="bg-transparent font-semibold text-inherit underline decoration-current/50 underline-offset-2">{p}</mark> : <Fragment key={i}>{p}</Fragment>,
      )}
    </>
  )
}

export function CommandPalette() {
  const { commandPaletteOpen, setCommandPaletteOpen } = useAppStore()
  const router = useRouter()
  const pathname = usePathname()
  const { t, locale } = useTranslation()
  const { prefs } = usePreferences()
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState('')
  const L = (en: string, id: string) => (locale === 'id' ? id : en)
  const categories = useMemo(() => CATEGORIES.map((c) => localizedCategory(c, locale)), [locale])
  const catById = useMemo(() => new Map(categories.map((c) => [c.id as string, c])), [categories])

  // The tool the user is on, so results and suggestions can lean toward what they are doing.
  const here = useMemo(() => {
    const m = /^\/tools\/([^/]+)\/([^/?#]+)/.exec(pathname ?? '')
    return m ? { category: m[1], tool: byId.get(m[2]) } : null
  }, [pathname])

  const docs = useMemo(
    () => buildSearchDocs(locale, prefs.favorites, prefs.recentTools),
    [locale, prefs.favorites, prefs.recentTools],
  )

  const typing = query.trim().length > 0
  const detections = useMemo(() => (typing ? detect(query) : []), [typing, query])
  const allHits = useMemo(() => (typing ? search(query, docs, 80, { category: here?.category }) : []), [typing, query, docs, here])
  const counts = useMemo(() => countByCategory(allHits, docs), [allHits, docs])
  const activeCat = cat && counts.has(cat) ? cat : ''
  const hits = useMemo(
    () => (activeCat ? allHits.filter((h) => byId.get(h.id)?.category === activeCat) : allHits).slice(0, 40),
    [allHits, activeCat],
  )
  const terms = useMemo(() => query.toLowerCase().split(/\s+/).filter((w) => w.length >= 2), [query])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setCommandPaletteOpen(true)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [setCommandPaletteOpen])

  const onOpenChange = (open: boolean) => {
    setCommandPaletteOpen(open)
    if (!open) { setQuery(''); setCat('') }
  }

  const go = (href: string, tool?: ToolDefinition, withQuery = false) => {
    if (withQuery && typing) analytics.search(query, allHits.length)
    onOpenChange(false)
    if (tool) analytics.toolSidebarClick(tool.category, tool.slug)
    router.push(href)
  }
  const openTool = (tool: ToolDefinition) => go(`/tools/${tool.category}/${tool.slug}`, tool, true)

  const openDetected = async (toolId: string) => {
    const tool = byId.get(toolId)
    if (!tool) return
    try { await navigator.clipboard.writeText(query.trim()) } catch { /* clipboard blocked: user can paste manually */ }
    openTool(tool)
  }

  const row = (tool: ToolDefinition, group: string, why?: string) => {
    const lt = localizedTool(tool, locale)
    const c = catById.get(tool.category)
    return (
      <CommandItem key={`${group}:${tool.id}`} value={`${group}:${tool.id}`} onSelect={() => openTool(tool)} className="items-start gap-3">
        <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', c?.accentBg)} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate font-medium"><Mark text={lt.name} terms={terms} /></span>
            <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{c?.label}</span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {why ? <><span className="opacity-70">{L('Matched', 'Cocok')}: </span><Mark text={why} terms={terms} /></> : lt.description}
          </span>
        </span>
      </CommandItem>
    )
  }

  const list = (ids: string[], max: number) => ids.map((id) => byId.get(id)).filter((x): x is ToolDefinition => !!x).slice(0, max)
  const hereId = here?.tool?.id
  const recents = list(prefs.recentTools.filter((id) => id !== hereId), 5)
  const favourites = list(prefs.favorites.filter((id) => id !== hereId && !recents.some((r) => r.id === id)), 5)
  const nearby = here?.tool
    ? TOOLS.filter((x) => x.id !== hereId && x.category === here.tool!.category && x.shelf === here.tool!.shelf).slice(0, 5)
    : []
  const starters = recents.length || favourites.length ? [] : list(STARTERS, 8)

  return (
    <CommandDialog open={commandPaletteOpen} onOpenChange={onOpenChange} shouldFilter={false}>
      <CommandInput placeholder={t('nav.search')} value={query} onValueChange={setQuery} />

      {typing && counts.size > 0 ? (
        <div role="radiogroup" aria-label={L('Filter by category', 'Saring menurut kategori')} className="flex gap-1.5 overflow-x-auto border-b px-3 py-2">
          {[['', allHits.length] as [string, number], ...[...counts.entries()].sort((a, b) => b[1] - a[1])].map(([id, n]) => (
            <button
              key={id || 'all'}
              role="radio"
              aria-checked={activeCat === id}
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setCat(id)}
              className={cn(
                'shrink-0 rounded-full border px-2.5 py-1 text-xs transition-colors',
                activeCat === id ? 'border-foreground bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {id ? catById.get(id)?.label : L('All', 'Semua')} <span className="opacity-70">{n}</span>
            </button>
          ))}
        </div>
      ) : null}

      {!typing && (
        <div className="flex flex-wrap items-center gap-1.5 border-b px-3 py-2 text-xs text-muted-foreground">
          <span>{L('Try', 'Coba')}:</span>
          {EXAMPLES[locale === 'id' ? 'id' : 'en'].map((ex) => (
            <button key={ex} tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => setQuery(ex)} className="rounded-full border px-2.5 py-1 hover:bg-muted hover:text-foreground">
              {ex}
            </button>
          ))}
        </div>
      )}

      <CommandList className="max-h-[min(60vh,28rem)]">
        <CommandEmpty>
          <div className="px-4 py-6 text-center text-sm">
            <p>{L('No tool matches', 'Tidak ada alat untuk')} “{query.trim()}”.</p>
            <p className="mt-1 text-xs text-muted-foreground">{L('Try fewer words, or what you want to do ("merge pdf"). Browse a category:', 'Coba kata lebih sedikit, atau tugasnya ("gabung pdf"). Jelajahi kategori:')}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {categories.slice(0, 8).map((c) => (
                <button key={c.id} onClick={() => go(`/tools/${c.id}`)} className="rounded-full border px-2.5 py-1 text-xs hover:bg-muted">{c.label}</button>
              ))}
            </div>
          </div>
        </CommandEmpty>

        {typing && detections.length > 0 && (
          <CommandGroup heading={L('Looks like', 'Sepertinya')}>
            {detections.map((d) => {
              const tool = byId.get(d.toolId)
              if (!tool) return null
              const lt = localizedTool(tool, locale)
              return (
                <CommandItem key={`detect-${d.toolId}`} value={`detect:${d.toolId}`} onSelect={() => openDetected(d.toolId)}>
                  <span className="font-medium">{lt.name}</span>
                  <span className="ml-2 truncate text-xs text-muted-foreground">{d.reason}. {L('Copies your text and opens it.', 'Salin dan buka.')}</span>
                </CommandItem>
              )
            })}
          </CommandGroup>
        )}

        {typing ? (
          hits.length > 0 && (
            <CommandGroup heading={activeCat ? catById.get(activeCat)?.label : L('Results', 'Hasil')}>
              {hits.map((h) => { const tool = byId.get(h.id); return tool ? row(tool, 'r', h.why) : null })}
            </CommandGroup>
          )
        ) : (
          <>
            {nearby.length > 0 && (
              <CommandGroup heading={`${L('Also in', 'Juga di')} ${here!.tool!.shelf}`}>{nearby.map((x) => row(x, 'n'))}</CommandGroup>
            )}
            {recents.length > 0 && <CommandGroup heading={L('Recent', 'Terakhir dipakai')}>{recents.map((x) => row(x, 'rc'))}</CommandGroup>}
            {favourites.length > 0 && <CommandGroup heading={L('Favourites', 'Favorit')}>{favourites.map((x) => row(x, 'f'))}</CommandGroup>}
            {starters.length > 0 && <CommandGroup heading={L('Popular starting points', 'Titik mulai populer')}>{starters.map((x) => row(x, 's'))}</CommandGroup>}
            <CommandGroup heading={L('Browse by category', 'Jelajahi menurut kategori')}>
              {categories.map((c) => (
                <CommandItem key={c.id} value={`cat:${c.id}`} onSelect={() => go(`/tools/${c.id}`)} className="items-start gap-3">
                  <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', c.accentBg)} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="font-medium">{c.label}</span>
                      <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{TOOLS.filter((x) => x.category === c.id).length}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">{c.description}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>

      <div className="hidden items-center gap-4 border-t px-3 py-2 text-[11px] text-muted-foreground sm:flex" aria-hidden>
        <span><kbd className="rounded border px-1">↑↓</kbd> {L('move', 'pilih')}</span>
        <span><kbd className="rounded border px-1">↵</kbd> {L('open', 'buka')}</span>
        <span><kbd className="rounded border px-1">Esc</kbd> {L('close', 'tutup')}</span>
        <span className="ml-auto">{L('Paste a JWT, URL, cron or number to get matching tools', 'Tempel JWT, URL, cron, atau angka untuk alat yang cocok')}</span>
      </div>
    </CommandDialog>
  )
}
