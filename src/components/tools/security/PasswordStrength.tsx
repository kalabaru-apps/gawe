'use client'

/** Password strength and entropy estimate. The password stays in this page: nothing is sent, stored or logged. */
import { useMemo, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Scroll, Column, Field, TextInput, Btn, Chip, Section, Row, Notice } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { analyze, GUESSES_PER_SECOND } from '@/lib/security/strength'

const EXAMPLES = ['password', 'aaaaaaaa', '1234abcd', 'Tr0ub4dor&3xK!pQ9']
const BAR = ['bg-red-600', 'bg-red-500', 'bg-amber-500', 'bg-lime-600', 'bg-emerald-600']

export default function PasswordStrength() {
  const tx = useInlineText()
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  const r = useMemo(() => analyze(pw), [pw])
  const flagText: Record<string, string> = {
    common: tx('In the common-password list', 'Ada di daftar sandi umum'),
    repeats: tx('Repeated characters', 'Karakter berulang'),
    sequence: tx('Counting or keyboard sequence', 'Urutan angka atau baris keyboard'),
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Estimates how strong a password is from its length and character types, and flags common words, repeats and sequences.', 'Memperkirakan kekuatan sandi dari panjang dan jenis karakter, dan menandai kata umum, pengulangan, serta urutan.')}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            `Nothing is sent or stored. The crack time assumes an offline attack on a fast hash at ${(GUESSES_PER_SECOND / 1e9).toFixed(0)} billion guesses per second; real services that slow guessing are far safer. The common list is short, so a miss is not proof of strength.`,
            `Tidak ada yang dikirim atau disimpan. Waktu tebak mengasumsikan serangan offline pada hash cepat dengan ${(GUESSES_PER_SECOND / 1e9).toFixed(0)} miliar tebakan per detik. Daftar sandi umumnya pendek, jadi tidak lolos daftar bukan bukti kuat.`,
          )}
        </p>

        <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
          {EXAMPLES.map((e) => <Chip key={e} on={pw === e} onClick={() => setPw(e)}>{e}</Chip>)}
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6 flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <Field id="pw-input" label={tx('Password', 'Kata sandi')}>
              <div className="flex gap-2">
                <TextInput
                  id="pw-input"
                  type={show ? 'text' : 'password'}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  placeholder={tx('Type a password', 'Ketik kata sandi')}
                  className="flex-1"
                />
                <Btn variant="secondary" aria-label={show ? tx('Hide password', 'Sembunyikan kata sandi') : tx('Show password', 'Tampilkan kata sandi')} aria-pressed={show} onClick={() => setShow((s) => !s)} className="min-h-11 w-11 px-0 sm:min-h-9 sm:w-9">
                  {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                </Btn>
              </div>
            </Field>
            {pw && (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-5 gap-1" role="meter" aria-label={tx('Strength', 'Kekuatan')} aria-valuemin={0} aria-valuemax={4} aria-valuenow={r.score} aria-valuetext={r.label}>
                  {[0, 1, 2, 3, 4].map((i) => <span key={i} className={`h-2 rounded-full ${i <= r.score ? BAR[r.score] : 'bg-d-border'}`} />)}
                </div>
                <p className="text-sm font-medium">{r.label}</p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-5">
            {pw === '' ? (
              <Notice tone="info">{tx('Type a password above to see its estimate.', 'Ketik kata sandi di atas untuk melihat perkiraannya.')}</Notice>
            ) : (
              <>
                <Section title={tx('Estimate', 'Perkiraan')}>
                  <dl className="flex flex-col rounded-d border border-d-border bg-d-raised px-4">
                    <Row label={tx('Length', 'Panjang')} value={String(r.length)} />
                    <Row label={tx('Character pool', 'Jumlah karakter mungkin')} value={String(r.poolSize)} />
                    <Row label={tx('Raw entropy', 'Entropi mentah')} value={`${r.rawBits.toFixed(1)} bits`} mono />
                    <Row label={tx('Entropy after penalties', 'Entropi setelah penalti')} value={`${r.effBits.toFixed(1)} bits`} mono />
                    <Row label={tx('Crack time (average)', 'Waktu tebak (rata-rata)')} value={tx(r.crack.en, r.crack.id)} />
                  </dl>
                  <p className="font-mono text-xs text-d-muted">
                    {r.length} × log2({r.poolSize}) = {r.rawBits.toFixed(1)} bits
                  </p>
                </Section>

                {r.flags.length > 0 && (
                  <Notice tone="error">{r.flags.map((f) => flagText[f] ?? f).join(' · ')}</Notice>
                )}

                <Section title={tx('Suggestions', 'Saran')}>
                  <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
                    {r.suggestions.map((s) => <li key={s.en}>{tx(s.en, s.id)}</li>)}
                  </ul>
                </Section>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
