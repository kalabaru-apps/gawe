'use client'

/** JWK <-> PEM converter for RSA and EC keys. Conversion runs in this browser with WebCrypto; key material is not sent or saved. */
import { useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Field, TextArea, Seg, Btn, CopyBtn, Notice, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { jwkToPem, pemToJwk, type KeyKind, type PemFormat } from '@/lib/security/jwkpem'

// Public EC P-256 key made for this tool; it is not any person's key.
const SAMPLE_JWK = JSON.stringify(
  { kty: 'EC', x: '9t8BFUxp5-MNCptnoHUlELrxQQ5jjPeB9vf9oSwF7NY', y: 'uM5uAKElLsLg8q_lscQiKClB1Sbqvun63gIQ7ZyZuUQ', crv: 'P-256' },
  null,
  2,
)
const SAMPLE_PEM = `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE9t8BFUxp5+MNCptnoHUlELrxQQ5j
jPeB9vf9oSwF7Na4zm4AoSUuwuDyr+WxxCIoKUHVJuq+6freAhDtnJm5RA==
-----END PUBLIC KEY-----`

type Dir = 'jwk-pem' | 'pem-jwk'

export default function JwkPem({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [dir, setDir] = useState<Dir>(initialState?.dir === 'pem-jwk' ? 'pem-jwk' : 'jwk-pem')
  const [kind, setKind] = useState<KeyKind>(initialState?.kind === 'private' ? 'private' : 'public')
  const [pkcs1, setPkcs1] = useState(false)
  const [input, setInput] = useState(SAMPLE_JWK)
  const [output, setOutput] = useState<{ text: string; secret: boolean; name: string } | null>(null)
  const [error, setError] = useState('')

  const switchDir = (d: Dir) => {
    setDir(d)
    setInput(d === 'jwk-pem' ? SAMPLE_JWK : SAMPLE_PEM)
    setOutput(null)
    setError('')
  }

  async function convert() {
    setError('')
    setOutput(null)
    try {
      if (dir === 'jwk-pem') {
        const jwk = JSON.parse(input) as JsonWebKey
        const format: PemFormat = pkcs1 ? 'pkcs1' : kind === 'public' ? 'spki' : 'pkcs8'
        const out = await jwkToPem(jwk, kind, format)
        setOutput({ text: out.pem, secret: kind === 'private', name: kind === 'private' ? 'private-key.pem' : 'public-key.pem' })
      } else {
        const out = await pemToJwk(input)
        setOutput({ text: JSON.stringify(out.jwk, null, 2), secret: out.kind === 'private', name: out.kind === 'private' ? 'private.jwk.json' : 'public.jwk.json' })
      }
      onOutput({ dir, kind, pkcs1 }, {})
    } catch (e) {
      const msg = e instanceof SyntaxError
        ? tx('This is not valid JSON. Paste one JWK object.', 'Ini bukan JSON yang valid. Tempel satu objek JWK.')
        : e instanceof Error ? e.message : tx('Conversion failed.', 'Konversi gagal.')
      setError(msg)
    }
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Converts an RSA or EC key between JWK (JSON) and PEM, public or private.',
            'Mengonversi kunci RSA atau EC antara JWK (JSON) dan PEM, publik atau privat.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'Only RSA and EC are supported (not Ed25519 or OKP). Keys are converted on this device and never saved.',
            'Hanya RSA dan EC yang didukung (bukan Ed25519 atau OKP). Kunci dikonversi di perangkat ini dan tidak disimpan.',
          )}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Seg
            label={tx('Direction', 'Arah')}
            value={dir}
            onChange={switchDir}
            options={[{ value: 'jwk-pem', label: tx('JWK to PEM', 'JWK ke PEM') }, { value: 'pem-jwk', label: tx('PEM to JWK', 'PEM ke JWK') }]}
          />
        </div>

        <Section title={dir === 'jwk-pem' ? tx('Input JWK', 'JWK masukan') : tx('Input PEM', 'PEM masukan')}>
          <Field id="jp-in" label={dir === 'jwk-pem' ? tx('JSON object', 'Objek JSON') : tx('PEM block', 'Blok PEM')}>
            <TextArea id="jp-in" mono rows={8} spellCheck={false} value={input} onChange={(e) => setInput(e.target.value)} />
          </Field>

          {dir === 'jwk-pem' && (
            <>
              <Seg
                label={tx('Key part', 'Bagian kunci')}
                value={kind}
                onChange={(k) => { setKind(k); setPkcs1(false) }}
                options={[{ value: 'public', label: tx('Public', 'Publik') }, { value: 'private', label: tx('Private', 'Privat') }]}
              />
              <Seg
                label={tx('PEM format', 'Format PEM')}
                value={pkcs1 ? 'pkcs1' : 'std'}
                onChange={(v) => setPkcs1(v === 'pkcs1')}
                options={[
                  { value: 'std', label: kind === 'public' ? 'SPKI' : 'PKCS#8' },
                  { value: 'pkcs1', label: tx('PKCS#1 (RSA only)', 'PKCS#1 (hanya RSA)') },
                ]}
              />
            </>
          )}

          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" onClick={convert} className="flex-1">{tx('Convert', 'Konversi')}</Btn>
            <Chip on={false} onClick={() => switchDir(dir)}>{tx('Reset example', 'Atur ulang contoh')}</Chip>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
        </Section>

        {output && (
          <Section title={tx('Output', 'Keluaran')}>
            {output.secret && (
              <Notice tone="error">
                {tx(
                  'This is private key material and it is not encrypted. Download it only if you need it, and store it like a password.',
                  'Ini materi kunci privat dan tidak dienkripsi. Unduh hanya jika perlu, dan simpan seperti kata sandi.',
                )}
              </Notice>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-d-muted">{output.name}</span>
              <div className="flex gap-2">
                <CopyBtn value={output.text} label={tx('Copy', 'Salin')} />
                <Btn size="sm" onClick={() => downloadBlob(new Blob([output.text], { type: 'text/plain' }), output.name)}>{tx('Download', 'Unduh')}</Btn>
              </div>
            </div>
            <output className="block whitespace-pre-wrap break-all rounded-d bg-d-surface p-3 font-mono text-xs">{output.text}</output>
          </Section>
        )}
      </Column>
    </Scroll>
  )
}
