import type { DataFile } from '@/lib/data'

/**
 * No rate is loaded on purpose: the legal interest rate for late payment is set each year by ministerial regulation.
 * The user enters the rate in force for the due-date year.
 */
export const data: DataFile<{ ratePct: number | null; note: string }> = {
  id: 'legal/late-interest',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'KUHPerdata Pasal 1243 dan Pasal 1250 (ganti rugi dan bunga keterlambatan)', note: 'verify the article text' },
    { title: 'Peraturan Menteri Keuangan tentang suku bunga (ditetapkan tiap tahun)', note: 'enter the rate for the year of the due date' },
  ],
  values: { ratePct: null, note: 'Isi tarif sesuai peraturan terkini / enter the rate from the current rule.' },
}
