import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getCategoryById } from '@/config/tools'
import type { CategoryId } from '@/types'
import { CategoryPageClient } from './CategoryPageClient'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://gawe.app'

interface PageProps {
  params: Promise<{ category: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category } = await params
  const def = getCategoryById(category as CategoryId)
  if (!def) return {}
  const url = `${SITE_URL}/tools/${category}`
  return {
    title: def.label,
    description: `${def.label}: offline browser tools that run on your device.`,
    alternates: { canonical: url },
  }
}

export default async function CategoryPage({ params }: PageProps) {
  const { category } = await params
  const def = getCategoryById(category as CategoryId)
  if (!def) notFound()
  return <CategoryPageClient categoryId={def.id} />
}
