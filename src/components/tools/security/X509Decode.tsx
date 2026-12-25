'use client'

/** X.509 certificate decoder: paste a PEM certificate, read its fields. Decoding happens in this page; nothing is sent. */
import { useEffect, useMemo, useState } from 'react'
import { Scroll, Column, Section, Field, TextArea, Row, Notice, CopyBtn, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { fromPem } from '@/lib/security/pem'
import { decodeCertificate, fingerprintSha256, validityState, colonHex, type CertInfo } from '@/lib/security/asn1'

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

type Parsed = { cert: CertInfo; der: Uint8Array } | { error: string }

function parseInput(text: string): Parsed {
  try {
    const blocks = fromPem(text)
    if (blocks.length === 0) return { error: 'No PEM block found. It should start with -----BEGIN CERTIFICATE-----.' }
    const block = blocks[0]
    if (block.label !== 'CERTIFICATE') return { error: `This is a ${block.label} block, not a certificate.` }
    return { cert: decodeCertificate(block.der), der: block.der }
  } catch {
    return { error: 'Could not decode this certificate. The DER structure is not valid X.509.' }
  }
}

export default function X509Decode() {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE_CERT)
  const [now] = useState(() => new Date())
  const [fp, setFp] = useState<{ src: string; value: string }>({ src: '', value: '' })

  const parsed = useMemo(() => parseInput(text), [text])
  const der = 'der' in parsed ? parsed.der : null

  useEffect(() => {
    if (!der) return
    let alive = true
    fingerprintSha256(der).then((value) => { if (alive) setFp({ src: text, value }) })
    return () => { alive = false }
  }, [der, text])

  const fingerprint = fp.src === text ? fp.value : ''
  const cert = 'cert' in parsed ? parsed.cert : null
  const validity = cert ? validityState(cert, now) : null

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Reads a PEM X.509 certificate: subject, issuer, validity, key type, names and fingerprint.',
            'Membaca sertifikat X.509 PEM: subjek, penerbit, masa berlaku, jenis kunci, nama, dan sidik jari.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'It does not check the signature, the chain of trust, revocation or the host name. Decoding only.',
            'Tidak memeriksa tanda tangan, rantai kepercayaan, pencabutan, atau nama host. Hanya membaca.',
          )}
        </p>

        <Section title={tx('Certificate PEM', 'PEM sertifikat')}>
          <Field id="x5-pem" label={tx('Paste PEM text', 'Tempel teks PEM')} hint={tx('Only the first certificate is decoded.', 'Hanya sertifikat pertama yang dibaca.')}>
            <TextArea id="x5-pem" mono rows={8} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Chip on={text === SAMPLE_CERT} onClick={() => setText(SAMPLE_CERT)}>{tx('Sample certificate', 'Contoh sertifikat')}</Chip>
            <Chip on={text === ''} onClick={() => setText('')}>{tx('Clear', 'Kosongkan')}</Chip>
          </div>
        </Section>

        {'error' in parsed && <Notice tone="error">{parsed.error}</Notice>}

        {cert && validity && (
          <>
            <Notice tone={validity === 'valid' ? 'ok' : 'error'}>
              {validity === 'valid' && tx('Valid today (UTC). Not expired and not yet valid.', 'Berlaku hari ini (UTC). Belum kedaluwarsa dan sudah mulai berlaku.')}
              {validity === 'expired' && tx('Expired. The notAfter date is in the past.', 'Kedaluwarsa. Tanggal notAfter sudah lewat.')}
              {validity === 'not-yet-valid' && tx('Not yet valid. The notBefore date is in the future.', 'Belum berlaku. Tanggal notBefore masih di masa depan.')}
            </Notice>

            <Section title={tx('Identity', 'Identitas')}>
              <Row label={tx('Subject', 'Subjek')} value={cert.subject || '-'} copy mono />
              <Row label={tx('Issuer', 'Penerbit')} value={cert.issuer || '-'} copy mono />
              <Row label={tx('Self-signed', 'Ditandatangani sendiri')} value={cert.selfSigned ? tx('Yes (subject equals issuer)', 'Ya (subjek sama dengan penerbit)') : tx('No', 'Tidak')} />
              <Row label={tx('Serial number', 'Nomor seri')} value={colonHex(cert.serialHex)} copy mono />
              <Row label={tx('Version', 'Versi')} value={`v${cert.version}`} />
            </Section>

            <Section title={tx('Validity (UTC)', 'Masa berlaku (UTC)')}>
              <Row label="notBefore" value={cert.notBefore.toISOString()} mono />
              <Row label="notAfter" value={cert.notAfter.toISOString()} mono />
            </Section>

            <Section title={tx('Keys and extensions', 'Kunci dan ekstensi')}>
              <Row label={tx('Public key', 'Kunci publik')} value={cert.publicKeyAlg} />
              <Row label={tx('Signature algorithm', 'Algoritma tanda tangan')} value={cert.signatureAlg} />
              <Row label={tx('Basic constraints', 'Basic constraints')} value={cert.basicConstraints} />
              <Row label={tx('Subject alternative names', 'Subject alternative names')} value={cert.sans.length ? cert.sans.join(', ') : tx('none', 'tidak ada')} copy mono />
            </Section>

            <Section title={tx('Fingerprint', 'Sidik jari')}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="break-all font-mono text-xs">SHA-256 {fingerprint || '…'}</span>
                {fingerprint && <CopyBtn value={fingerprint} />}
              </div>
            </Section>
          </>
        )}
      </Column>
    </Scroll>
  )
}
