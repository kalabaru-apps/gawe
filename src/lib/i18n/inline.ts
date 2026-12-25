'use client'

import { usePreferences } from '@/hooks/usePreferences'

/**
 * Bilingual UI text for tools whose whole interface is Indonesian-first (Legal, Marketing,
 * Indonesian finance). Usage: const tx = useInlineText(); tx('Save', 'Simpan')
 */
export function useInlineText() {
  const { prefs } = usePreferences()
  const id = prefs.locale === 'id'
  return (en: string, indonesian: string) => (id ? indonesian : en)
}
