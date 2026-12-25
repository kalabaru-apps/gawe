'use client'

/** Checks responsive search ad headlines and descriptions against their character limits. Limits are draft figures. */
import { useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { DataStamp } from '@/components/domain/DataStamp'
import { Scroll, Column, Field, TextArea, Btn, Notice, Section, Stat } from '@/components/domain/kit'
import { analyzeAd } from '@/lib/marketing/adcopy'
import { data } from '@/data/social-limits'

const EXAMPLE_H = ['Kopi Single Origin Kalabaru', 'Panggang Minggu Ini', 'Gratis Ongkir Jabodetabek', 'Pesan Sebelum Stok Habis']
const EXAMPLE_D = ['Biji kopi pilihan, dipanggang tiap minggu. Kirim cepat ke rumah Anda.', 'Coba satu kantong dulu. Tidak cocok, kami tukar.']

export default function AdCopy(_: ToolProps) {
  const tx = useInlineText()
  const [h, setH] = useState(EXAMPLE_H.join('\n'))
  const [d, setD] = useState(EXAMPLE_D.join('\n'))
  const r = useMemo(() => analyzeAd(h.split('\n'), d.split('\n')), [h, d])
  const L = r.limits

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-lg font-semibold">{tx('Ad copy limits and variations', 'Batas dan variasi teks iklan')}</h1>
          <p className="text-sm text-d-muted">{tx('Checks each headline and description line against the responsive search ad limits and counts possible slot combinations.', 'Mengecek tiap baris judul dan deskripsi terhadap batas iklan penelusuran responsif, dan menghitung kemungkinan kombinasi slot.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not submit ads or predict performance. The combination count is a rough upper bound, not what the platform will show.', 'Tidak mengirim iklan dan tidak memprediksi performa. Jumlah kombinasi adalah perkiraan kasar, bukan yang akan ditampilkan platform.')}</p>
        </header>

        <DataStamp data={data} />

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4">
            <Field label={tx(`Headlines, one per line (max ${L.headlineMax} characters)`, `Judul, satu per baris (maks ${L.headlineMax} karakter)`)} id="ad-h"
              error={r.hCountOk ? undefined : tx(`Use ${L.headlinesMin} to ${L.headlinesMax} headlines.`, `Gunakan ${L.headlinesMin} sampai ${L.headlinesMax} judul.`)}>
              <TextArea id="ad-h" rows={6} value={h} onChange={(e) => setH(e.target.value)} />
            </Field>
            <Field label={tx(`Descriptions, one per line (max ${L.descriptionMax} characters)`, `Deskripsi, satu per baris (maks ${L.descriptionMax} karakter)`)} id="ad-d"
              error={r.dCountOk ? undefined : tx(`Use ${L.descriptionsMin} to ${L.descriptionsMax} descriptions.`, `Gunakan ${L.descriptionsMin} sampai ${L.descriptionsMax} deskripsi.`)}>
              <TextArea id="ad-d" rows={4} value={d} onChange={(e) => setD(e.target.value)} />
            </Field>
            <Btn size="sm" className="self-start" onClick={() => { setH(EXAMPLE_H.join('\n')); setD(EXAMPLE_D.join('\n')) }}>{tx('Load example', 'Muat contoh')}</Btn>
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            <div className="grid grid-cols-2 gap-4">
              <Stat label={tx('Headlines', 'Judul')} value={`${r.hCount} / ${L.headlinesMax}`} tone="mono" />
              <Stat label={tx('Descriptions', 'Deskripsi')} value={`${r.dCount} / ${L.descriptionsMax}`} tone="mono" />
            </div>
            <Stat label={tx('Possible slot orderings (rough)', 'Kemungkinan urutan slot (kasar)')} value={r.orderings.toLocaleString('en-US')} note={tx('3 headline slots x 2 description slots, no repeats', '3 slot judul x 2 slot deskripsi, tanpa pengulangan')} tone="mono" />

            <Section title={tx('Headline lines', 'Baris judul')}>
              <ul className="flex flex-col gap-1 text-sm">
                {r.headlines.map((x, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-2 break-words">
                    <span className="min-w-0 flex-1">{i + 1}. {x.text}</span>
                    <span className={`tabular-nums ${x.over ? 'text-red-700 dark:text-red-300' : 'text-d-muted'}`}>{x.chars} / {x.max}</span>
                  </li>
                ))}
              </ul>
              {r.headlines.some((x) => x.over) && <Notice tone="error">{tx('Some headlines are over the limit.', 'Ada judul yang melewati batas.')}</Notice>}
            </Section>

            <Section title={tx('Description lines', 'Baris deskripsi')}>
              <ul className="flex flex-col gap-1 text-sm">
                {r.descriptions.map((x, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-2 break-words">
                    <span className="min-w-0 flex-1">{i + 1}. {x.text}</span>
                    <span className={`tabular-nums ${x.over ? 'text-red-700 dark:text-red-300' : 'text-d-muted'}`}>{x.chars} / {x.max}</span>
                  </li>
                ))}
              </ul>
              {r.descriptions.some((x) => x.over) && <Notice tone="error">{tx('Some descriptions are over the limit.', 'Ada deskripsi yang melewati batas.')}</Notice>}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
