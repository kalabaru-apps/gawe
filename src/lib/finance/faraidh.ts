// Faraidh: Sunni inheritance shares (ashab al-furudh + asabah), with awl and radd.
// Guide only. Verify with a qualified scholar or the Pengadilan Agama.
// ponytail: heirs limited to spouse, children, father, grandfather (father-substitute, blocks siblings), mother, full siblings.
//   Not modelled: grandchildren, grandmothers, half-siblings, uncles, hajb of grandchildren, mazhab differences on grandfather with siblings.
//   Add the missing heirs when the user needs them.

export interface Heirs {
  husband: boolean
  wives: number
  sons: number
  daughters: number
  father: boolean
  grandfather: boolean
  mother: boolean
  brothers: number
  sisters: number
}

export interface Bi { en: string; id: string }
export interface Frac { n: number; d: number }

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b))
export function frac(n: number, d = 1): Frac {
  const g = gcd(n, d) || 1
  const s = d < 0 ? -1 : 1
  return { n: (s * n) / g, d: (s * d) / g }
}
const add = (a: Frac, b: Frac) => frac(a.n * b.d + b.n * a.d, a.d * b.d)
const sub = (a: Frac, b: Frac) => frac(a.n * b.d - b.n * a.d, a.d * b.d)
const mul = (a: Frac, b: Frac) => frac(a.n * b.n, a.d * b.d)
const div = (a: Frac, b: Frac) => frac(a.n * b.d, a.d * b.n)
export const fracVal = (f: Frac) => f.n / f.d
export const fracStr = (f: Frac) => `${f.n}/${f.d}`

export interface Share {
  key: string
  label: Bi
  count: number
  /** Total for the whole group */
  total: Frac
  /** Per person in the group */
  each: Frac
  /** Fixed share (fardh) and/or residue (asabah) */
  fixed: boolean
  residue: boolean
  /** How the share was adjusted */
  adjust: 'none' | 'awl' | 'radd'
  reason: Bi
}

export interface FaraidhResult { shares: Share[]; sumFixed: Frac; notes: Bi[] }
export type FaraidhError = { error: 'empty' | 'spouse' | 'count' }

interface Item { key: string; label: Bi; count: number; f: Frac; units: number; reason: Bi }

const B = (en: string, id: string): Bi => ({ en, id })

