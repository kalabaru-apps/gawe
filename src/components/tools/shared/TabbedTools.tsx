'use client'
import { lazy, Suspense, useMemo, useState, type ComponentType } from 'react'
import type { ToolProps } from '@/types'
import { Seg } from '@/components/domain'
import { useInlineText } from '@/lib/i18n/inline'

export interface Tab {
  id: string
  en: string
  idn: string
  load: () => Promise<{ default: ComponentType<ToolProps> }>
}

// ponytail: tabs share one saved-state blob (the shell merges every tab's inputs), so each tab reads its own keys from it. Rename a key that two tabs use differently before merging such tools.
export default function TabbedTools({ tabs, label, onOutput, initialState }: ToolProps & { tabs: Tab[]; label: string }) {
  const tx = useInlineText()
  const [active, setActive] = useState(tabs[0].id)
  const [seen, setSeen] = useState<string[]>([tabs[0].id])
  const lazies = useMemo(() => Object.fromEntries(tabs.map((t) => [t.id, lazy(t.load)])), [tabs])
  const pick = (id: string) => { setActive(id); setSeen((s) => (s.includes(id) ? s : [...s, id])) }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-d-border px-4 py-2">
        <Seg label={label} value={active} onChange={pick} options={tabs.map((t) => ({ value: t.id, label: tx(t.en, t.idn) }))} />
      </div>
      {seen.map((id) => {
        const Tab = lazies[id]
        return (
          <div key={id} hidden={id !== active} className="min-h-0 flex-1">
            <Suspense fallback={null}>
              <Tab onOutput={onOutput} initialState={initialState} />
            </Suspense>
          </div>
        )
      })}
    </div>
  )
}
