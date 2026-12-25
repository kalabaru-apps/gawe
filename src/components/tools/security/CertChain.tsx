'use client'

/** Certificate chain checker: paste a PEM bundle, read each certificate, check names, dates, CA flags and order. Nothing is sent. Signatures are not verified. */
import { useEffect, useState } from 'react'
import { Scroll, Column, Section, Field, TextArea, Chip, Notice, Row } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { analyseBundle, type BundleResult } from '@/lib/security/x509chain'

// Self-signed sample for example.test (reserved test domain), P-256, made with openssl for this tool.
const SAMPLE_CERT = `-----BEGIN CERTIFICATE-----
MIICDzCCAbSgAwIBAgIUUqn5yW1b1gbbUB+qSQT7Dj7wIj0wCgYIKoZIzj0EAwIw
PDEcMBoGA1UEAwwTY29udG9oLmV4YW1wbGUudGVzdDEPMA0GA1UECgwGQ29udG9o
MQswCQYDVQQGEwJJRDAeFw0yNjEyMjUwNzEzNTNaFw0zNjEyMjIwNzEzNTNaMDwx
HDAaBgNVBAMME2NvbnRvaC5leGFtcGxlLnRlc3QxDzANBgNVBAoMBkNvbnRvaDEL
MAkGA1UEBhMCSUQwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAAQri/9Y76WjGRAj
XGAtxOBQOyT4ePqeBA9x7RQGXwNp66C3/9OPUUG1DZN5o5tZ5SUKom6BGrX8b9Cp
rjh3mrDeo4GTMIGQMB0GA1UdDgQWBBQvneKNgqiH195QGBMx4xbePowdvDAfBgNV
HSMEGDAWgBQvneKNgqiH195QGBMx4xbePowdvDAPBgNVHRMBAf8EBTADAQH/MD0G
A1UdEQQ2MDSCE2NvbnRvaC5leGFtcGxlLnRlc3SCF3d3dy5jb250b2guZXhhbXBs
ZS50ZXN0hwTAAAIBMAoGCCqGSM49BAMCA0kAMEYCIQCO2pg0g7GHzha/9OmjzDil
D3O5XpqHi8iFkfHlp/td4wIhALUPiAU7BHXBPh8uv6WAdkwvXFB620g3Id+cBeSk
O3Ue
-----END CERTIFICATE-----`

const EXPIRY_LABEL = {
  ok: { en: 'Valid, more than 30 days left', id: 'Berlaku, lebih dari 30 hari lagi' },
  'expires-soon': { en: 'Expires within 30 days', id: 'Kedaluwarsa dalam 30 hari' },
  expired: { en: 'Expired', id: 'Kedaluwarsa' },
  'not-yet-valid': { en: 'Not yet valid', id: 'Belum berlaku' },
} as const

export default function CertChain() {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE_CERT)
  const [now] = useState(() => new Date())
  const [state, setState] = useState<{ src: string; result: BundleResult } | null>(null)

  useEffect(() => {
    let alive = true
    analyseBundle(text, now).then((result) => { if (alive) setState({ src: text, result }) })
    return () => { alive = false }
  }, [text, now])

  const result = state && state.src === text ? state.result : null
  const errors = result?.findings.filter((f) => f.level === 'error') ?? []
  const warnings = result?.findings.filter((f) => f.level !== 'error') ?? []

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx(
            'Reads every certificate in a PEM bundle: subject, issuer, validity, expiry, CA flag and SHA-256 fingerprint, then checks the chain order and whether a root is present.',
            'Membaca setiap sertifikat dalam bundel PEM: subjek, penerbit, masa berlaku, kedaluwarsa, flag CA, dan sidik jari SHA-256, lalu memeriksa urutan rantai dan keberadaan root.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'Signatures are NOT verified. This page compares names, dates and order only. It does not check revocation, trust anchors or host names.',
            'Tanda tangan TIDAK diverifikasi. Halaman ini hanya membandingkan nama, tanggal, dan urutan. Tidak memeriksa pencabutan, trust anchor, atau nama host.',
          )}
        </p>

        <Section title={tx('PEM bundle', 'Bundel PEM')}>
          <Field id="cc-pem" label={tx('Paste PEM certificates', 'Tempel sertifikat PEM')} hint={tx('Leaf first, then intermediates, root last. Private keys are ignored.', 'Leaf dulu, lalu intermediate, root terakhir. Kunci privat diabaikan.')}>
            <TextArea id="cc-pem" mono rows={10} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Chip on={text === SAMPLE_CERT} onClick={() => setText(SAMPLE_CERT)}>{tx('Sample self-signed certificate', 'Contoh sertifikat ditandatangani sendiri')}</Chip>
            <Chip on={text === ''} onClick={() => setText('')}>{tx('Clear', 'Kosongkan')}</Chip>
          </div>
        </Section>

        {result === null && <p className="text-sm text-d-muted">{tx('Reading...', 'Membaca...')}</p>}

        {result && result.notes.map((n, k) => (
          <Notice key={k} tone="info">{tx(n.en, n.id)}</Notice>
        ))}

        {result && errors.map((f, k) => (
          <Notice key={`e${k}`} tone="error">{tx(f.en, f.id)}</Notice>
        ))}
        {result && warnings.map((f, k) => (
          <Notice key={`w${k}`} tone="info">{tx(f.en, f.id)}</Notice>
        ))}
        {result && result.certs.length > 0 && errors.length === 0 && (
          <Notice tone="ok">
            {tx('Names, dates and order line up. Signatures are not checked.', 'Nama, tanggal, dan urutan sesuai. Tanda tangan tidak diperiksa.')}
          </Notice>
        )}

        {result && result.certs.map((c) => (
          <Section key={c.index} title={`${tx('Certificate', 'Sertifikat')} ${c.index + 1}${c.index === 0 ? ` (${tx('leaf or first', 'daun atau pertama')})` : ''}`}>
            <dl>
              <Row label={tx('Subject', 'Subjek')} value={c.subject || '-'} copy mono />
              <Row label={tx('Issuer', 'Penerbit')} value={c.issuer || '-'} copy mono />
              <Row label={tx('Self-signed', 'Ditandatangani sendiri')} value={c.selfSigned ? tx('Yes (subject equals issuer)', 'Ya (subjek sama dengan penerbit)') : tx('No', 'Tidak')} />
              <Row label="notBefore" value={c.notBefore.toISOString()} mono />
              <Row label="notAfter" value={c.notAfter.toISOString()} mono />
              <Row label={tx('Expiry', 'Kedaluwarsa')} value={tx(EXPIRY_LABEL[c.expiry].en, EXPIRY_LABEL[c.expiry].id)} />
              <Row label={tx('CA flag (basic constraints)', 'Flag CA (basic constraints)')} value={c.isCa ? 'CA: yes' : tx('not a CA', 'bukan CA')} />
              <Row label={tx('Public key', 'Kunci publik')} value={c.publicKeyAlg} />
              <Row label={tx('Signature algorithm', 'Algoritma tanda tangan')} value={c.signatureAlg} />
              <Row label="SHA-256" value={c.sha256} copy mono />
            </dl>
          </Section>
        ))}
      </Column>
    </Scroll>
  )
}
