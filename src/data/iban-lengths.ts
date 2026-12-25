import type { DataFile } from '@/lib/data'

/** IBAN length per country, used by the Bulk Validator. Partial list: other countries get the checksum check only. */
export const data: DataFile<Record<string, number>> = {
  id: 'data/iban-length',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    {
      title: 'SWIFT IBAN Registry',
      url: 'https://www.swift.com/standards/data-standards/iban',
      note: 'partial list, not yet checked against the registry',
    },
  ],
  values: {
    AD: 24, AE: 23, AT: 20, BE: 16, BR: 29, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24,
    FI: 18, FR: 27, GB: 22, GR: 27, HR: 21, HU: 28, IE: 22, IS: 26, IT: 27, LI: 21, LT: 20, LU: 20,
    LV: 21, MC: 27, MT: 31, NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, SA: 24, SE: 24, SI: 19, SK: 24,
    SM: 27, TR: 26,
  },
}
