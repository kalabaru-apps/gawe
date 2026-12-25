import type { DataFile } from '@/lib/data'

/** Property transfer taxes. BPHTB rate is set by each region up to the national cap; enter the local rate. */
export const data: DataFile<{ bphtbMaxPct: number; pphFinalPct: number }> = {
  id: 'legal/property-tax',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'UU No. 1 Tahun 2022 tentang Hubungan Keuangan Pusat dan Daerah (HKPD)', note: 'BPHTB tarif maksimal 5%, tarif ditetapkan peraturan daerah' },
    { title: 'PP No. 34 Tahun 2017 tentang PPh atas pengalihan tanah dan/atau bangunan', note: 'PPh final penjual 2,5%' },
    { title: 'Peraturan daerah setempat (NPOPTKP dan tarif BPHTB)', note: 'NPOPTKP is set by each region, not loaded here' },
  ],
  values: { bphtbMaxPct: 5, pphFinalPct: 2.5 },
}
