import type { DataFile } from '@/lib/data'

// Severance (PHK), THR and uang penggantian hak. Status draft: figures not yet checked by a reviewer.
// Tables are keyed by full years of service (masa kerja). Verify against PP 35/2021 before use.

export interface MonthsByYears {
  /** Applies from this many full years of service */
  fromYear: number
  months: number
}

export interface LabourTable {
  /** Months of service at or above which THR is one full monthly wage */
  thrFullMonths: number
  /** Pesangon (severance) multiplier, PP 35/2021 Pasal 40 ayat 2 */
  pesangon: MonthsByYears[]
  /** Penghargaan masa kerja multiplier, PP 35/2021 Pasal 40 ayat 3 */
  penghargaan: MonthsByYears[]
  /** Uang penggantian hak: share of pesangon + penghargaan, PP 35/2021 Pasal 40 ayat 4 */
  uphPct: number
}

export const data: DataFile<LabourTable> = {
  id: 'finance/labour-id',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'PP No. 35 Tahun 2021 (PKWT, alih daya, waktu kerja, PHK)', note: 'Pasal 40: pesangon, penghargaan masa kerja, uang penggantian hak. Draft.' },
    { title: 'PP No. 36 Tahun 2021 (Pengupahan)', note: 'Ketentuan THR' },
    { title: 'Permenaker No. 6 Tahun 2016 (THR Keagamaan)', note: 'THR proporsional untuk masa kerja kurang dari 12 bulan. Verify.' },
  ],
  values: {
    thrFullMonths: 12,
    pesangon: [
      { fromYear: 0, months: 1 },
      { fromYear: 1, months: 2 },
      { fromYear: 2, months: 3 },
      { fromYear: 3, months: 4 },
      { fromYear: 4, months: 5 },
      { fromYear: 5, months: 6 },
      { fromYear: 6, months: 7 },
      { fromYear: 7, months: 8 },
      { fromYear: 8, months: 9 },
    ],
    penghargaan: [
      { fromYear: 3, months: 2 },
      { fromYear: 6, months: 3 },
      { fromYear: 9, months: 4 },
      { fromYear: 12, months: 5 },
      { fromYear: 15, months: 6 },
      { fromYear: 18, months: 7 },
      { fromYear: 21, months: 8 },
      { fromYear: 24, months: 10 },
    ],
    uphPct: 0.15,
  },
}
