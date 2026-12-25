'use client'
import type { ToolProps } from '@/types'
import TabbedTools, { type Tab } from '@/components/tools/shared/TabbedTools'

const TABS: Tab[] = [
  { id: 'list', en: 'Packing list and plugs', idn: 'Daftar packing dan colokan', load: () => import('./TravelKit') },
  { id: 'weight', en: 'Gear weight', idn: 'Berat perlengkapan', load: () => import('./PackWeight') },
]

export default function TripPacking(props: ToolProps) {
  return <TabbedTools {...props} tabs={TABS} label="Packing section" />
}
