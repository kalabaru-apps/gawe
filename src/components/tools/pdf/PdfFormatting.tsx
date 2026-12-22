'use client'

import { useRef, useState } from 'react'
import { Scissors, Merge, RotateCw } from 'lucide-react'
import type { ToolProps } from '@/types'
import { cn } from '@/lib/utils'
import { Column } from '@/components/domain'
import SplitTab from './parts/SplitTab'
import MergeTab from './parts/MergeTab'
import RotateTab from './parts/RotateTab'

const TABS = [
  { id: 'split', label: 'Split', icon: Scissors },
  { id: 'merge', label: 'Merge', icon: Merge },
  { id: 'rotate', label: 'Rotate', icon: RotateCw },
] as const
type Tab = typeof TABS[number]['id']

export default function PdfFormatting(props: ToolProps) {
  const saved = props.initialState?.tab
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.id === saved) ? (saved as Tab) : 'split')
  const btns = useRef<(HTMLButtonElement | null)[]>([])

  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab)
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const n = (i + d + TABS.length) % TABS.length
    setTab(TABS[n].id)
    btns.current[n]?.focus()
  }

  // Tabs report their own settings; add the active tab so it is restored next visit.
  const tabProps = (id: Tab): ToolProps => ({ ...props, onOutput: (i, o) => props.onOutput({ ...i, tab: id }, o) })

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-d-border bg-d-raised px-4 pt-3 sm:px-6">
        <Column width="lg" className="gap-1">
          <div role="tablist" aria-label="PDF formatting" onKeyDown={onKey} className="-mb-px flex gap-1 overflow-x-auto">
            {TABS.map((t, i) => {
              const on = tab === t.id
              return (
                <button
                  key={t.id}
                  ref={(el) => { btns.current[i] = el }}
                  role="tab"
                  id={`pdf-tab-${t.id}`}
                  aria-selected={on}
                  aria-controls={`pdf-panel-${t.id}`}
                  tabIndex={on ? 0 : -1}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors sm:flex-none sm:px-4',
                    'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-d-accent',
                    on ? 'border-d-accent text-d-ink' : 'border-transparent text-d-muted hover:text-d-ink',
                  )}
                >
                  <t.icon className="h-4 w-4 shrink-0" aria-hidden />
                  <span className={cn(!on && 'max-sm:sr-only')}>{t.label}</span>
                </button>
              )
            })}
          </div>
        </Column>
      </div>

      {/* Each tab stays mounted so switching back and forth doesn't lose in-progress work */}
      {([
        ['split', SplitTab], ['merge', MergeTab], ['rotate', RotateTab],
      ] as const).map(([id, Comp]) => (
        <div key={id} role="tabpanel" id={`pdf-panel-${id}`} aria-labelledby={`pdf-tab-${id}`} hidden={tab !== id} className="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
          <Column width="lg"><Comp {...tabProps(id)} /></Column>
        </div>
      ))}
    </div>
  )
}
