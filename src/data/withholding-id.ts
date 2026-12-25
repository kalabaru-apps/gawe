import type { DataFile } from '@/lib/data'

// Withholding (PPh 23, 26, 4(2)) rates. Status draft: figures not yet checked by a reviewer.
// rate null = input from the user (e.g. tax treaty rate). Verify every row against the current rule before use.

export interface WithholdingRow {
  id: string
  label: string
  labelId: string
  /** Fraction, 0.15 = 15%. null = user enters the rate. */
  rate: number | null
  note: string
}

export interface WithholdingTable {
  rows: WithholdingRow[]
  /** Surcharge multiplier when the payee has no NPWP (tarif lebih tinggi). Verify. */
  noNpwpMultiplier: number
  /** Gross turnover ceiling for the PP 23/2018 final scheme, rupiah per year. Verify. */
  umkmTurnoverCap: number
}

export const data: DataFile<WithholdingTable> = {
  id: 'finance/withholding-id',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'UU No. 7 Tahun 1983 tentang PPh, sebagaimana diubah UU No. 7 Tahun 2021 (HPP)', note: 'PPh Pasal 23 dan Pasal 26' },
    { title: 'PMK No. 244/PMK.03/2008', note: 'Pemotongan PPh Pasal 23; cek perubahan terakhir' },
    { title: 'PP No. 23 Tahun 2018', note: 'PPh final UMKM 0,5% dari omzet; cek apakah masih berlaku' },
    { title: 'PP No. 34 Tahun 2017', note: 'PPh atas penghasilan sewa tanah dan/atau bangunan' },
  ],
  values: {
    rows: [
      { id: 'pph23-dividen', label: 'PPh 23: dividend, interest, royalty, prize', labelId: 'PPh 23: dividen, bunga, royalti, hadiah', rate: 0.15, note: 'Draft. Verify.' },
      { id: 'pph23-jasa', label: 'PPh 23: services, rent, other income', labelId: 'PPh 23: jasa, sewa, penghasilan lain', rate: 0.02, note: 'Draft. Verify.' },
      { id: 'pph26-luar-negeri', label: 'PPh 26: foreign payee (general rate)', labelId: 'PPh 26: penerima luar negeri (tarif umum)', rate: 0.2, note: 'Tarif umum UU PPh Pasal 26. Isi tarif P3B jika ada.' },
      { id: 'pph4-2-umkm', label: 'PPh 4(2): UMKM final, on gross turnover', labelId: 'PPh 4(2): UMKM final, dari omzet bruto', rate: 0.005, note: 'PP 23/2018. Draft. Verify.' },
      { id: 'pph4-2-sewa', label: 'PPh 4(2): rent of land and/or building', labelId: 'PPh 4(2): sewa tanah dan/atau bangunan', rate: 0.1, note: 'PP 34/2017. Draft. Verify.' },
      { id: 'custom', label: 'Custom rate (enter below)', labelId: 'Tarif lain (isi sendiri)', rate: null, note: 'Isi sesuai peraturan terkini / enter from current rule.' },
    ],
    noNpwpMultiplier: 2,
    umkmTurnoverCap: 4_800_000_000,
  },
}