export function faraidh(h: Heirs): FaraidhResult | FaraidhError {
  const counts = [h.wives, h.sons, h.daughters, h.brothers, h.sisters]
  if (counts.some((c) => !Number.isInteger(c) || c < 0 || c > 20)) return { error: 'count' }
  if (h.wives > 4) return { error: 'count' }
  if (h.husband && h.wives > 0) return { error: 'spouse' }

  const children = h.sons + h.daughters
  const spouse = h.husband || h.wives > 0
  const ab = h.father ? 'father' : h.grandfather ? 'grandfather' : null
  const siblingsBlocked = h.sons > 0 || ab !== null
  const siblingsReduceMother = ab === null && h.brothers + h.sisters >= 2
  const notes: Bi[] = []
  const items: Item[] = []

  const husbandF = children > 0 ? frac(1, 4) : frac(1, 2)
  const wifeF = children > 0 ? frac(1, 8) : frac(1, 4)
  const spouseF = h.husband ? husbandF : h.wives > 0 ? wifeF : frac(0)

  if (h.husband) {
    items.push({ key: 'husband', label: B('Husband', 'Suami'), count: 1, f: husbandF, units: 0,
      reason: children > 0 ? B('With children: 1/4', 'Ada anak: 1/4') : B('No children: 1/2', 'Tanpa anak: 1/2') })
  }
  if (h.wives > 0) {
    items.push({ key: 'wife', label: B('Wife (total)', 'Istri (total)'), count: h.wives, f: wifeF, units: 0,
      reason: children > 0 ? B('With children: 1/8 shared', 'Ada anak: 1/8 dibagi') : B('No children: 1/4 shared', 'Tanpa anak: 1/4 dibagi') })
  }
  if (ab) {
    const label = ab === 'father' ? B('Father', 'Ayah') : B('Paternal grandfather', 'Kakek dari ayah')
    items.push({ key: 'ab', label, count: 1, f: children > 0 ? frac(1, 6) : frac(0), units: h.sons > 0 ? 0 : 1,
      reason: children > 0 ? B('Fardh 1/6 with children, plus residue if no son', 'Fardh 1/6 karena ada anak, plus sisa jika tidak ada anak laki-laki') : B('No children: residue (asabah)', 'Tanpa anak: sisa (asabah)') })
    if (ab === 'grandfather') notes.push(B('Grandfather treated like father (simplified).', 'Kakek diperlakukan seperti ayah (disederhanakan).'))
  }
  if (h.mother) {
    let f: Frac
    let why: Bi
    if (children > 0 || siblingsReduceMother) {
      f = frac(1, 6)
      why = B('Fardh 1/6 (children or 2+ siblings)', 'Fardh 1/6 (ada anak atau 2+ saudara)')
    } else if (spouse && ab) {
      f = mul(frac(1, 3), sub(frac(1), spouseF))
      why = B('Umariyyatan: 1/3 of what remains after spouse', 'Umariyatain: 1/3 dari sisa setelah pasangan')
      notes.push(B('Umariyyatan case applied: mother gets 1/3 of the remainder after spouse.', 'Kasus Umariyatain: ibu 1/3 dari sisa setelah pasangan.'))
    } else {
      f = frac(1, 3)
      why = B('Fardh 1/3', 'Fardh 1/3')
    }
    items.push({ key: 'mother', label: B('Mother', 'Ibu'), count: 1, f, units: 0, reason: why })
  }
  if (h.sons > 0) {
    items.push({ key: 'sons', label: B('Son', 'Anak laki-laki'), count: h.sons, f: frac(0), units: 2,
      reason: B('Residue, 2 parts each (2:1 with daughter)', 'Sisa, 2 bagian per orang (2:1 dengan anak perempuan)') })
  }
  if (h.daughters > 0) {
    if (h.sons > 0) {
      items.push({ key: 'daughters', label: B('Daughter', 'Anak perempuan'), count: h.daughters, f: frac(0), units: 1,
        reason: B('Residue with son, 1 part each', 'Sisa bersama anak laki-laki, 1 bagian per orang') })
    } else {
      items.push({ key: 'daughters', label: B('Daughter', 'Anak perempuan'), count: h.daughters, f: h.daughters === 1 ? frac(1, 2) : frac(2, 3), units: 0,
        reason: h.daughters === 1 ? B('One daughter: 1/2', 'Satu anak perempuan: 1/2') : B('Two or more daughters: 2/3 shared', 'Dua anak perempuan atau lebih: 2/3 dibagi') })
    }
  }
  if (!siblingsBlocked) {
    if (h.brothers > 0) {
      items.push({ key: 'brothers', label: B('Full brother', 'Saudara laki-laki kandung'), count: h.brothers, f: frac(0), units: 2,
        reason: B('Residue, 2 parts each (2:1 with sister)', 'Sisa, 2 bagian per orang (2:1 dengan saudara perempuan)') })
    }
    if (h.sisters > 0) {
      if (h.brothers > 0 || h.daughters > 0) {
        items.push({ key: 'sisters', label: B('Full sister', 'Saudara perempuan kandung'), count: h.sisters, f: frac(0), units: 1,
          reason: h.brothers > 0 ? B('Residue with brother, 1 part each', 'Sisa bersama saudara laki-laki, 1 bagian per orang')
            : B('Residue with daughter, 1 part each', 'Sisa bersama anak perempuan, 1 bagian per orang') })
      } else {
        items.push({ key: 'sisters', label: B('Full sister', 'Saudara perempuan kandung'), count: h.sisters, f: h.sisters === 1 ? frac(1, 2) : frac(2, 3), units: 0,
          reason: h.sisters === 1 ? B('One sister: 1/2', 'Satu saudara perempuan: 1/2') : B('Two or more sisters: 2/3 shared', 'Dua saudara perempuan atau lebih: 2/3 dibagi') })
      }
    }
  } else if (h.brothers + h.sisters > 0) {
    notes.push(B('Full siblings are blocked (terhalang) by a son or by father/grandfather.', 'Saudara kandung terhalang oleh anak laki-laki atau ayah/kakek.'))
  }

  if (items.length === 0) return { error: 'empty' }

  const sumF = items.reduce((s, x) => add(s, x.f), frac(0))
  const U = items.reduce((s, x) => s + x.units * x.count, 0)
  const totals = new Map<string, Frac>()
  const adjust = new Map<string, Share['adjust']>()

  if (fracVal(sumF) > 1) {
    const d24 = 24 % sumF.d === 0 ? [sumF.n * (24 / sumF.d), 24] : [sumF.n, sumF.d]
    notes.push(B(`Awl: fardh total ${d24[0]}/${d24[1]} is above 1, so every share is divided by the total. Residue gets nothing.`,
      `Awl: total bagian fardh ${d24[0]}/${d24[1]} lebih dari 1, semua bagian dibagi total. Sisa tidak mendapat apa-apa.`))
    for (const x of items) { totals.set(x.key, div(x.f, sumF)); adjust.set(x.key, 'awl') }
  } else if (U > 0) {
    const rest = sub(frac(1), sumF)
    for (const x of items) {
      totals.set(x.key, add(x.f, mul(rest, frac(x.units * x.count, U))))
      adjust.set(x.key, 'none')
    }
  } else {
    const rest = sub(frac(1), sumF)
    const nonSpouse = items.filter((x) => x.f.n > 0 && x.key !== 'husband' && x.key !== 'wife')
    const S = nonSpouse.reduce((s, x) => add(s, x.f), frac(0))
    for (const x of items) {
      const isSpouse = x.key === 'husband' || x.key === 'wife'
      if (rest.n === 0) { totals.set(x.key, x.f); adjust.set(x.key, 'none'); continue }
      if (S.n === 0) {
        totals.set(x.key, isSpouse ? add(x.f, rest) : x.f)
        adjust.set(x.key, isSpouse ? 'radd' : 'none')
      } else if (isSpouse) {
        totals.set(x.key, x.f); adjust.set(x.key, 'none')
      } else {
        totals.set(x.key, add(x.f, mul(rest, div(x.f, S))))
        adjust.set(x.key, 'radd')
      }
    }
    if (rest.n !== 0) notes.push(B('Radd: leftover returned to the fixed heirs in proportion to their shares (spouse excluded when other heirs exist).', 'Radd: sisa dikembalikan kepada ahli waris fardh sebanding dengan bagiannya (pasangan tidak ikut jika ada ahli waris lain).'))
  }

  const shares: Share[] = items.map((x) => {
    const total = totals.get(x.key) ?? frac(0)
    return {
      key: x.key,
      label: x.label,
      count: x.count,
      total,
      each: div(total, frac(x.count)),
      fixed: x.f.n > 0,
      residue: x.units > 0,
      adjust: adjust.get(x.key) ?? 'none',
      reason: x.reason,
    }
  })
  return { shares, sumFixed: sumF, notes }
}
