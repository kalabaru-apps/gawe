// NIK (16 digits) and NPWP (15 or 16 digits) format checks. Format only, no lookup against any government system.
export type NikErr = 'length' | 'digits' | 'day' | 'month' | 'date' | 'serial'

export type NikResult =
  | { ok: false; error: NikErr }
  | {
      ok: true
      provinceCode: string
      /** 4 digits: province + kabupaten/kota code */
      regencyCode: string
      /** 6 digits: province + kabupaten/kota + kecamatan code (district name is not loaded) */
      districtCode: string
      birthDate: string
      gender: 'male' | 'female'
      serial: string
    }

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/**
 * Year is 2 digits in the NIK. Pivot on the current year: a 2-digit year above the current
 * two-digit year is read as 19xx, otherwise 20xx. ponytail: a 2-digit year near the pivot is ambiguous, add a birth-year input when needed.
 */
export function parseNik(raw: string, todayYear: number): NikResult {
  const s = raw.replace(/[\s.-]/g, '')
  if (s.length !== 16) return { ok: false, error: /^\d+$/.test(s) ? 'length' : 'digits' }
  if (!/^\d{16}$/.test(s)) return { ok: false, error: 'digits' }
  const dd = Number(s.slice(6, 8))
  const mm = Number(s.slice(8, 10))
  const yy = Number(s.slice(10, 12))
  const serial = s.slice(12, 16)
  const female = dd >= 41 && dd <= 71
  const day = female ? dd - 40 : dd
  if (!(dd >= 1 && dd <= 31) && !female) return { ok: false, error: 'day' }
  if (mm < 1 || mm > 12) return { ok: false, error: 'month' }
  const fullYear = yy > todayYear % 100 ? 1900 + yy : 2000 + yy
  if (day > daysInMonth(fullYear, mm)) return { ok: false, error: 'date' }
  if (serial === '0000') return { ok: false, error: 'serial' }
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    ok: true,
    provinceCode: s.slice(0, 2),
    regencyCode: s.slice(0, 4),
    districtCode: s.slice(0, 6),
    birthDate: `${fullYear}-${pad(mm)}-${pad(day)}`,
    gender: female ? 'female' : 'male',
    serial,
  }
}

export type NpwpResult =
  | { ok: false; error: 'length' | 'digits' }
  | { ok: true; kind: 'npwp15' | 'nik16'; formatted: string }

/** 15 digits (old format) shown as 00.000.000.0-000.000; 16 digits (NIK-based) shown as-is. */
export function parseNpwp(raw: string): NpwpResult {
  const s = raw.replace(/[\s.-]/g, '')
  if (!/^\d+$/.test(s)) return { ok: false, error: 'digits' }
  if (s.length === 15) {
    const f = `${s.slice(0, 2)}.${s.slice(2, 5)}.${s.slice(5, 8)}.${s.slice(8, 9)}-${s.slice(9, 12)}.${s.slice(12, 15)}`
    return { ok: true, kind: 'npwp15', formatted: f }
  }
  if (s.length === 16) return { ok: true, kind: 'nik16', formatted: s }
  return { ok: false, error: 'length' }
}
