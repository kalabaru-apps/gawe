'use client'

/** Shamir M-of-N secret sharing for short text secrets. Splitting and rebuilding run in this page; shares are never saved. */
import { useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Field, TextArea, TextInput, Seg, Btn, CopyBtn, Notice, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { splitText, combineText } from '@/lib/security/shamir'

const SAMPLE_SECRET = 'Contoh rahasia: kata sandi cadangan brankas'

export default function Shamir({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [mode, setMode] = useState<'split' | 'combine'>(initialState?.mode === 'combine' ? 'combine' : 'split')
  const [secret, setSecret] = useState(SAMPLE_SECRET)
  const [m, setM] = useState(String(initialState?.m ?? 3))
  const [n, setN] = useState(String(initialState?.n ?? 5))
  const [shares, setShares] = useState<string[] | null>(null)
  const [pasted, setPasted] = useState('')
  const [rebuilt, setRebuilt] = useState<{ text: string; have: number; need: number } | null>(null)
  const [error, setError] = useState('')

  const switchMode = (next: 'split' | 'combine') => { setMode(next); setError('') }

  function split() {
    setError('')
    setShares(null)
    try {
      const lines = splitText(secret, Number(m), Number(n))
      setShares(lines)
      onOutput({ m: Number(m), n: Number(n) }, {})
    } catch (e) {
      setError(e instanceof Error ? e.message : tx('Splitting failed.', 'Pembagian gagal.'))
    }
  }

  function combine() {
    setError('')
    setRebuilt(null)
    try {
      setRebuilt(combineText(pasted.split(/\r?\n/)))
    } catch (e) {
      setError(e instanceof Error ? e.message : tx('Could not rebuild the secret.', 'Rahasia tidak dapat dibangun ulang.'))
    }
  }

  const sharesText = shares ? shares.join('\n') : ''

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Splits a text secret into N shares. Any M shares rebuild it; fewer than M reveal nothing about it.',
            'Membagi rahasia teks menjadi N bagian. Any M bagian bisa membangun ulang rahasia; kurang dari M tidak membocorkan isinya.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'It is not a backup tool and does not encrypt the shares. Keep shares apart, and do not paste them into untrusted sites. Shares are not saved.',
            'Ini bukan alat cadangan dan tidak mengenkripsi bagian. Simpan bagian secara terpisah, dan jangan tempel ke situs yang tidak dipercaya. Bagian tidak disimpan.',
          )}
        </p>

        <Seg
          label={tx('Mode', 'Mode')}
          value={mode}
          onChange={switchMode}
          options={[{ value: 'split', label: tx('Split secret', 'Bagi rahasia') }, { value: 'combine', label: tx('Rebuild secret', 'Bangun rahasia') }]}
        />

        {mode === 'split' && (
          <>
            <Section title={tx('Secret and threshold', 'Rahasia dan ambang')}>
              <Field id="sh-secret" label={tx('Text secret', 'Rahasia teks')}>
                <TextArea id="sh-secret" rows={3} value={secret} onChange={(e) => setSecret(e.target.value)} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field id="sh-m" label={tx('M (needed to rebuild)', 'M (dibutuhkan untuk membangun)')}>
                  <TextInput id="sh-m" type="number" inputMode="numeric" min={2} max={255} value={m} onChange={(e) => setM(e.target.value)} />
                </Field>
                <Field id="sh-n" label={tx('N (shares made)', 'N (bagian dibuat)')}>
                  <TextInput id="sh-n" type="number" inputMode="numeric" min={2} max={255} value={n} onChange={(e) => setN(e.target.value)} />
                </Field>
              </div>
              <p className="text-xs text-d-muted">{tx(`Working: each byte uses a random polynomial of degree ${Math.max(0, Number(m) - 1) || '?'} over GF(256).`, `Cara kerja: setiap byte memakai polinomial acak derajat ${Math.max(0, Number(m) - 1) || '?'} di GF(256).`)}</p>
              <Btn variant="primary" onClick={split} className="w-full">{tx('Split into shares', 'Bagi menjadi bagian')}</Btn>
              {error && <Notice tone="error">{error}</Notice>}
            </Section>

            {shares && (
              <Section title={tx(`${shares.length} shares`, `${shares.length} bagian`)}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-d-muted">{tx(`Any ${m} of these rebuild the secret.`, `Any ${m} dari ini membangun rahasia.`)}</span>
                  <div className="flex gap-2">
                    <CopyBtn value={sharesText} label={tx('Copy all', 'Salin semua')} />
                    <Btn size="sm" onClick={() => downloadBlob(new Blob([sharesText + '\n'], { type: 'text/plain' }), `shares-${m}of${n}.txt`)}>{tx('Download', 'Unduh')}</Btn>
                  </div>
                </div>
                <output className="block whitespace-pre-wrap break-all rounded-d bg-d-surface p-3 font-mono text-xs">{sharesText}</output>
              </Section>
            )}
          </>
        )}

        {mode === 'combine' && (
          <Section title={tx('Shares', 'Bagian')}>
            <Field id="sh-in" label={tx('Paste share lines (one per line)', 'Tempel baris bagian (satu per baris)')} hint={tx('Each line starts with SS1-.', 'Setiap baris diawali SS1-.')}>
              <TextArea id="sh-in" mono rows={6} spellCheck={false} value={pasted} onChange={(e) => setPasted(e.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Chip on={false} onClick={() => { setPasted(splitText(SAMPLE_SECRET, 3, 5).slice(0, 3).join('\n')); setRebuilt(null); setError('') }}>
                {tx('Load 3 sample shares', 'Muat 3 bagian contoh')}
              </Chip>
            </div>
            <Btn variant="primary" onClick={combine} disabled={!pasted.trim()} className="w-full">{tx('Rebuild secret', 'Bangun rahasia')}</Btn>
            {error && <Notice tone="error">{error}</Notice>}
            {rebuilt && (
              <>
                <Notice tone="ok">{tx(`Rebuilt from ${rebuilt.have} shares (threshold ${rebuilt.need}).`, `Dibangun dari ${rebuilt.have} bagian (ambang ${rebuilt.need}).`)}</Notice>
                <div className="flex items-start justify-between gap-2">
                  <output className="block min-w-0 flex-1 whitespace-pre-wrap break-words rounded-d bg-d-surface p-3 text-sm">{rebuilt.text}</output>
                  <CopyBtn value={rebuilt.text} />
                </div>
              </>
            )}
          </Section>
        )}
      </Column>
    </Scroll>
  )
}
