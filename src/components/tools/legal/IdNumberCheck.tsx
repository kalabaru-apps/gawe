'use client'

import { useMemo, useState } from 'react'
import { Scroll, Column, Field, TextInput, Chip, Notice, Row, Section } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { parseNik, parseNpwp, type NikErr } from '@/lib/legal/nik'
import { wilayahIndonesia, type Province } from '@/data/wilayah-indonesia'
import { DataStamp } from '@/components/domain/DataStamp'
import type { DataFile } from '@/lib/data'

// Kemendagri region codes bundled with the app (38 provinces, see the data stamp).
const REGIONS: Province[] = wilayahIndonesia.values
const TODAY_YEAR = new Date().getUTCFullYear()

function regionName(regencyCode: string): string | null {
  const prov = REGIONS.find((p) => p.provinceCode === regencyCode.slice(0, 2))
  if (!prov) return null
  const kab = prov.kabkota.find((k) => k.code === regencyCode.slice(2, 4))
  return kab ? `${prov.provinceName} · ${kab.name}` : prov.provinceName
}

export default function IdNumberCheck() {
  const tx = useInlineText()
  const [nik, setNik] = useState('3171020505900001')
  const [npwp, setNpwp] = useState('')

  const nikRes = useMemo(() => (nik.trim() ? parseNik(nik, TODAY_YEAR) : null), [nik])
  const npwpRes = useMemo(() => (npwp.trim() ? parseNpwp(npwp) : null), [npwp])

  const nikErr: Record<NikErr, string> = {
    length: tx('NIK must have 16 digits.', 'NIK harus 16 digit.'),
    digits: tx('NIK must contain digits only.', 'NIK hanya boleh berisi angka.'),
    day: tx('Day part must be 01-31 (men) or 41-71 (women).', 'Bagian tanggal harus 01-31 (laki-laki) atau 41-71 (perempuan).'),
    month: tx('Month part must be 01-12.', 'Bagian bulan harus 01-12.'),
    date: tx('That day does not exist in that month.', 'Tanggal itu tidak ada pada bulan tersebut.'),
    serial: tx('Serial part cannot be 0000.', 'Nomor urut tidak boleh 0000.'),
  }

  return (
    <Scroll>
      <Column width="lg">
        <div className="space-y-1">
          <p className="text-sm text-d-ink">
            {tx('Checks the structure of a NIK (16 digits) and an NPWP (15 or 16 digits), and reads the region, birth date and gender codes from the NIK.', 'Memeriksa struktur NIK (16 digit) dan NPWP (15 atau 16 digit), lalu membaca kode wilayah, tanggal lahir dan jenis kelamin dari NIK.')}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not look up or verify the number with any government system.', 'Tidak mencocokkan atau memverifikasi nomor ke sistem pemerintah mana pun.')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => setNik('3171020505900001')}>{tx('NIK, male example', 'Contoh NIK laki-laki')}</Chip>
          <Chip on={false} onClick={() => setNik('3171024505900002')}>{tx('NIK, female example', 'Contoh NIK perempuan')}</Chip>
          <Chip on={false} onClick={() => setNpwp('12.345.678.9-012.345')}>{tx('NPWP 15 digits', 'NPWP 15 digit')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="space-y-4">
            <Field id="nik-input" label="NIK" hint={tx('16 digits. Stored only in this page, never saved.', '16 digit. Hanya di halaman ini, tidak disimpan.')} error={nikRes && !nikRes.ok ? nikErr[nikRes.error] : undefined}>
              <TextInput id="nik-input" mono inputMode="numeric" autoComplete="off" value={nik} onChange={(e) => setNik(e.target.value)} />
            </Field>
            <Field id="npwp-input" label="NPWP" hint={tx('Optional. 15 or 16 digits, dots and dashes allowed.', 'Opsional. 15 atau 16 digit, titik dan strip boleh.')} error={npwpRes && !npwpRes.ok ? (npwpRes.error === 'length' ? tx('NPWP must have 15 or 16 digits.', 'NPWP harus 15 atau 16 digit.') : tx('NPWP must contain digits only.', 'NPWP hanya boleh berisi angka.')) : undefined}>
              <TextInput id="npwp-input" mono autoComplete="off" value={npwp} onChange={(e) => setNpwp(e.target.value)} />
            </Field>
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            {nikRes?.ok && (
              <Section title={tx('From the NIK', 'Dari NIK')}>
                <dl>
                  <Row label={tx('Province + regency', 'Provinsi + kab/kota')} value={`${nikRes.regencyCode} · ${regionName(nikRes.regencyCode) ?? tx('not in bundled list', 'tidak ada di daftar')}`} copy />
                  <Row label={tx('District code', 'Kode kecamatan')} value={nikRes.districtCode} mono copy />
                  <Row label={tx('Birth date', 'Tanggal lahir')} value={nikRes.birthDate} mono />
                  <Row label={tx('Gender', 'Jenis kelamin')} value={nikRes.gender === 'female' ? tx('Female', 'Perempuan') : tx('Male', 'Laki-laki')} />
                  <Row label={tx('Serial', 'Nomor urut')} value={nikRes.serial} mono />
                </dl>
                <p className="text-xs text-d-muted">{tx('Two-digit years use the current year as the pivot. The district name is not in the bundled list.', 'Tahun dua digit memakai tahun berjalan sebagai batas. Nama kecamatan tidak ada di daftar bawaan.')}</p>
              </Section>
            )}
            {npwpRes?.ok && (
              <Section title="NPWP">
                <dl>
                  <Row label={tx('Format', 'Format')} value={npwpRes.kind === 'npwp15' ? tx('15 digits (old format)', '15 digit (format lama)') : tx('16 digits (NIK-based)', '16 digit (berbasis NIK)')} />
                  <Row label={tx('Formatted', 'Ditulis')} value={npwpRes.formatted} mono copy />
                </dl>
              </Section>
            )}
            {!nikRes && !npwpRes && <Notice>{tx('Enter a NIK or NPWP, or use an example.', 'Masukkan NIK atau NPWP, atau pakai contoh.')}</Notice>}
            <DataStamp data={wilayahIndonesia as unknown as DataFile<unknown>} />
            <Notice tone="info">{tx('Guide, not legal advice. Format checks do not prove that a number is registered.', 'Panduan, bukan nasihat hukum. Cek format tidak membuktikan nomor terdaftar.')}</Notice>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
