'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { PanelLeftClose, PanelLeftOpen, Search, Coffee, Columns2, Package, Info } from 'lucide-react'
import { LogoImage } from './LogoImage'
import { cn } from '@/lib/utils'
import { CATEGORIES, TOOLS, localizedCategory } from '@/config/tools'
import { SUPPORT_URL } from '@/config/site'
import { useAppStore } from '@/store'
import { usePreferences } from '@/hooks/usePreferences'
import { SidebarCategory } from './SidebarCategory'
import { SidebarItem } from './SidebarItem'
import { ThemeToggle } from './ThemeToggle'
import { LocaleToggle } from './LocaleToggle'
import { useTranslation } from '@/lib/i18n'
import { isSplitPath, splitTarget } from '@/lib/split-nav'
import type { CategoryId } from '@/types'

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const { setCommandPaletteOpen } = useAppStore()
  const { prefs, toggleCategory, update } = usePreferences()
  const { t, locale } = useTranslation()
  const categories = CATEGORIES.map((category) => localizedCategory(category, locale))
  // The drawer on phones is always expanded; collapse is a desktop affordance.
  const collapsed = mounted ? prefs.sidebarCollapsed : false
  const favTools = TOOLS.filter((tool) => prefs.favorites.includes(tool.id))
  const pathname = usePathname()
  const router = useRouter()
  const isSplit = isSplitPath(pathname)
  const toggleSplit = () => {
    router.push(splitTarget(pathname, window.location.search, TOOLS))
    onNavigate?.()
  }
  const row = 'flex h-9 w-full items-center gap-2.5 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring'
  const rowCollapsed = collapsed ? 'justify-center px-0 max-md:justify-start max-md:px-2' : ''
  const label = collapsed ? 'hidden max-md:inline' : ''

  return (
    <aside
      aria-label="Tools"
      className={cn(
        'flex h-dvh flex-col border-r border-border bg-card transition-[width] duration-200',
        collapsed ? 'w-14 max-md:w-72' : 'w-64',
      )}
    >
      <div className="flex h-12 shrink-0 items-center justify-between px-3">
        <Link href="/" onClick={onNavigate} className={cn('flex min-w-0 items-center gap-2', collapsed && 'mx-auto max-md:mx-0')} aria-label="Gawe home">
          <LogoImage size={24} className="shrink-0" />
          <span className={cn('font-display text-lg font-semibold tracking-tight', collapsed && 'max-md:inline hidden')}>Gawe</span>
        </Link>
        <button
          onClick={() => update({ sidebarCollapsed: !collapsed })}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cn('inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring max-md:hidden', collapsed && 'hidden')}
        >
          <PanelLeftClose className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {collapsed && (
        <button
          onClick={() => update({ sidebarCollapsed: false })}
          aria-label="Expand sidebar"
          className="mx-auto mb-1 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring max-md:hidden"
        >
          <PanelLeftOpen className="h-4 w-4" aria-hidden />
        </button>
      )}

      <div className="shrink-0 px-3 pb-2">
        <button
          onClick={() => { setCommandPaletteOpen(true); onNavigate?.() }}
          aria-label={t('nav.search')}
          className={cn(
            'flex h-9 w-full cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-2.5 text-sm text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring',
            collapsed && 'justify-center px-0 max-md:justify-start max-md:px-2.5',
          )}
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden />
          <span className={cn('truncate', collapsed && 'hidden max-md:inline')}>{t('nav.search')}</span>
          <kbd className={cn('ml-auto rounded border border-border px-1.5 font-mono text-[10px]', collapsed && 'hidden', 'max-md:hidden')}>Ctrl K</kbd>
        </button>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-label="Tool categories">
        {favTools.length > 0 && (
          <div className="mb-3">
            <h2 className={cn('px-2 pb-1 pt-2 text-xs font-medium text-muted-foreground', collapsed && 'hidden max-md:block')}>{t('nav.favorites')}</h2>
            <ul className="space-y-0.5">
              {favTools.map((tool) => (
                <li key={tool.id}>
                  <SidebarItem tool={tool} category={categories.find((c) => c.id === tool.category)!} collapsed={collapsed} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        )}
        {categories.map((cat) => (
          <SidebarCategory
            key={cat.id}
            category={cat}
            collapsed={collapsed}
            isExpanded={!prefs.collapsedCategories.includes(cat.id as CategoryId)}
            onToggle={toggleCategory}
            onNavigate={onNavigate}
          />
        ))}
      </nav>

      <div className="shrink-0 border-t border-border p-2">
        <div className={cn('mb-1 flex items-center gap-1 px-0.5', collapsed && 'flex-col max-md:flex-row')}>
          <ThemeToggle />
          <LocaleToggle />
        </div>
        <ul aria-label={t('nav.more', 'More')} className="space-y-0.5">
          <li>
            <button type="button" role="switch" aria-checked={isSplit} onClick={toggleSplit} title={t('nav.split')} className={cn(row, rowCollapsed, 'cursor-pointer')}>
              <Columns2 className="h-4 w-4 shrink-0" aria-hidden />
              <span className={cn('flex-1 text-left', label)}>{t('nav.split')}</span>
              <span aria-hidden className={cn('relative h-5 w-9 shrink-0 rounded-full transition-colors', isSplit ? 'bg-foreground' : 'bg-border', collapsed && 'hidden max-md:inline-block')}>
                <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-background transition-all', isSplit ? 'left-[1.125rem]' : 'left-0.5')} />
              </span>
            </button>
          </li>
          <li className={cn('grid grid-cols-2 gap-0.5', collapsed && 'grid-cols-1 max-md:grid-cols-2')}>
            <Link href="/packs" onClick={onNavigate} title={t('nav.packs')} className={cn(row, rowCollapsed)}>
              <Package className="h-4 w-4 shrink-0" aria-hidden />
              <span className={cn('truncate', label)}>{t('nav.packs')}</span>
            </Link>
            <Link href="/about" onClick={onNavigate} title={t('nav.about')} className={cn(row, rowCollapsed)}>
              <Info className="h-4 w-4 shrink-0" aria-hidden />
              <span className={cn('truncate', label)}>{t('nav.about')}</span>
            </Link>
          </li>
        </ul>
        <div className="h-2" />
        {SUPPORT_URL && (
          <a
            href={SUPPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('nav.support')}
            title={t('nav.support')}
            className={cn(
              'flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-border text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring',
            )}
          >
            <Coffee className="h-4 w-4 shrink-0" aria-hidden />
            <span className={cn(collapsed && 'hidden max-md:inline')}>{t('nav.support')}</span>
          </a>
        )}
      </div>
    </aside>
  )
}
