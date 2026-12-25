'use client'
import type { ToolProps } from '@/types'
import TabbedTools, { type Tab } from '@/components/tools/shared/TabbedTools'

const TABS: Tab[] = [
  { id: 'code', en: 'QR code', idn: 'Kode QR', load: () => import('./QrCode') },
  { id: 'style', en: 'Style', idn: 'Gaya', load: () => import('../visual/QrArt') },
]

export default function QrStudio(props: ToolProps) {
  return <TabbedTools {...props} tabs={TABS} label="QR section" />
}
