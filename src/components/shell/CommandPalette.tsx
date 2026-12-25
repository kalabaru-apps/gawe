'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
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
import { search, type SearchHit } from '@/lib/search'
import { buildSearchDocs } from '@/lib/search-index'
import { detect } from '@/lib/detect'

const byId = new Map(TOOLS.map((t) => [t.id, t]))

export function CommandPalette() {
  const { commandPaletteOpen, setCommandPaletteOpen } = useAppStore()
  const router = useRouter()
  const { t, locale } = useTranslation()
  const { prefs } = usePreferences()
  const [query, setQuery] = useState('')
  const categories = CATEGORIES.map((category) => localizedCategory(category, locale))

  const docs = useMemo(
    () => buildSearchDocs(locale, prefs.favorites, prefs.recentTools),
    [locale, prefs.favorites, prefs.recentTools],
  )

  // cmdk calls the filter once per item; cache the ranking per query.
  const cache = useRef<{ q: string; hits: Map<string, number> }>({ q: '', hits: new Map() })
  const detections = useMemo(() => (query.trim() ? detect(query) : []), [query])
  const filter = (value: string, search_: string) => {
    if (value.startsWith('detect:')) return detections.some((d) => d.toolId === value.slice(7)) ? 1 : 0
    if (!search_.trim()) return 1
    if (cache.current.q !== search_) {
      const hits: SearchHit[] = search(search_, docs, 200)
      cache.current = { q: search_, hits: new Map(hits.map((h) => [h.id, h.score])) }
    }
    return cache.current.hits.get(value) ?? 0
  }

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

  const navigate = (href: string, tool?: { category: string; slug: string }) => {
    setCommandPaletteOpen(false)
    if (tool) analytics.toolSidebarClick(tool.category, tool.slug)
    router.push(href)
  }

  const openDetected = async (toolId: string) => {
    const tool = byId.get(toolId)
    if (!tool) return
    try { await navigator.clipboard.writeText(query.trim()) } catch { /* clipboard blocked: user can paste manually */ }
    navigate(`/tools/${tool.category}/${tool.slug}`, { category: tool.category, slug: tool.slug })
  }

  const typing = query.trim().length > 0

  return (
    <CommandDialog open={commandPaletteOpen} onOpenChange={setCommandPaletteOpen} filter={filter}>
      <CommandInput placeholder={t('nav.search')} value={query} onValueChange={setQuery} />
      <CommandList>
        <CommandEmpty>{locale === 'id' ? 'Alat tidak ditemukan.' : 'No tools found.'}</CommandEmpty>
        {typing && detections.length > 0 && (
          <CommandGroup heading={locale === 'id' ? 'Sepertinya' : 'Looks like'}>
            {detections.map((d) => {
              const tool = byId.get(d.toolId)
              if (!tool) return null
              const lt = localizedTool(tool, locale)
              return (
                <CommandItem key={`detect-${d.toolId}`} value={`detect:${d.toolId}`} onSelect={() => openDetected(d.toolId)}>
                  <span className="font-medium">{lt.name}</span>
                  <span className="ml-2 truncate text-xs text-muted-foreground">{d.reason}. {locale === 'id' ? 'Salin dan buka.' : 'Copies your text and opens it.'}</span>
                </CommandItem>
              )
            })}
          </CommandGroup>
        )}
        {typing ? (
          <CommandGroup heading={locale === 'id' ? 'Hasil' : 'Results'}>
            {TOOLS.map((tool) => {
              const cat = categories.find((c) => c.id === tool.category)!
              const localTool = localizedTool(tool, locale)
              return (
                <CommandItem
                  key={tool.id}
                  value={tool.id}
                  onSelect={() => navigate(`/tools/${tool.category}/${tool.slug}`, { category: tool.category, slug: tool.slug })}
                >
                  <span className={cn('mr-2 h-2 w-2 shrink-0 rounded-full', cat.accentBg)} aria-hidden />
                  <span className="font-medium">{localTool.name}</span>
                  <span className="ml-2 truncate text-xs text-muted-foreground">{cat.label}</span>
                </CommandItem>
              )
            })}
          </CommandGroup>
        ) : (
          categories.map((category) => {
            const tools = TOOLS.filter((t) => t.category === category.id)
            return (
              <CommandGroup key={category.id} heading={category.label}>
                {tools.map((tool) => {
                  const localTool = localizedTool(tool, locale)
                  return (
                    <CommandItem
                      key={tool.id}
                      value={tool.id}
                      onSelect={() => navigate(`/tools/${tool.category}/${tool.slug}`, { category: tool.category, slug: tool.slug })}
                    >
                      <span className={cn('mr-2 h-2 w-2 shrink-0 rounded-full', category.accentBg)} aria-hidden />
                      <span className="font-medium">{localTool.name}</span>
                      <span className="ml-2 truncate text-xs text-muted-foreground">{localTool.description}</span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            )
          })
        )}
      </CommandList>
    </CommandDialog>
  )
}
