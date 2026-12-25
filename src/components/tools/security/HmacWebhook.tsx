'use client'

/** HMAC generator and webhook signature verifier. Runs in this page only: the secret and payload are never sent or saved. */
import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Field, TextInput, TextArea, Seg, Btn, CopyBtn, Notice, Row, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { bytesToBase64 } from '@/lib/security/pem'
import { hmac, toHex, verifySignature, type HmacAlg, type SigScheme, type VerifyResult } from '@/lib/security/hmac'

const EXAMPLE = {
  secret: 'whsec_contoh',
  payload: '{"event":"order.paid","id":"ord_123"}',
  // Pre-computed with HMAC-SHA-256 over the payload above, so the verify demo succeeds.
  header: 'sha256=10a380410bdd13c540fe019223706401802aea44af07872dc008fecd34645dcc',
}

export default function HmacWebhook({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [mode, setMode] = useState<'sign' | 'verify'>(initialState?.mode === 'verify' ? 'verify' : 'sign')
  const [alg, setAlg] = useState<HmacAlg>(initialState?.alg === 'SHA-512' ? 'SHA-512' : 'SHA-256')
  const [scheme, setScheme] = useState<SigScheme>(['plain', 'prefix', 'stripe'].includes(String(initialState?.scheme)) ? (initialState?.scheme as SigScheme) : 'prefix')
  const [secret, setSecret] = useState(EXAMPLE.secret)
  const [show, setShow] = useState(false)
  const [payload, setPayload] = useState(EXAMPLE.payload)
  const [prefix, setPrefix] = useState('sha256=')
  const [header, setHeader] = useState(EXAMPLE.header)
  const [signed, setSigned] = useState<{ hex: string; b64: string } | null>(null)
  const [verdict, setVerdict] = useState<VerifyResult | null>(null)
  const [error, setError] = useState('')

  const switchMode = (m: 'sign' | 'verify') => { setMode(m); setError(''); setSigned(null); setVerdict(null) }

  async function run() {
    setError('')
    if (!secret) return setError(tx('Enter the secret key first.', 'Masukkan kunci rahasia terlebih dahulu.'))
    if (!payload) return setError(tx('The payload is empty. Paste the raw body exactly as received.', 'Payload kosong. Tempel isi body mentah persis seperti yang diterima.'))
    try {
      if (mode === 'sign') {
        const out = await hmac(alg, secret, payload)
        setSigned({ hex: toHex(out), b64: bytesToBase64(out) })
        setVerdict(null)
      } else {
        if (!header.trim()) return setError(tx('Paste the signature header value.', 'Tempel nilai header tanda tangan.'))
        setVerdict(await verifySignature({ alg, secret, payload, header, scheme, prefix }))
      }
      onOutput({ mode, alg, scheme }, {})
    } catch {
      setError(tx('This browser could not compute HMAC. Check that the page runs on https or localhost.', 'Browser tidak dapat menghitung HMAC. Pastikan halaman berjalan di https atau localhost.'))
    }
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Computes HMAC-SHA-256 or HMAC-SHA-512 of a payload, and checks a webhook signature header against it.',
            'Menghitung HMAC-SHA-256 atau HMAC-SHA-512 dari payload, dan memeriksa header tanda tangan webhook.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'It does not verify timestamps, replay windows or the sender identity. Runs on this device; the secret is not sent or saved.',
            'Tidak memeriksa timestamp, jendela replay, atau identitas pengirim. Berjalan di perangkat ini; kunci tidak dikirim atau disimpan.',
          )}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Seg
            label={tx('Mode', 'Mode')}
            value={mode}
            onChange={switchMode}
            options={[{ value: 'sign', label: tx('Generate', 'Buat') }, { value: 'verify', label: tx('Verify', 'Verifikasi') }]}
          />
          <Chip on={false} onClick={() => { switchMode('verify'); setSecret(EXAMPLE.secret); setPayload(EXAMPLE.payload); setHeader(EXAMPLE.header); setPrefix('sha256='); setScheme('prefix') }}>
            {tx('Load GitHub-style example', 'Muat contoh gaya GitHub')}
          </Chip>
        </div>

        <Section title={tx('Inputs', 'Input')}>
          <Field id="hm-secret" label={tx('Secret key', 'Kunci rahasia')} hint={tx('Used as UTF-8 text.', 'Dipakai sebagai teks UTF-8.')}>
            <div className="flex gap-2">
              <TextInput id="hm-secret" type={show ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={secret} onChange={(e) => setSecret(e.target.value)} className="flex-1" />
              <Btn variant="secondary" aria-label={show ? tx('Hide secret', 'Sembunyikan') : tx('Show secret', 'Tampilkan')} aria-pressed={show} onClick={() => setShow((s) => !s)} className="min-h-11 w-11 px-0">
                {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
              </Btn>
            </div>
          </Field>
          <Seg label={tx('Algorithm', 'Algoritma')} value={alg} onChange={setAlg} options={[{ value: 'SHA-256', label: 'HMAC-SHA-256' }, { value: 'SHA-512', label: 'HMAC-SHA-512' }]} />
          <Field id="hm-payload" label={tx('Payload (raw body)', 'Payload (body mentah)')} hint={tx('Byte for byte. One added space changes the signature.', 'Harus persis sama byte per byte. Satu spasi tambahan mengubah tanda tangan.')}>
            <TextArea id="hm-payload" mono rows={4} spellCheck={false} value={payload} onChange={(e) => setPayload(e.target.value)} />
          </Field>

          {mode === 'verify' && (
            <>
              <Field id="hm-header" label={tx('Signature header value', 'Nilai header tanda tangan')}>
                <TextInput id="hm-header" mono spellCheck={false} autoComplete="off" value={header} onChange={(e) => setHeader(e.target.value)} />
              </Field>
              <Seg
                label={tx('Header format', 'Format header')}
                value={scheme}
                onChange={setScheme}
                options={[
                  { value: 'prefix', label: tx('Prefix (sha256=)', 'Awalan (sha256=)') },
                  { value: 'stripe', label: tx('Stripe (t=, v1=)', 'Stripe (t=, v1=)') },
                  { value: 'plain', label: tx('Plain hex', 'Hex polos') },
                ]}
              />
              {scheme === 'prefix' && (
                <Field id="hm-prefix" label={tx('Prefix to strip', 'Awalan yang dibuang')}>
                  <TextInput id="hm-prefix" mono value={prefix} onChange={(e) => setPrefix(e.target.value)} />
                </Field>
              )}
            </>
          )}

          <Btn variant="primary" size="lg" onClick={run} className="w-full">
            {mode === 'sign' ? tx('Compute HMAC', 'Hitung HMAC') : tx('Check signature', 'Periksa tanda tangan')}
          </Btn>
          {error && <Notice tone="error">{error}</Notice>}
        </Section>

        {mode === 'sign' && signed && (
          <Section title={tx('Result', 'Hasil')}>
            <Row label="Hex" value={signed.hex} copy mono />
            <Row label="Base64" value={signed.b64} copy mono />
            <p className="text-xs text-d-muted">
              {tx('Working: HMAC = H((K ⊕ opad) ‖ H((K ⊕ ipad) ‖ message)), with K padded to the hash block size.', 'Cara hitung: HMAC = H((K ⊕ opad) ‖ H((K ⊕ ipad) ‖ pesan)), dengan K diisi sampai ukuran blok hash.')}
            </p>
          </Section>
        )}

        {mode === 'verify' && verdict && (
          <Notice tone={verdict.ok ? 'ok' : 'error'}>
            <span className="block font-semibold">{verdict.ok ? tx('Valid signature', 'Tanda tangan valid') : tx('Invalid signature', 'Tanda tangan tidak valid')}</span>
            <span className="block">{verdict.reason}</span>
            {verdict.expectedHex && (
              <span className="mt-2 flex flex-wrap items-center gap-2">
                <span className="break-all font-mono text-xs">{tx('Expected', 'Seharusnya')}: {verdict.expectedHex}</span>
                <CopyBtn value={verdict.expectedHex} />
              </span>
            )}
          </Notice>
        )}
      </Column>
    </Scroll>
  )
}
