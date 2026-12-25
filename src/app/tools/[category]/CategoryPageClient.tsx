'use client'

import Link from 'next/link'
import { CATEGORIES, TOOLS, localizedCategory, localizedTool } from '@/config/tools'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { CategoryId, ToolDefinition } from '@/types'

/** Group a category's tools by shelf, keeping registry order. Tools without a shelf go under "More". */
export function groupByShelf(tools: ToolDefinition[]): { shelf: string; tools: ToolDefinition[] }[] {
  const order: string[] = []
  const map = new Map<string, ToolDefinition[]>()
  for (const t of tools) {
    const key = t.shelf ?? 'More'
    if (!map.has(key)) { map.set(key, []); order.push(key) }
    map.get(key)!.push(t)
  }
  return order.map((shelf) => ({ shelf, tools: map.get(shelf)! }))
}

export function CategoryPageClient({ categoryId }: { categoryId: CategoryId }) {
  const { locale } = useTranslation()
  const category = localizedCategory(CATEGORIES.find((c) => c.id === categoryId)!, locale)
  const tools = TOOLS.filter((t) => t.category === categoryId)
  const shelves = groupByShelf(tools)

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="max-w-2xl">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className={cn('h-2 w-2 rounded-full', category.accentBg)} aria-hidden />
          Gawe
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{category.label}</h1>
        <p className="mt-3 text-muted-foreground">{category.description}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {tools.length} {locale === 'id' ? 'alat' : tools.length === 1 ? 'tool' : 'tools'}
        </p>
      </header>

      <div className="mt-8 space-y-8">
        {shelves.map(({ shelf, tools: list }) => (
          <section key={shelf} aria-labelledby={`shelf-${shelf.replace(/\W+/g, '-')}`}>
            <h2 id={`shelf-${shelf.replace(/\W+/g, '-')}`} className="mb-2 font-display text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {shelf} <span className="font-normal">({list.length})</span>
            </h2>
            <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((t) => {
                const lt = localizedTool(t, locale)
                return (
                  <li key={t.id}>
                    <Link
                      href={`/tools/${t.category}/${t.slug}`}
                      className="group flex flex-col gap-0.5 rounded-lg border border-transparent px-3 py-2 transition-colors hover:border-border hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span className="text-sm font-medium group-hover:underline">{lt.name}</span>
                      <span className="line-clamp-2 text-xs text-muted-foreground">{lt.description}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
