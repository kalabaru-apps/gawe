'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { CATEGORIES, TOOLS, localizedCategory, localizedTool } from '@/config/tools'
import { useInlineText } from '@/lib/i18n/inline'
import { useTranslation } from '@/lib/i18n'
import type { ToolDefinition } from '@/types'

const DEFAULT_LEFT = 'json-formatter'
const DEFAULT_RIGHT = 'text-diff'

/** Tool id from the query string, falling back to the default when it is missing or unknown. */
function pick(id: string | null, fallback: string): ToolDefinition {
  return TOOLS.find((t) => t.id === id) ?? TOOLS.find((t) => t.id === fallback) ?? TOOLS[0]
}

export function SplitClient() {
  const router = useRouter()
  const params = useSearchParams()
  const tx = useInlineText()
  const { locale } = useTranslation()
  const left = pick(params.get('a'), DEFAULT_LEFT)
  const right = pick(params.get('b'), DEFAULT_RIGHT)

  // Only tool ids go into the link; both ids are written so the pair is always shareable.
  const choose = (side: 'a' | 'b', id: string) => {
    const next = new URLSearchParams({ a: left.id, b: right.id })
    next.set(side, id)
    router.replace(`/split?${next.toString()}`, { scroll: false })
  }

  const groups = CATEGORIES.map((cat) => ({
    cat: localizedCategory(cat, locale),
    tools: TOOLS.filter((t) => t.category === cat.id),
  })).filter((g) => g.tools.length > 0)

  const panes = [
    { side: 'a' as const, label: tx('Left pane', 'Panel kiri'), tool: left },
    { side: 'b' as const, label: tx('Right pane', 'Panel kanan'), tool: right },
  ]

  return (
    <div className="flex h-[calc(100dvh-3rem)] flex-col md:h-dvh">
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-2.5 sm:px-5">
        <h1 className="font-display text-lg font-semibold leading-tight">{tx('Split view', 'Tampilan terbagi')}</h1>
        <p className="hidden truncate text-sm text-muted-foreground md:block">
          {tx('Two tools side by side, both running on this device. The link keeps only the two tool choices.',
            'Dua alat berdampingan, keduanya berjalan di perangkat ini. Tautan hanya menyimpan pilihan kedua alat.')}
        </p>
      </header>

      <div className="flex min-h-0 flex-1 flex-col divide-y divide-border md:flex-row md:divide-x md:divide-y-0">
        {panes.map(({ side, label, tool }) => {
          const name = localizedTool(tool, locale).name
          return (
            <section key={side} className="flex min-h-56 min-w-0 flex-1 flex-col">
              <div className="flex shrink-0 items-center gap-2 bg-card px-3 py-2">
                <label htmlFor={`split-${side}`} className="shrink-0 text-xs font-medium text-muted-foreground">
                  {label}
                </label>
                <select
                  id={`split-${side}`}
                  value={tool.id}
                  onChange={(e) => choose(side, e.target.value)}
                  className="h-11 min-w-0 flex-1 cursor-pointer rounded-md border border-border bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring md:h-9"
                >
                  {groups.map(({ cat, tools }) => (
                    <optgroup key={cat.id} label={cat.label}>
                      {tools.map((t) => (
                        <option key={t.id} value={t.id}>{localizedTool(t, locale).name}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <iframe
                key={tool.id}
                src={`/tools/${tool.category}/${tool.slug}?embed=1`}
                title={`${name} (${label})`}
                className="min-h-0 w-full flex-1 border-0"
              />
            </section>
          )
        })}
      </div>
    </div>
  )
}
