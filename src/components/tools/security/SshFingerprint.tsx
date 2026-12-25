'use client'

/** SSH public key fingerprint and known_hosts inspector. Parses in this page only; nothing is sent or saved. */
import { useEffect, useState } from 'react'
import { Scroll, Column, Section, Field, TextArea, Row, Notice, CopyBtn, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { parsePublicKey, parseKnownHosts, type SshKey, type KnownHostEntry } from '@/lib/security/ssh'

// Example Ed25519 public key made for this tool (not a real person's key).
const SAMPLE_KEY = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOVADFWMaeTxKT1utghj4S5MIv82el+Lt+A6lxmhJVN6 contoh@example.test'
const SAMPLE_BLOB = SAMPLE_KEY.split(' ').slice(0, 2).join(' ')
const SAMPLE_KNOWN = `# contoh known_hosts
example.test,192.0.2.10 ${SAMPLE_BLOB}
|1|c2FsdEV4YW1wbGU=|aGFzaEV4YW1wbGU= ${SAMPLE_BLOB}
@revoked old.example.test ${SAMPLE_BLOB}`

type KeyRes = { key: SshKey } | { error: string }

export default function SshFingerprint() {
  const tx = useInlineText()
  const [keyText, setKeyText] = useState(SAMPLE_KEY)
  const [knownText, setKnownText] = useState(SAMPLE_KNOWN)
  const [keyRes, setKeyRes] = useState<{ src: string; value: KeyRes } | null>(null)
  const [known, setKnown] = useState<{ src: string; value: KnownHostEntry[] } | null>(null)

  useEffect(() => {
    let alive = true
    parsePublicKey(keyText)
      .then((key) => { if (alive) setKeyRes({ src: keyText, value: { key } }) })
      .catch((e: unknown) => { if (alive) setKeyRes({ src: keyText, value: { error: e instanceof Error ? e.message : 'Could not read this key.' } }) })
    return () => { alive = false }
  }, [keyText])

  useEffect(() => {
    let alive = true
    parseKnownHosts(knownText).then((value) => { if (alive) setKnown({ src: knownText, value }) })
    return () => { alive = false }
  }, [knownText])

  const keyNow = keyRes && keyRes.src === keyText ? keyRes.value : null
  const knownNow = known && known.src === knownText ? known.value : null

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Reads an OpenSSH public key line and shows its type and SHA256 fingerprint, and lists the entries in a known_hosts file.',
            'Membaca baris kunci publik OpenSSH dan menampilkan jenis serta sidik jari SHA256, serta mendaftar entri dalam berkas known_hosts.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'It does not connect to any host or resolve host names. Paste public keys only; never paste a private key here.',
            'Tidak menghubungi host atau mengurai nama host. Tempel kunci publik saja; jangan pernah tempel kunci privat di sini.',
          )}
        </p>

        <Section title={tx('Public key', 'Kunci publik')}>
          <Field id="ssh-key" label={tx('OpenSSH public key line', 'Baris kunci publik OpenSSH')} hint={tx('Types: ssh-ed25519, ssh-rsa, ecdsa-sha2-nistp256/384/521.', 'Jenis: ssh-ed25519, ssh-rsa, ecdsa-sha2-nistp256/384/521.')}>
            <TextArea id="ssh-key" mono rows={3} spellCheck={false} value={keyText} onChange={(e) => setKeyText(e.target.value)} />
          </Field>
          <Chip on={keyText === SAMPLE_KEY} onClick={() => setKeyText(SAMPLE_KEY)}>{tx('Load example', 'Muat contoh')}</Chip>
        </Section>

        {!keyNow && <p className="text-sm text-d-muted">{tx('Reading key…', 'Membaca kunci…')}</p>}
        {keyNow && 'error' in keyNow && <Notice tone="error">{keyNow.error}</Notice>}
        {keyNow && 'key' in keyNow && (
          <Section title={tx('Fingerprint', 'Sidik jari')}>
            <Row label={tx('Type', 'Jenis')} value={keyNow.key.type} />
            <Row label={tx('Size', 'Ukuran')} value={keyNow.key.bits ? `${keyNow.key.bits} bit` : '-'} />
            {keyNow.key.curve && <Row label={tx('Curve', 'Kurva')} value={keyNow.key.curve} />}
            <Row label={tx('Comment', 'Komentar')} value={keyNow.key.comment || '-'} />
            <div className="flex flex-wrap items-center gap-2">
              <span className="break-all font-mono text-sm">{keyNow.key.fingerprint}</span>
              <CopyBtn value={keyNow.key.fingerprint} />
            </div>
            <p className="text-xs text-d-muted">
              {tx('Compare this with the fingerprint your server or service shows. The fingerprint is SHA-256 of the key blob, base64 without padding.', 'Bandingkan dengan sidik jari yang ditampilkan server atau layanan Anda. Sidik jari adalah SHA-256 dari blob kunci, base64 tanpa padding.')}
            </p>
          </Section>
        )}

        <Section title={tx('known_hosts', 'known_hosts')}>
          <Field id="ssh-kh" label={tx('known_hosts lines', 'Baris known_hosts')} hint={tx('Hashed hosts (|1|) cannot be read back to names; the key is still shown.', 'Host yang di-hash (|1|) tidak bisa dibaca kembali ke nama; kunci tetap ditampilkan.')}>
            <TextArea id="ssh-kh" mono rows={5} spellCheck={false} value={knownText} onChange={(e) => setKnownText(e.target.value)} />
          </Field>
          <Chip on={knownText === SAMPLE_KNOWN} onClick={() => setKnownText(SAMPLE_KNOWN)}>{tx('Load example', 'Muat contoh')}</Chip>
        </Section>

        {knownNow && knownNow.length === 0 && <Notice tone="info">{tx('No host lines found. Comments and blank lines are skipped.', 'Tidak ada baris host. Komentar dan baris kosong dilewati.')}</Notice>}
        {knownNow && knownNow.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-d-border text-d-muted">
                  <th className="py-2 pr-3 font-medium">{tx('Line', 'Baris')}</th>
                  <th className="py-2 pr-3 font-medium">{tx('Hosts', 'Host')}</th>
                  <th className="py-2 pr-3 font-medium">{tx('Type', 'Jenis')}</th>
                  <th className="py-2 pr-3 font-medium">{tx('Fingerprint or error', 'Sidik jari atau galat')}</th>
                </tr>
              </thead>
              <tbody>
                {knownNow.map((e) => (
                  <tr key={e.line} className="border-b border-d-border/60 align-top">
                    <td className="py-2 pr-3">{e.line}{e.marker && <span className="ml-1 text-d-muted">{e.marker}</span>}</td>
                    <td className="py-2 pr-3 font-mono break-all">{e.hashed ? tx('(hashed)', '(di-hash)') : e.hosts.join(', ')}</td>
                    <td className="py-2 pr-3">{e.key?.type ?? '-'}</td>
                    <td className="py-2 pr-3 font-mono break-all">{e.key ? e.key.fingerprint : <span className="text-red-700 dark:text-red-300">{e.error}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
