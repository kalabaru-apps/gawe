'use client'

// Check-digit validator and generator. Inputs stay in component memory only: nothing is stored, logged or sent.
import { useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, Select, Section, Notice, Chip, CopyBtn, Row } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { CHECKERS, generate, type CheckKind, type GenKind } from '@/lib/security/checksums'

const KINDS: { kind: CheckKind; label: string; example: string }[] = [
  { kind: 'luhn', label: 'Luhn (cards, IMEI)', example: '79927398713' },
  { kind: 'iban', label: 'IBAN (mod 97)', example: 'GB82 WEST 1234 5698 7654 32' },
  { kind: 'isbn13', label: 'ISBN-13', example: '978-3-16-148410-0' },
  { kind: 'isbn10', label: 'ISBN-10', example: '0-306-40615-2' },
  { kind: 'ean13', label: 'EAN-13', example: '4006381333931' },
  { kind: 'ean8', label: 'EAN-8', example: '96385074' },
  { kind: 'upca', label: 'UPC-A', example: '036000291452' },
  { kind: 'issn', label: 'ISSN', example: '0378-5955' },
  { kind: 'verhoeff', label: 'Verhoeff', example: '2363' },
  { kind: 'damm', label: 'Damm', example: '5724' },
  { kind: 'vin', label: 'VIN (North America rule)', example: '1M8GDM9AXKP042788' },
  { kind: 'npwp', label: 'NPWP (format only)', example: '01.234.567.8-901.234' },
]
const GENS: { kind: GenKind; label: string; hint: string; example: string }[] = [
  { kind: 'luhn', label: 'Luhn', hint: 'any digits', example: '7992739871' },
  { kind: 'ean13', label: 'EAN-13', hint: '12 digits', example: '400638133393' },
  { kind: 'upca', label: 'UPC-A', hint: '11 digits', example: '03600029145' },
  { kind: 'ean8', label: 'EAN-8', hint: '7 digits', example: '9638507' },
  { kind: 'isbn13', label: 'ISBN-13', hint: '12 digits starting 978 or 979', example: '978316148410' },
  { kind: 'isbn10', label: 'ISBN-10', hint: '9 digits', example: '030640615' },
]

