'use client'

// Indonesian plate region decoder. Reads the area code only; never looks up owners.
import { useEffect, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Section, Row, Notice, Chip } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { useInlineText } from '@/lib/i18n/inline'
import { plateCodes } from '@/data/plate-codes'
import { formatPlate, lookup, parsePlate, plateError, searchRegion, type PlateError } from '@/lib/lifestyle/plate'

const TABLE = plateCodes.values.codes
const EXAMPLES = ['B 1234 XYZ', 'AB 12 C', 'DK 777 AB', 'D 4321 ZA']

export default function PlateDecoder({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [plate, setPlate] = useState(() => (typeof initialState?.plate === 'string' ? initialState.plate : EXAMPLES[0]))
  const [q, setQ] = useState('')
  const parsed = parsePlate(plate)
  const perr = plateError(plate)
  const errText: Record<PlateError, string> = {
    'no-digits': tx('No digits found. A plate needs 1-4 digits after the area letters.', 'Tidak ada angka. Pelat butuh 1-4 angka setelah huruf area.'),
    zero: tx('The number cannot be 0. Use 1-4 digits, e.g. B 1234 XYZ.', 'Nomor tidak boleh 0. Pakai 1-4 angka, mis. B 1234 XYZ.'),
    'too-many-digits': tx('Too many digits. A plate has at most 4.', 'Terlalu banyak angka. Pelat maksimal 4 angka.'),
    'bad-suffix': tx('Too many suffix letters. A plate has at most 3.', 'Huruf belakang terlalu banyak. Pelat maksimal 3 huruf.'),
    shape: tx('Unknown shape. Expected 1-2 letters, 1-4 digits, then 0-3 letters, e.g. B 1234 XYZ.', 'Bentuk tidak dikenal. Diharapkan 1-2 huruf, 1-4 angka, lalu 0-3 huruf, mis. B 1234 XYZ.'),
  }
  const hit = parsed ? lookup(parsed.area, TABLE) : null
  const found = searchRegion(q, TABLE)
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  // Only the area code goes to history, never the full plate number.
  useEffect(() => { emit.current({}, { area: parsed?.area ?? '' }) }, [parsed?.area])

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Read the format of an Indonesian plate and find the region of the area code. It never looks up owners or vehicles, and it does not check that a plate exists.',
            'Baca format pelat nomor Indonesia dan cari wilayah dari kode areanya. Tidak pernah mencari pemilik atau kendaraan, dan tidak memeriksa apakah pelat itu ada.')}
        </p>
        <Notice tone="info">{tx('The code table is incomplete and was drafted from memory, so check it against an official source. The region shows where the vehicle was first registered, not where it is now.',
          'Tabel kode belum lengkap dan disusun dari ingatan, jadi periksa dengan sumber resmi. Wilayah menunjukkan tempat kendaraan pertama didaftarkan, bukan lokasinya sekarang.')}</Notice>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            <Field id="pl-in" label={tx('Plate number', 'Nomor pelat')} hint={tx('Format: 1-2 letters, 1-4 digits, 0-3 letters', 'Format: 1-2 huruf, 1-4 angka, 0-3 huruf')} error={perr ? errText[perr] : undefined}>
              <TextInput id="pl-in" mono value={plate} onChange={(e) => setPlate(e.target.value)} autoComplete="off" spellCheck={false} />
            </Field>
            <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Examples', 'Contoh')}>
              {EXAMPLES.map((x) => <Chip key={x} on={plate === x} onClick={() => setPlate(x)}>{x}</Chip>)}
            </div>
          </div>
          <Section title={tx('Result', 'Hasil')}>
            {parsed ? (
              <div className="flex flex-col gap-1">
                <Row label={tx('Plate', 'Pelat')} value={formatPlate(parsed)} mono copy />
                <Row label={tx('Area code', 'Kode area')} value={parsed.area} mono />
                <Row label={tx('Region', 'Wilayah')} value={hit ? hit.region : tx('Not in this incomplete table', 'Tidak ada di tabel yang belum lengkap ini')} />
                <Row label={tx('Number', 'Nomor')} value={parsed.number} mono />
                <Row label={tx('Suffix letters', 'Huruf belakang')} value={parsed.suffix || '-'} mono />
                <p className="mt-2 text-xs text-d-muted">{tx('Suffix letters are a registration series. This tool does not decode them.', 'Huruf belakang adalah seri registrasi. Alat ini tidak menafsirkannya.')}</p>
              </div>
            ) : perr ? <p className="text-sm text-red-700 dark:text-red-300">{errText[perr]}</p> : <p className="text-sm text-d-muted">{tx('Enter a plate to see its parts.', 'Masukkan pelat untuk melihat bagiannya.')}</p>}
          </Section>
        </div>

        <Section title={tx('Find a code by region', 'Cari kode menurut wilayah')}>
          <Field id="pl-q" label={tx('Region name or code', 'Nama wilayah atau kode')}><TextInput id="pl-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('e.g. Bali, Lampung', 'mis. Bali, Lampung')} /></Field>
          {q.trim() && (found.length
            ? <ul className="mt-3 grid gap-1 sm:grid-cols-2">{found.map((c) => <li key={c.code} className="text-sm"><span className="mr-2 font-mono font-semibold">{c.code}</span>{c.region}</li>)}</ul>
            : <p className="mt-3 text-sm text-d-muted">{tx('No match in this incomplete table.', 'Tidak ada yang cocok di tabel yang belum lengkap ini.')}</p>)}
        </Section>

        <Section title={tx('Plate colours (common types)', 'Warna pelat (jenis umum)')}>
          <ul className="list-disc pl-5 text-sm">
            <li>{tx('White text on black: private vehicles.', 'Tulisan putih di dasar hitam: kendaraan pribadi.')}</li>
            <li>{tx('Black text on yellow: commercial or public transport.', 'Tulisan hitam di dasar kuning: angkutan umum atau komersial.')}</li>
            <li>{tx('White text on red: government vehicles.', 'Tulisan putih di dasar merah: kendaraan pemerintah.')}</li>
          </ul>
          <p className="mt-2 text-xs text-d-muted">{tx('Diplomatic, military and police plates follow other formats and are not covered. Rules can change.', 'Pelat diplomatik, militer, dan polisi memakai format lain dan tidak dibahas. Aturan dapat berubah.')}</p>
        </Section>
        <DataStamp data={plateCodes} />
      </Column>
    </Scroll>
  )
}
