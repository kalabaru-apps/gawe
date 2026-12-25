'use client'
import type { ToolProps } from '@/types'
import TabbedTools, { type Tab } from '@/components/tools/shared/TabbedTools'

const TABS: Tab[] = [
  { id: 'edit', en: 'Editor', idn: 'Editor', load: () => import('./MarkdownEditor') },
  { id: 'html', en: 'Markdown and HTML', idn: 'Markdown dan HTML', load: () => import('./MarkdownConverter') },
]

export default function MarkdownStudio(props: ToolProps) {
  return <TabbedTools {...props} tabs={TABS} label="Markdown section" />
}
