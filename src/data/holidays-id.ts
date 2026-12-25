import type { DataFile } from '@/lib/data'

/**
 * Indonesian public holidays used for court-day and working-day maths.
 * Only fixed-date national holidays are listed. Movable holidays (Idul Fitri, Idul Adha, Isra Miraj,
 * Waisak, Imlek, Nyepi, Wafat Isa Almasih, Kenaikan Isa Almasih, Maulid Nabi) and cuti bersama change
 * every year and must be added from the joint ministerial decree (SKB) for that year. Until then they
 * are NOT counted, so deadline results can be one or more days too long.
 */
export interface Holiday { date: string; name: string; nameId: string; kind: 'fixed' | 'movable' | 'cuti-bersama' }

export const holidaysId: DataFile<{ holidays: Holiday[]; todo: string }> = {
  id: 'calendar/holidays-id',
  asOf: '2026-12-25',
  validTo: '2027-12-31',
  status: 'draft',
  sources: [
    { title: 'Keputusan Bersama Menteri tentang Hari Libur Nasional dan Cuti Bersama (SKB) per tahun', note: 'movable dates must be added each year from the current SKB' },
    { title: 'UU No. 12 Tahun 2011 (pembentukan peraturan) and Perpres on public holidays', note: 'verify fixed-date list' },
  ],
  values: {
    todo: 'Add movable holidays and cuti bersama for 2026 and 2027 from the current joint decree before relying on deadline results.',
    holidays: [
      { date: '2026-01-01', name: "New Year's Day", nameId: 'Tahun Baru Masehi', kind: 'fixed' },
      { date: '2026-06-01', name: 'Pancasila Day', nameId: 'Hari Lahir Pancasila', kind: 'fixed' },
      { date: '2026-08-17', name: 'Independence Day', nameId: 'Hari Kemerdekaan Republik Indonesia', kind: 'fixed' },
      { date: '2026-12-25', name: 'Christmas Day', nameId: 'Hari Raya Natal', kind: 'fixed' },
      { date: '2027-01-01', name: "New Year's Day", nameId: 'Tahun Baru Masehi', kind: 'fixed' },
      { date: '2027-06-01', name: 'Pancasila Day', nameId: 'Hari Lahir Pancasila', kind: 'fixed' },
      { date: '2027-08-17', name: 'Independence Day', nameId: 'Hari Kemerdekaan Republik Indonesia', kind: 'fixed' },
      { date: '2027-12-25', name: 'Christmas Day', nameId: 'Hari Raya Natal', kind: 'fixed' },
    ],
  },
}
