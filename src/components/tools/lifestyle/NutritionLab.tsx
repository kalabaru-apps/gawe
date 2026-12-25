'use client'
import type { ToolProps } from '@/types'
import TabbedTools, { type Tab } from '@/components/tools/shared/TabbedTools'

const TABS: Tab[] = [
  { id: 'body', en: 'Body, BMI and pace', idn: 'Tubuh, BMI dan pace', load: () => import('./BodyCalc') },
  { id: 'meals', en: 'Macros and groceries', idn: 'Makro dan belanja', load: () => import('./MacroPlanner') },
]

export default function NutritionLab(props: ToolProps) {
  return <TabbedTools {...props} tabs={TABS} label="Nutrition section" />
}
