'use client'

// Bulk Validator: check a column of emails, phones, IBANs, NIKs or NPWPs. Format and checksum only, nothing is looked up.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextArea, Select, Section, Btn, Chip, Notice, Stat, CopyBtn, Seg } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { checkValue, type Reason, type ValueType } from '@/lib/data/validate'
import { toCsv } from '@/lib/data/table'
import { data as ibanData } from '@/data/iban-lengths'

type Filter = 'all' | 'valid' | 'invalid'
const TYPES: (ValueType | 'auto')[] = ['auto', 'email', 'phone', 'iban', 'nik', 'npwp']
const SAMPLE = [
  'ana@contoh.id',
  '0812-3456-7890',
  '+62 812 3456 7890',
  'GB82 WEST 1234 5698 7654 32',
  'GB82WEST12345698765433',
  '3171011203850001',
  '01.234.567.8-901.234',
  'bukan-email',
].join('\n')

export default function BulkValidator({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [year] = useState(() => new Date().getFullYear())
  const [text, setText] = useState(SAMPLE)
  const [type, setType] = useState<ValueType | 'auto'>(TYPES.includes(initialState?.type as ValueType | 'auto') ? (initialState!.type as ValueType | 'auto') : 'auto')
  const [filter, setFilter] = useState<Filter>('all')

  const values = useMemo(() => text.split(/\r?\n/).map((s) => s.trim()).filter((s) => s !== ''), [text])
  const results = useMemo(() => values.map((v) => checkValue(v, type, year)), [values, type, year])
  const validCount = results.filter((r) => r.valid).length
  const shown = results.map((r, i) => ({ r, v: values[i], i })).filter(({ r }) => filter === 'all' || (filter === 'valid') === r.valid)

  const reasonText = (r: Reason): string => ({
    ok: tx('Valid', 'Valid'),
    empty: tx('Empty', 'Kosong'),
    unknown: tx('Type not recognised. Choose a type.', 'Jenis tidak dikenali. Pilih jenisnya.'),
    email: tx('Not an email address (check @, domain and dot)', 'Bukan alamat email (periksa @, domain, dan titik)'),
    phoneDigits: tx('Phone has letters or stray symbols', 'Nomor berisi huruf atau simbol lain'),
    phonePrefix: tx('Must start with 08, +62 or 62. Landlines are not checked.', 'Harus diawali 08, +62, atau 62. Telepon rumah tidak diperiksa.'),
    phoneLength: tx('Mobile number has the wrong length', 'Panjang nomor seluler tidak sesuai'),
    ibanChars: tx('Needs 2 letters, 2 digits, then up to 30 letters or digits', 'Perlu 2 huruf, 2 angka, lalu sampai 30 huruf atau angka'),
    ibanLength: tx('Wrong length for this country', 'Panjang tidak sesuai untuk negara ini'),
    ibanChecksum: tx('Checksum (mod 97) fails. A typo is likely.', 'Checksum (mod 97) gagal. Kemungkinan ada salah ketik.'),
    nikLength: tx('NIK must be 16 digits', 'NIK harus 16 digit'),
    nikDigits: tx('NIK must contain digits only', 'NIK hanya boleh berisi angka'),
    nikDay: tx('Day part is out of range', 'Bagian tanggal di luar rentang'),
    nikMonth: tx('Month part is out of range', 'Bagian bulan di luar rentang'),
    nikDate: tx('Day does not exist in that month', 'Tanggal tidak ada di bulan tersebut'),
    nikSerial: tx('Serial 0000 is not used', 'Nomor urut 0000 tidak dipakai'),
    npwpLength: tx('NPWP must be 15 or 16 digits', 'NPWP harus 15 atau 16 digit'),
    npwpDigits: tx('NPWP must contain digits only', 'NPWP hanya boleh berisi angka'),
  })[r]

  const typeLabel = (t: ValueType | null) => ({
    email: tx('Email', 'Email'), phone: tx('Phone (ID mobile)', 'Telepon (seluler ID)'), iban: 'IBAN', nik: 'NIK', npwp: 'NPWP',
  } as Record<ValueType, string>)[t ?? 'email'] ?? '-'

  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => {
    emit.current({ type }, { checked: values.length, valid: validCount })
  }, [type, values.length, validCount])

  const csv = toCsv({
    header: ['input', 'type', 'valid', 'normalized', 'reason', 'detail'],
    rows: results.map((r, i) => [values[i], r.type ?? '', r.valid ? 'yes' : 'no', r.normalized, r.reason, r.detail]),
  })
  const download = () => downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), 'validation-report.csv')
  const validList = results.filter((r) => r.valid).map((r) => r.normalized).join('\n')

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Checks a list of emails, Indonesian mobile numbers, IBANs, NIKs and NPWPs and says why each bad one fails.',
              'Memeriksa daftar email, nomor seluler Indonesia, IBAN, NIK, dan NPWP, dan menjelaskan alasan setiap yang gagal.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Format and checksum only. It does not confirm that a person, bank account or NPWP is real or registered.',
              'Hanya format dan checksum. Tidak memastikan orang, rekening, atau NPWP itu nyata atau terdaftar.',
            )}
          </p>
        </div>

        <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
          <Chip on={text === SAMPLE} onClick={() => { setText(SAMPLE); setType('auto') }}>{tx('Mixed list', 'Daftar campuran')}</Chip>
          <Chip on={false} onClick={() => { setText('GB82 WEST 1234 5698 7654 32\nDE89370400440532013000\nGB82WEST12345698765433'); setType('iban') }}>{tx('IBAN checks', 'Cek IBAN')}</Chip>
          <Chip on={false} onClick={() => { setText('0812-3456-7890\n+62 812 3456 7890\n021-5555-1234\n+62 8'); setType('phone') }}>{tx('Indonesian phones', 'Nomor telepon Indonesia')}</Chip>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <Section title={tx('Values', 'Nilai')}>
            <FilePicker accept=".txt,.csv,text/plain,text/csv" label={tx('Load a list (one value per line)', 'Muat daftar (satu nilai per baris)')} onFiles={(f) => { f[0].text().then(setText) }} />
            <Field id="bv-text" label={tx('One value per line', 'Satu nilai per baris')} hint={tx('Paste one column from a spreadsheet.', 'Tempel satu kolom dari spreadsheet.')}>
              <TextArea id="bv-text" mono rows={9} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
            </Field>
            <Field id="bv-type" label={tx('Type', 'Jenis')} hint={tx('Auto looks at the shape of each value.', 'Auto menebak dari bentuk setiap nilai.')}>
              <Select id="bv-type" value={type} onChange={(e) => setType(e.target.value as ValueType | 'auto')}>
                <option value="auto">{tx('Auto-detect', 'Deteksi otomatis')}</option>
                <option value="email">Email</option>
                <option value="phone">{tx('Phone (Indonesian mobile)', 'Telepon (seluler Indonesia)')}</option>
                <option value="iban">IBAN</option>
                <option value="nik">NIK (16 digits)</option>
                <option value="npwp">NPWP (15 or 16 digits)</option>
              </Select>
            </Field>
            <DataStamp data={ibanData} />
          </Section>

          <Section title={tx('Result', 'Hasil')} actions={
            <div className="flex gap-2">
              <CopyBtn value={validList} label={tx('Copy valid', 'Salin yang valid')} />
              <Btn size="sm" variant="primary" onClick={download} disabled={results.length === 0}><Download className="h-3.5 w-3.5" aria-hidden />{tx('Report CSV', 'Laporan CSV')}</Btn>
            </div>
          }>
            <div className="grid grid-cols-3 gap-4">
              <Stat label={tx('Checked', 'Diperiksa')} value={results.length} />
              <Stat label={tx('Valid', 'Valid')} value={validCount} />
              <Stat label={tx('Invalid', 'Tidak valid')} value={results.length - validCount} />
            </div>
            <Seg
              label={tx('Show', 'Tampilkan')}
              value={filter}
              onChange={setFilter}
              options={[{ value: 'all', label: tx('All', 'Semua') }, { value: 'valid', label: tx('Valid', 'Valid') }, { value: 'invalid', label: tx('Invalid', 'Tidak valid') }]}
            />
            {results.length === 0 ? (
              <Notice tone="info">{tx('Add at least one value on the left.', 'Tambahkan minimal satu nilai di kiri.')}</Notice>
            ) : (
              <div className="overflow-x-auto rounded-d border border-d-border">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-d-raised">
                    <tr>
                      <th scope="col" className="border-b border-d-border px-2 py-1.5">#</th>
                      <th scope="col" className="border-b border-d-border px-2 py-1.5">{tx('Value', 'Nilai')}</th>
                      <th scope="col" className="border-b border-d-border px-2 py-1.5">{tx('Type', 'Jenis')}</th>
                      <th scope="col" className="border-b border-d-border px-2 py-1.5">{tx('Result', 'Hasil')}</th>
                      <th scope="col" className="border-b border-d-border px-2 py-1.5">{tx('Normalized', 'Dinormalkan')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map(({ r, v, i }) => (
                      <tr key={i} className="border-b border-d-border/60 align-top last:border-b-0">
                        <td className="px-2 py-1.5 text-d-muted">{i + 1}</td>
                        <td className="max-w-40 break-all px-2 py-1.5 font-mono">{v}</td>
                        <td className="whitespace-nowrap px-2 py-1.5">{typeLabel(r.type)}</td>
                        <td className="px-2 py-1.5">
                          <span className={r.valid ? 'font-semibold text-emerald-700 dark:text-emerald-300' : 'font-semibold text-red-700 dark:text-red-300'}>
                            {r.valid ? tx('Valid', 'Valid') : tx('Invalid', 'Tidak valid')}
                          </span>
                          {!r.valid || r.detail ? <span className="block text-d-muted">{r.valid ? r.detail : reasonText(r.reason)}</span> : null}
                        </td>
                        <td className="max-w-40 break-all px-2 py-1.5 font-mono">{r.valid ? r.normalized : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {shown.length === 0 && results.length > 0 && <p className="text-xs text-d-muted">{tx('Nothing in this filter.', 'Tidak ada di filter ini.')}</p>}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
