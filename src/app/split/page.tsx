import type { Metadata } from 'next'
import { Suspense } from 'react'
import { SplitClient } from './SplitClient'

export const metadata: Metadata = {
  title: 'Split view',
  description: 'Run two Gawe tools side by side.',
}

export default function SplitPage() {
  return (
    <Suspense fallback={null}>
      <SplitClient />
    </Suspense>
  )
}