export default function ChecksumValidator({ initialState }: ToolProps) {
  const tx = useInlineText()
  const [kind, setKind] = useState<CheckKind>((initialState?.kind as CheckKind) ?? 'luhn')
  const [value, setValue] = useState('79927398713')
  const [gen, setGen] = useState<GenKind>('luhn')
  const [body, setBody] = useState('7992739871')

  const r = value.trim() ? CHECKERS[kind](value) : null
  const made = body.trim() ? generate(gen, body) : null
  const genInfo = GENS.find((g) => g.kind === gen)!

  const problem: Record<string, string> = {
    empty: tx('Enter a value.', 'Isi nilai.'),
    length: tx('Wrong number of characters for this type.', 'Jumlah karakter tidak sesuai untuk jenis ini.'),
    chars: tx('Contains characters this type does not allow.', 'Berisi karakter yang tidak diizinkan untuk jenis ini.'),
  }

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">{tx('Checks the check digit of a card, IBAN, ISBN, barcode, VIN and similar numbers, shows the working, and can add a check digit.', 'Memeriksa digit pemeriksa pada kartu, IBAN, ISBN, barcode, VIN, dan nomor sejenis, menampilkan langkahnya, dan bisa menambah digit pemeriksa.')}</p>
          <p className="text-xs text-d-muted">{tx('A pass only means the digits are consistent. It does not prove a card, account, product or ID is real, active or yours. Nothing you type is stored or sent.', 'Lolos hanya berarti angkanya konsisten. Tidak membuktikan kartu, rekening, produk, atau ID itu nyata, aktif, atau milik Anda. Apa pun yang Anda ketik tidak disimpan atau dikirim.')}</p>
        </div>

        <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
          {KINDS.slice(0, 5).map((k) => <Chip key={k.kind} on={kind === k.kind && value === k.example} onClick={() => { setKind(k.kind); setValue(k.example) }}>{k.label.split(' (')[0]}</Chip>)}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Validate', 'Validasi')}>
            <Field id="ck-kind" label={tx('Type', 'Jenis')}>
              <Select id="ck-kind" value={kind} onChange={(e) => setKind(e.target.value as CheckKind)}>{KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}</Select>
            </Field>
            <Field id="ck-val" label={tx('Number', 'Nomor')} hint={tx('Spaces and hyphens are ignored.', 'Spasi dan tanda hubung diabaikan.')}>
              <TextInput id="ck-val" mono autoComplete="off" spellCheck={false} value={value} onChange={(e) => setValue(e.target.value)} />
            </Field>
            {r && (r.problem
              ? <Notice tone="error">{problem[r.problem]}{kind === 'iban' && r.problem === 'length' ? ' ' + tx('The checksum is fine, but the length does not match the country.', 'Checksum sesuai, tetapi panjang tidak cocok dengan negara.') : ''}</Notice>
              : r.valid
                ? <Notice tone="ok">{tx('Check digit is consistent.', 'Digit pemeriksa konsisten.')}</Notice>
                : <Notice tone="error">{tx('Check digit does not match. A typo is likely.', 'Digit pemeriksa tidak cocok. Kemungkinan salah ketik.')}</Notice>)}
            {r && r.expected !== undefined && !r.valid && !r.problem && <dl><Row label={tx('Expected check digit', 'Digit pemeriksa seharusnya')} value={r.expected} mono /></dl>}
            {kind === 'npwp' && <p className="text-xs text-d-muted">{tx('NPWP is checked for length and digits only, because this tool does not apply a check-digit rule to it.', 'NPWP hanya diperiksa panjang dan angkanya, karena alat ini tidak menerapkan aturan digit pemeriksa padanya.')}</p>}
            {kind === 'vin' && <p className="text-xs text-d-muted">{tx('The VIN check digit (position 9) is required in North America; other regions often do not use it, so a mismatch there may be normal.', 'Digit pemeriksa VIN (posisi 9) wajib di Amerika Utara; wilayah lain sering tidak memakainya, sehingga ketidakcocokan di sana bisa wajar.')}</p>}
          </Section>

          <Section title={tx('Working', 'Langkah hitung')}>
            {r && r.steps.length > 0
              ? <ol className="max-h-96 list-decimal overflow-auto rounded-d border border-d-border bg-d-raised py-2 pl-8 pr-3 font-mono text-[13px]">{r.steps.map((s, i) => <li key={i} className="break-all">{s}</li>)}</ol>
              : <p className="text-sm text-d-muted">{tx('Steps appear here once the value has the right shape.', 'Langkah muncul di sini setelah nilai berbentuk benar.')}</p>}
          </Section>
        </div>

        <Section title={tx('Add a check digit', 'Tambah digit pemeriksa')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="ck-gen" label={tx('Type', 'Jenis')} hint={genInfo.hint}>
              <Select id="ck-gen" value={gen} onChange={(e) => { const g = GENS.find((x) => x.kind === e.target.value)!; setGen(g.kind); setBody(g.example) }}>{GENS.map((g) => <option key={g.kind} value={g.kind}>{g.label}</option>)}</Select>
            </Field>
            <Field id="ck-body" label={tx('Number without the check digit', 'Nomor tanpa digit pemeriksa')}>
              <TextInput id="ck-body" mono autoComplete="off" spellCheck={false} value={body} onChange={(e) => setBody(e.target.value)} />
            </Field>
          </div>
          {body.trim() && (made
            ? <div className="flex flex-wrap items-center gap-3"><code className="rounded-d border border-d-border bg-d-raised px-3 py-2 font-mono text-sm">{made}</code><CopyBtn value={made} label={tx('Copy', 'Salin')} /></div>
            : <Notice tone="error">{tx('Wrong length or characters for this type.', 'Panjang atau karakter tidak sesuai untuk jenis ini.')}</Notice>)}
          <p className="text-xs text-d-muted">{tx('Made-up numbers pass the check but identify nothing. Do not use generated numbers as real card or ID numbers.', 'Nomor karangan lolos pemeriksaan tetapi tidak mengidentifikasi apa pun. Jangan pakai nomor hasil buatan sebagai nomor kartu atau ID asli.')}</p>
        </Section>
      </Column>
    </Scroll>
  )
}
