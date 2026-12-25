import type { Metadata } from 'next'
import PacksContent from './PacksContent'

export const metadata: Metadata = {
  title: 'Packs',
  description: 'Which heavy engines Gawe uses, how big they are, and when they download.',
}

export default function PacksPage() {
  return <PacksContent />
}
