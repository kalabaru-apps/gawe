import type { DataFile } from '@/lib/data'

export interface LlmPreset { name: string; context: number; inUsd: number | null; outUsd: number | null }

/** Generic windows with blank prices on purpose: vendor prices change often. Enter current prices from the vendor's pricing page. */
export const data: DataFile<LlmPreset[]> = {
  id: 'dev/llm-models',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [{ title: 'Your provider pricing page', note: 'starting point only: edit context window and prices to match your model' }],
  values: [
    { name: 'Custom 8k context', context: 8192, inUsd: null, outUsd: null },
    { name: 'Custom 32k context', context: 32768, inUsd: null, outUsd: null },
    { name: 'Custom 128k context', context: 128000, inUsd: null, outUsd: null },
    { name: 'Custom 200k context', context: 200000, inUsd: null, outUsd: null },
    { name: 'Custom 1M context', context: 1000000, inUsd: null, outUsd: null },
  ],
}
