'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Select, Switch, Section, Notice, Chip, Btn, CopyBtn } from '@/components/domain/kit'
import { downloadBlob } from '@/lib/image/util'
import { CATEGORIES, extract, type Category, type SortMode } from '@/lib/text/extract'

const SAMPLE_ID = 'Halo, hubungi budi@contoh.co.id atau +62 812-3456-7890 (kantor 021-5551234). Rapat 17 Agustus 2025 atau 2025-08-18. Biaya Rp 1.250.000, tambahan 1.5 juta. Info: https://contoh.co.id/info #promo @gawe_app. Server 192.168.1.10.'
const SAMPLE_EN = 'Contact ann@example.com or call +1 415 555 0132. Meeting on March 3, 2025 (03/04/2025). Budget $1,200.50 for the launch, see https://example.com/plan. Follow @example and tag #launch. Host 10.0.0.5.'
const SAMPLE_NIK = 'Data pelamar (contoh palsu): NIK 3174012345678901, telepon 0812 3456 7890, email lamaran@contoh.id.'

const LABEL: Record<Category, [string, string]> = {
  emails: ['Emails', 'Email'], urls: ['URLs', 'URL'], phones: ['Phone numbers', 'Nomor telepon'], dates: ['Dates', 'Tanggal'],
  money: ['Money amounts', 'Jumlah uang'], hashtags: ['Hashtags', 'Tagar'], mentions: ['@mentions', '@sebutan'], ips: ['IP addresses', 'Alamat IP'],
  niks: ['16-digit numbers (NIK-shaped)', 'Angka 16 digit (berbentuk NIK)'],
}

export default function TextExtractor({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE_ID)
  const saved = Array.isArray(initialState?.on) ? (initialState.on as string[]).filter((c): c is Category => (CATEGORIES as string[]).includes(c)) : null
  const [on, setOn] = useState<Set<Category>>(new Set(saved ?? CATEGORIES.filter((c) => c !== 'niks')))
  const [dedupe, setDedupe] = useState(initialState?.dedupe !== false)
  const [sort, setSort] = useState<SortMode>(initialState?.sort === 'az' || initialState?.sort === 'za' ? initialState.sort : 'order')

  const results = useMemo(() => {
    const o = { dedupe, sort }
    const m = {} as Record<Category, string[]>
    for (const c of CATEGORIES) m[c] = on.has(c) ? extract(text, c, o) : []
    return m
  }, [text, on, dedupe, sort])

  const total = CATEGORIES.reduce((a, c) => a + results[c].length, 0)

  useEffect(() => {
    if (total > 0) onOutput({ on: [...on], dedupe, sort }, { total })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, dedupe, sort, total])

  const toggle = (c: Category) => setOn((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n })
  const sampleChip = (label: string, t: string, nik = false) => (
    <Chip on={text === t} onClick={() => { setText(t); if (nik) setOn((s) => new Set(s).add('niks')) }}>{label}</Chip>
  )

  return (
    <Scroll>
      <Column width="xl">
        <header>
          <h1 className="font-serif text-3xl font-semibold">{tx('Text Extractor', 'Pengekstrak Teks')}</h1>
          <p className="mt-1 text-sm text-d-muted">
            {tx('Pulls emails, links, phone numbers, dates, amounts, tags and IP addresses out of pasted text, on your device. Pattern based: it can miss odd formats or catch look-alikes, so check the list.',
              'Mengambil email, tautan, nomor telepon, tanggal, jumlah uang, tagar, dan alamat IP dari teks yang ditempel, di perangkat Anda. Berbasis pola: bisa terlewat atau salah tangkap, jadi periksa hasilnya.')}
          </p>
        </header>

        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
              <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}</span>
              {sampleChip(tx('Indonesian', 'Indonesia'), SAMPLE_ID)}
              {sampleChip(tx('English', 'Inggris'), SAMPLE_EN)}
              {sampleChip(tx('With NIK-shaped number', 'Dengan angka berbentuk NIK'), SAMPLE_NIK, true)}
            </div>
            <Field id="te-text" label={tx('Text', 'Teks')}>
              <TextArea id="te-text" value={text} onChange={(e) => setText(e.target.value)} className="min-h-[14rem]" spellCheck={false} />
            </Field>
            <Section title={tx('What to find', 'Yang dicari')}>
              <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Categories', 'Kategori')}>
                {CATEGORIES.map((c) => (
                  <Chip key={c} on={on.has(c)} onClick={() => toggle(c)}>{tx(LABEL[c][0], LABEL[c][1])}{on.has(c) ? ` (${results[c].length})` : ''}</Chip>
                ))}
              </div>
            </Section>
            {on.has('niks') && (
              <Notice tone="error">
                {tx('16-digit numbers can be national ID (NIK) numbers, which are personal data. Matching only checks the length, not whether it is a real NIK. Handle the list with care.',
                  'Angka 16 digit bisa berupa NIK, yaitu data pribadi. Pencocokan hanya memeriksa panjang, bukan keaslian NIK. Perlakukan daftar ini dengan hati-hati.')}
              </Notice>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-end pb-2"><Switch checked={dedupe} onChange={setDedupe} label={tx('Remove duplicates', 'Hapus duplikat')} /></div>
              <Field id="te-sort" label={tx('Sort', 'Urutan')}>
                <Select id="te-sort" value={sort} onChange={(e) => setSort(e.target.value as SortMode)}>
                  <option value="order">{tx('As found', 'Sesuai kemunculan')}</option>
                  <option value="az">A-Z</option>
                  <option value="za">Z-A</option>
                </Select>
              </Field>
            </div>
          </div>

          <div className="flex flex-col gap-6" aria-live="polite">
            {on.size === 0 ? (
              <Notice tone="info">{tx('Turn on at least one category.', 'Aktifkan minimal satu kategori.')}</Notice>
            ) : total === 0 ? (
              <Notice tone="info">{tx('Nothing found in this text for the chosen categories.', 'Tidak ada yang ditemukan di teks ini untuk kategori terpilih.')}</Notice>
            ) : (
              CATEGORIES.filter((c) => on.has(c) && results[c].length > 0).map((c) => {
                const joined = results[c].join('\n')
                return (
                  <Section
                    key={c}
                    title={`${tx(LABEL[c][0], LABEL[c][1])} (${results[c].length})`}
                    actions={
                      <span className="flex gap-2">
                        <CopyBtn value={joined} label={tx('Copy', 'Salin')} />
                        <Btn size="sm" onClick={() => downloadBlob(new Blob([joined], { type: 'text/plain' }), `${c}.txt`)}>{tx('Download', 'Unduh')}</Btn>
                      </span>
                    }
                  >
                    <ul className="max-h-60 overflow-auto rounded-d border border-d-border bg-d-raised p-2 font-mono text-[13px]">
                      {results[c].map((v, i) => <li key={i} className="break-all py-0.5">{v}</li>)}
                    </ul>
                  </Section>
                )
              })
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
