// e-Meterai check. Rule (verify against current text): UU No. 10 Tahun 2020 on Bea Meterai. A civil document
// with a nominal value MORE than the threshold needs one stamp of the fixed fee. Values are passed in, not hardcoded here.
export interface MeteraiRule { threshold: number; fee: number }

export type MeteraiResult =
  | { ok: false; error: 'value' }
  | { ok: true; needed: boolean; fee: number; reason: 'not-civil' | 'at-or-below' | 'above' }

// ponytail: exemptions listed in the law (dokumen tertentu, objek tertentu) are not modelled. Check the exemption list for exempt documents.
export function meteraiCheck(value: number, civil: boolean, rule: MeteraiRule): MeteraiResult {
  if (!Number.isFinite(value) || value < 0) return { ok: false, error: 'value' }
  if (!civil) return { ok: true, needed: false, fee: 0, reason: 'not-civil' }
  if (value <= rule.threshold) return { ok: true, needed: false, fee: 0, reason: 'at-or-below' }
  return { ok: true, needed: true, fee: rule.fee, reason: 'above' }
}
