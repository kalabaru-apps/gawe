'use client'

/** Generates a batch of random promo codes with crypto.getRandomValues. Unique in the batch, look-alike characters left out. */
import { useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { Scroll, Column, Field, TextInput, Btn, CopyBtn, Notice, Section } from '@/components/domain/kit'
import { makeCodes, CODE_CHARSET } from '@/lib/marketing/promo'

// Fixed-seed filler so the example is identical on server and client (no hydration mismatch).
function seeded(seed: number) {
  let s = seed >>> 0
  return (a: Uint32Array) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; a[0] = s }
}

export default function PromoCodes(_: ToolProps) {
  const tx = useInlineText()
  const [count, setCount] = useState('6')
  const [prefix, setPrefix] = useState('GAWE')
  const [length, setLength] = useState('6')
  const [codes, setCodes] = useState<string[]>(() => makeCodes({ count: 6, prefix: 'GAWE', length: 6, fill: seeded(20261225) }).codes)
  const [note, setNote] = useState('')

  const generate = () => {
    const r = makeCodes({ count: Number(count), prefix, length: Number(length) })
    setCodes(r.codes)
    setNote(r.complete ? '' : tx('The code space is too small for that many unique codes. Use a longer length.', 'Ruang kode terlalu kecil untuk jumlah unik itu. Gunakan panjang yang lebih besar.'))
  }
  const txt = codes.join('\n')

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-lg font-semibold">{tx('Promo code and voucher batch', 'Batch kode promo dan voucher')}</h1>
          <p className="text-sm text-d-muted">{tx('Makes a list of random codes with an optional prefix, all unique in the batch.', 'Membuat daftar kode acak dengan awalan opsional, semuanya unik dalam satu batch.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not redeem or track codes. Store the list in your own system; this page keeps nothing.', 'Tidak menukar atau melacak kode. Simpan daftar di sistem Anda; halaman ini tidak menyimpan apa pun.')}</p>
        </header>

        <Section title={tx('Batch settings', 'Pengaturan batch')}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={tx('How many codes', 'Jumlah kode')} id="pc-count" hint={tx('1 to 5000', '1 sampai 5000')}>
              <TextInput id="pc-count" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} className="h-11 sm:h-9" />
            </Field>
            <Field label={tx('Prefix (optional)', 'Awalan (opsional)')} id="pc-prefix" hint={tx('Letters and digits only', 'Huruf dan angka saja')}>
              <TextInput id="pc-prefix" value={prefix} onChange={(e) => setPrefix(e.target.value)} className="h-11 sm:h-9" />
            </Field>
            <Field label={tx('Length after prefix', 'Panjang setelah awalan')} id="pc-length" hint={tx('4 to 24', '4 sampai 24')}>
              <TextInput id="pc-length" inputMode="numeric" value={length} onChange={(e) => setLength(e.target.value)} className="h-11 sm:h-9" />
            </Field>
          </div>
          <Btn variant="primary" size="lg" onClick={generate} className="self-start">
            <RefreshCw className="h-4 w-4" aria-hidden />{tx('Generate batch', 'Buat batch')}
          </Btn>
          {note && <Notice tone="error">{note}</Notice>}
        </Section>

        <Section title={`${tx('Codes', 'Kode')} (${codes.length})`} actions={
          <div className="flex gap-2">
            <CopyBtn value={txt} label={tx('Copy all', 'Salin semua')} />
            <Btn size="sm" disabled={codes.length === 0} onClick={() => downloadBlob(new Blob(['\uFEFFcode\r\n' + codes.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' }), 'kode-promo.csv')}>
              <Download className="h-3.5 w-3.5" aria-hidden />CSV
            </Btn>
          </div>
        }>
          <ol className="grid grid-cols-1 gap-1 rounded-d border border-d-border bg-d-raised p-3 font-mono text-sm sm:grid-cols-2">
            {codes.map((c, i) => <li key={c} className="break-all"><span className="text-d-muted">{i + 1}. </span>{c}</li>)}
          </ol>
          <p className="text-xs text-d-muted">{tx(`Alphabet: ${CODE_CHARSET}. Excludes 0, O, 1, I and L.`, `Huruf dan angka: ${CODE_CHARSET}. Tidak memakai 0, O, 1, I, dan L.`)}</p>
        </Section>
      </Column>
    </Scroll>
  )
}
