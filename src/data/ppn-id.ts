import type { DataFile } from '@/lib/data'

/** VAT (PPN) rate used on invoices. Rates can change by regulation, verify before issuing invoices. */
export const data: DataFile<{ ratePct: number }> = {
  id: 'tax/ppn',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'UU No. 7 Tahun 2021 tentang Harmonisasi Peraturan Perpajakan (HPP)', note: 'verify the rate in force for the invoice date' },
  ],
  values: { ratePct: 11 },
}
