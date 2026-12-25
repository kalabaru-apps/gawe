// Indonesian legal citation style: "Pasal 5 ayat (2) huruf a Undang-Undang Nomor 27 Tahun 2022 tentang ..."
// ponytail: type list covers common national and ministerial forms only. Add forms when needed.
export const STATUTE_TYPES: Record<string, { full: string; short: string }> = {
  UU: { full: 'Undang-Undang', short: 'UU' },
  PERPPU: { full: 'Peraturan Pemerintah Pengganti Undang-Undang', short: 'Perppu' },
  PP: { full: 'Peraturan Pemerintah', short: 'PP' },
  PERPRES: { full: 'Peraturan Presiden', short: 'Perpres' },
  KEPPRES: { full: 'Keputusan Presiden', short: 'Keppres' },
  PERMEN: { full: 'Peraturan Menteri', short: 'Permen' },
  PMK: { full: 'Peraturan Menteri Keuangan', short: 'PMK' },
  PERDA: { full: 'Peraturan Daerah', short: 'Perda' },
  PERMA: { full: 'Peraturan Mahkamah Agung', short: 'Perma' },
  POJK: { full: 'Peraturan Otoritas Jasa Keuangan', short: 'POJK' },
}

export interface StatuteInput {
  type: string
  number: string
  year: string
  title: string
  pasal: string
  ayat: string
  huruf: string
}

export type StatuteResult =
  | { ok: false; error: 'type' | 'number' | 'year' | 'title' }
  | { ok: true; full: string; short: string }

export function formatStatute(i: StatuteInput): StatuteResult {
  const t = STATUTE_TYPES[i.type]
  if (!t) return { ok: false, error: 'type' }
  const n = i.number.trim()
  if (!/^[0-9A-Za-z.\-/]+$/.test(n)) return { ok: false, error: 'number' }
  const y = i.year.trim()
  if (!/^(19|20)\d{2}$/.test(y)) return { ok: false, error: 'year' }
  const title = i.title.trim()
  if (!title) return { ok: false, error: 'title' }
  const parts: string[] = []
  if (i.pasal.trim()) parts.push(`Pasal ${i.pasal.trim()}`)
  if (i.ayat.trim()) parts.push(`ayat (${i.ayat.trim()})`)
  if (i.huruf.trim()) parts.push(`huruf ${i.huruf.trim()}`)
  const prefix = parts.length ? `${parts.join(' ')} ` : ''
  return {
    ok: true,
    full: `${prefix}${t.full} Nomor ${n} Tahun ${y} tentang ${title}`,
    short: `${prefix}${t.short} No. ${n} Tahun ${y}`,
  }
}
