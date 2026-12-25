import type { DataFile } from '@/lib/data'

/** Bea Meterai: fixed fee and nominal threshold for civil documents. Draft, verify against current text. */
export const data: DataFile<{ threshold: number; fee: number }> = {
  id: 'legal/emeterai',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'UU No. 10 Tahun 2020 tentang Bea Meterai', note: 'dokumen perdata dengan nilai lebih dari Rp5.000.000 dikenai meterai Rp10.000' },
    { title: 'PMK No. 133 Tahun 2020 (aturan pelaksana)', note: 'verify the implementing rule and exemption list' },
  ],
  values: { threshold: 5000000, fee: 10000 },
}
