'use client'

import { useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Switch, Section, Notice, Row, CopyBtn } from '@/components/domain/kit'
import { parseNum, fmtPct } from '@/lib/finance/format'
import { faraidh, fracStr, fracVal, type Heirs } from '@/lib/finance/faraidh'

function count(s: string): number {
  const n = parseNum(s)
  return n === null ? 0 : n
}

export default function Faraidh() {
  const tx = useInlineText()
  const [husband, setHusband] = useState(false)
  const [wives, setWives] = useState('1')
  const [sons, setSons] = useState('0')
  const [daughters, setDaughters] = useState('2')
  const [father, setFather] = useState(true)
  const [grandfather, setGrandfather] = useState(false)
  const [mother, setMother] = useState(true)
  const [brothers, setBrothers] = useState('0')
  const [sisters, setSisters] = useState('0')

  const heirs: Heirs = {
    husband, wives: count(wives), sons: count(sons), daughters: count(daughters), father, grandfather, mother,
    brothers: count(brothers), sisters: count(sisters),
  }
  const result = faraidh(heirs)

  const errorText = (code: string) => {
    if (code === 'spouse') return tx('A husband and wives cannot both be filled in. Pick one.', 'Suami dan istri tidak bisa diisi bersamaan. Pilih salah satu.')
    if (code === 'empty') return tx('Add at least one heir.', 'Tambahkan minimal satu ahli waris.')
    return tx('Use whole numbers from 0 (wives: 1 to 4).', 'Gunakan bilangan bulat dari 0 (istri: 1 sampai 4).')
  }

  const plain = !('error' in result)
    ? result.shares.map((s) => `${tx(s.label.en, s.label.id)} (${s.count}): ${fracStr(s.total)} = ${fracVal(s.total).toFixed(4)}`).join('\n')
    : ''

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-1">
          <p className="text-sm">
            {tx('Faraidh (Sunni): shares for the heirs you enter, with awl (shares above 1) and radd (leftover returned), and the steps shown.', 'Faraidh (Sunni): bagian tiap ahli waris yang Anda isi, dengan awl (bagian melebihi 1) dan radd (sisa dikembalikan), beserta langkahnya.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Covers the common heirs only (no grandchildren, grandmother, half-siblings, uncles). Panduan, bukan fatwa: consult a faraidh scholar or the Pengadilan Agama.', 'Hanya mencakup ahli waris umum (tanpa cucu, nenek, saudara seayah/seibu, paman). Panduan, bukan fatwa: konsultasikan dengan ahli faraidh atau Pengadilan Agama.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <Section title={tx('Heirs', 'Ahli waris')} className="gap-4">
            <Switch checked={husband} onChange={setHusband} label={tx('Husband (alive)', 'Suami (masih hidup)')} />
            <Field id="fr-wives" label={tx('Wives (0 to 4)', 'Istri (0 sampai 4)')}>
              <TextInput id="fr-wives" inputMode="numeric" value={wives} onChange={(e) => setWives(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="fr-sons" label={tx('Sons', 'Anak laki-laki')}>
                <TextInput id="fr-sons" inputMode="numeric" value={sons} onChange={(e) => setSons(e.target.value)} />
              </Field>
              <Field id="fr-daughters" label={tx('Daughters', 'Anak perempuan')}>
                <TextInput id="fr-daughters" inputMode="numeric" value={daughters} onChange={(e) => setDaughters(e.target.value)} />
              </Field>
            </div>
            <Switch checked={father} onChange={setFather} label={tx('Father (alive)', 'Ayah (masih hidup)')} />
            <Switch checked={grandfather} onChange={setGrandfather} label={tx('Paternal grandfather (alive, father absent)', 'Kakek dari ayah (masih hidup, ayah tiada)')} />
            <Switch checked={mother} onChange={setMother} label={tx('Mother (alive)', 'Ibu (masih hidup)')} />
            <div className="grid grid-cols-2 gap-3">
              <Field id="fr-brothers" label={tx('Full brothers', 'Saudara laki-laki kandung')}>
                <TextInput id="fr-brothers" inputMode="numeric" value={brothers} onChange={(e) => setBrothers(e.target.value)} />
              </Field>
              <Field id="fr-sisters" label={tx('Full sisters', 'Saudara perempuan kandung')}>
                <TextInput id="fr-sisters" inputMode="numeric" value={sisters} onChange={(e) => setSisters(e.target.value)} />
              </Field>
            </div>
          </Section>

          <Section title={tx('Shares', 'Bagian')} className="mt-6 gap-4 lg:mt-0">
            {'error' in result ? (
              <Notice tone="error">{errorText(result.error)}</Notice>
            ) : (
              <>
                <div className="overflow-x-auto rounded-d border border-d-border">
                  <table className="w-full text-sm tabular-nums">
                    <thead className="text-left text-xs text-d-muted">
                      <tr>
                        <th className="p-2">{tx('Heir', 'Ahli waris')}</th>
                        <th className="p-2 text-right">{tx('Total', 'Total')}</th>
                        <th className="p-2 text-right">{tx('Each', 'Per orang')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.shares.map((s) => (
                        <tr key={s.key} className="border-t border-d-border/60 align-top">
                          <td className="p-2">
                            <div>{tx(s.label.en, s.label.id)}{s.count > 1 ? ` x${s.count}` : ''}</div>
                            <div className="text-xs text-d-muted">{tx(s.reason.en, s.reason.id)}{s.adjust !== 'none' ? ` · ${s.adjust === 'awl' ? 'Awl' : 'Radd'}` : ''}</div>
                          </td>
                          <td className="p-2 text-right font-mono">{fracStr(s.total)}<div className="font-sans text-xs text-d-muted">{fmtPct(fracVal(s.total), 2)}</div></td>
                          <td className="p-2 text-right font-mono">{fracStr(s.each)}<div className="font-sans text-xs text-d-muted">{fmtPct(fracVal(s.each), 2)}</div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <dl>
                  <Row label={tx('Fardh total', 'Total fardh')} value={fracStr(result.sumFixed)} mono />
                </dl>
                {result.notes.length > 0 && (
                  <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-d-muted">
                    {result.notes.map((n) => <li key={n.en}>{tx(n.en, n.id)}</li>)}
                  </ul>
                )}
                <CopyBtn value={plain} label={tx('Copy shares', 'Salin bagian')} />
              </>
            )}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
