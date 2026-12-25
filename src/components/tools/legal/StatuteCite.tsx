'use client'

import { useMemo, useState } from 'react'
import { Scroll, Column, Field, TextInput, Select, Chip, Notice, CopyBtn, Section } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { formatStatute, STATUTE_TYPES, type StatuteInput } from '@/lib/legal/statute'

const EXAMPLE: StatuteInput = {
  type: 'UU', number: '27', year: '2022', title: 'Pelindungan Data Pribadi', pasal: '5', ayat: '2', huruf: 'a',
}

export default function StatuteCite() {
  const tx = useInlineText()
  const [f, setF] = useState<StatuteInput>(EXAMPLE)
  const set = (k: keyof StatuteInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })

  const res = useMemo(() => formatStatute(f), [f])
  const errorText = {
    type: tx('Choose a type of regulation.', 'Pilih jenis peraturan.'),
    number: tx('Number may use letters, digits, dot, dash or slash.', 'Nomor boleh berisi huruf, angka, titik, strip, atau garis miring.'),
    year: tx('Year must be four digits, 1900 to 2099.', 'Tahun harus empat digit, 1900 sampai 2099.'),
    title: tx('Enter the title (tentang ...).', 'Masukkan judul (tentang ...).'),
  } as const

  return (
    <Scroll>
      <Column width="lg">
        <div className="space-y-1">
          <p className="text-sm text-d-ink">
            {tx('Formats an Indonesian regulation citation in full and short form, with pasal, ayat and huruf.', 'Menyusun kutipan peraturan Indonesia dalam bentuk lengkap dan singkat, dengan pasal, ayat, dan huruf.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not check that the regulation exists or is still in force. Confirm the text in the official source.', 'Tidak memeriksa apakah peraturan itu ada atau masih berlaku. Pastikan teksnya di sumber resmi.')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => setF(EXAMPLE)}>{tx('UU PDP, Pasal 5 ayat (2) a', 'UU PDP, Pasal 5 ayat (2) huruf a')}</Chip>
          <Chip on={false} onClick={() => setF({ type: 'PP', number: '34', year: '2017', title: 'Pajak Penghasilan atas Penghasilan dari Pengalihan Hak atas Tanah dan/atau Bangunan', pasal: '', ayat: '', huruf: '' })}>{tx('PP without article', 'PP tanpa pasal')}</Chip>
          <Chip on={false} onClick={() => setF({ type: 'PMK', number: '133', year: '2020', title: 'Pelaksanaan Bea Meterai', pasal: '2', ayat: '', huruf: '' })}>{tx('PMK, Pasal 2', 'PMK, Pasal 2')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="st-type" label={tx('Type', 'Jenis')} className="sm:col-span-2">
              <Select id="st-type" value={f.type} onChange={set('type')}>
                <option value="">{tx('Choose...', 'Pilih...')}</option>
                {Object.entries(STATUTE_TYPES).map(([k, v]) => <option key={k} value={k}>{v.full} ({v.short})</option>)}
              </Select>
            </Field>
            <Field id="st-number" label={tx('Number', 'Nomor')}>
              <TextInput id="st-number" value={f.number} onChange={set('number')} />
            </Field>
            <Field id="st-year" label={tx('Year', 'Tahun')}>
              <TextInput id="st-year" inputMode="numeric" value={f.year} onChange={set('year')} />
            </Field>
            <Field id="st-title" label={tx('Title (after "tentang")', 'Judul (setelah "tentang")')} className="sm:col-span-2">
              <TextInput id="st-title" value={f.title} onChange={set('title')} />
            </Field>
            <Field id="st-pasal" label="Pasal">
              <TextInput id="st-pasal" value={f.pasal} onChange={set('pasal')} />
            </Field>
            <Field id="st-ayat" label="Ayat">
              <TextInput id="st-ayat" value={f.ayat} onChange={set('ayat')} />
            </Field>
            <Field id="st-huruf" label="Huruf">
              <TextInput id="st-huruf" value={f.huruf} onChange={set('huruf')} />
            </Field>
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            <Section title={tx('Citation', 'Kutipan')}>
              {res.ok ? (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <p className="text-xs text-d-muted">{tx('Full', 'Lengkap')}</p>
                    <p className="flex items-start justify-between gap-2 rounded-d border border-d-border bg-d-raised p-3 text-sm"><span className="min-w-0 break-words">{res.full}</span><CopyBtn value={res.full} /></p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-d-muted">{tx('Short', 'Singkat')}</p>
                    <p className="flex items-start justify-between gap-2 rounded-d border border-d-border bg-d-raised p-3 text-sm"><span className="min-w-0 break-words">{res.short}</span><CopyBtn value={res.short} /></p>
                  </div>
                </div>
              ) : (
                <Notice tone="error">{errorText[res.error]}</Notice>
              )}
            </Section>
            <Notice tone="info">{tx('Copy the title exactly as published in the official text.', 'Salin judul persis seperti tertulis pada teks resmi.')}</Notice>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
