'use client'

/** Key pair generator with PEM export, plus sign and verify in the page. Keys are made and used in this browser only. */
import { useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Field, TextArea, TextInput, Select, Btn, CopyBtn, Notice, Empty } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { toPem, base64ToBytes, bytesToBase64 } from '@/lib/security/pem'

type Alg = 'RSA-PSS-2048' | 'RSA-PSS-3072' | 'ECDSA-P256' | 'Ed25519'

interface AlgConfig {
  label: string
  gen: AlgorithmIdentifier | RsaHashedKeyGenParams | EcKeyGenParams
  sign: AlgorithmIdentifier | RsaPssParams | EcdsaParams
}

const CONFIG: Record<Alg, AlgConfig> = {
  'RSA-PSS-2048': {
    label: 'RSA-PSS 2048',
    gen: { name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    sign: { name: 'RSA-PSS', saltLength: 32 },
  },
  'RSA-PSS-3072': {
    label: 'RSA-PSS 3072',
    gen: { name: 'RSA-PSS', modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    sign: { name: 'RSA-PSS', saltLength: 32 },
  },
  'ECDSA-P256': { label: 'ECDSA P-256', gen: { name: 'ECDSA', namedCurve: 'P-256' }, sign: { name: 'ECDSA', hash: 'SHA-256' } },
  Ed25519: { label: 'Ed25519', gen: { name: 'Ed25519' }, sign: { name: 'Ed25519' } },
}

interface Pair {
  alg: Alg
  publicKey: CryptoKey
  privateKey: CryptoKey
  publicPem: string
}

const enc = new TextEncoder()
const ALG_OPTIONS = Object.keys(CONFIG) as Alg[]

export default function KeyGen({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [alg, setAlg] = useState<Alg>(ALG_OPTIONS.includes(initialState?.alg as Alg) ? (initialState?.alg as Alg) : 'ECDSA-P256')
  const [pair, setPair] = useState<Pair | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('Contoh pesan yang ditandatangani')
  const [signature, setSignature] = useState('')
  const [verdict, setVerdict] = useState<'ok' | 'bad' | null>(null)

  async function generate() {
    setBusy(true)
    setError('')
    setSignature('')
    setVerdict(null)
    try {
      const cfg = CONFIG[alg]
      const usages: KeyUsage[] = ['sign', 'verify']
      const kp = (await crypto.subtle.generateKey(cfg.gen as never, true, usages)) as CryptoKeyPair
      const spki = new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey))
      setPair({ alg, publicKey: kp.publicKey, privateKey: kp.privateKey, publicPem: toPem('PUBLIC KEY', spki) })
      onOutput({ alg }, {})
    } catch {
      setPair(null)
      setError(
        alg === 'Ed25519'
          ? tx('This browser does not support Ed25519 keys yet. Pick ECDSA P-256 or RSA-PSS.', 'Browser ini belum mendukung kunci Ed25519. Pilih ECDSA P-256 atau RSA-PSS.')
          : tx('The browser could not generate this key. Try a smaller RSA size.', 'Browser tidak dapat membuat kunci ini. Coba ukuran RSA yang lebih kecil.'),
      )
    } finally {
      setBusy(false)
    }
  }

  async function sign() {
    if (!pair) return
    setError('')
    setVerdict(null)
    try {
      const sig = await crypto.subtle.sign(CONFIG[pair.alg].sign as never, pair.privateKey, enc.encode(message))
      setSignature(bytesToBase64(new Uint8Array(sig)))
    } catch {
      setError(tx('Signing failed in this browser.', 'Penandatanganan gagal di browser ini.'))
    }
  }

  async function verify() {
    if (!pair) return
    setError('')
    let sigBytes: Uint8Array
    try {
      sigBytes = base64ToBytes(signature)
    } catch {
      setVerdict('bad')
      setError(tx('The signature is not valid base64.', 'Tanda tangan bukan base64 yang valid.'))
      return
    }
    const ok = await crypto.subtle.verify(CONFIG[pair.alg].sign as never, pair.publicKey, sigBytes as BufferSource, enc.encode(message))
    setVerdict(ok ? 'ok' : 'bad')
  }

  async function downloadPrivate() {
    if (!pair) return
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
    downloadBlob(new Blob([toPem('PRIVATE KEY', pkcs8)], { type: 'application/x-pem-file' }), `private-${pair.alg}.pem`)
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Generates an RSA-PSS, ECDSA P-256 or Ed25519 key pair, exports it as PEM, and signs and verifies a text.',
            'Membuat pasangan kunci RSA-PSS, ECDSA P-256 atau Ed25519, mengekspornya sebagai PEM, serta menandatangani dan memverifikasi teks.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'It does not manage keys for servers, issue certificates or store keys. Keys live in this tab until you close it.',
            'Tidak mengelola kunci server, tidak menerbitkan sertifikat, dan tidak menyimpan kunci. Kunci ada di tab ini sampai Anda menutupnya.',
          )}
        </p>

        <Section title={tx('1. Generate', '1. Buat')}>
          <Field id="kg-alg" label={tx('Algorithm', 'Algoritma')}>
            <Select id="kg-alg" value={alg} onChange={(e) => setAlg(e.target.value as Alg)}>
              {ALG_OPTIONS.map((a) => <option key={a} value={a}>{CONFIG[a].label}</option>)}
            </Select>
          </Field>
          <Btn variant="primary" onClick={generate} disabled={busy} className="w-full">
            {busy ? tx('Generating…', 'Membuat…') : tx('Generate key pair', 'Buat pasangan kunci')}
          </Btn>
          {error && <Notice tone="error">{error}</Notice>}
        </Section>

        {!pair && <Empty title={tx('No key yet', 'Belum ada kunci')}>{tx('Choose an algorithm and generate a pair. Nothing is sent anywhere.', 'Pilih algoritma lalu buat pasangan kunci. Tidak ada yang dikirim.')}</Empty>}

        {pair && (
          <>
            <Section title={tx('2. Public key (PEM)', '2. Kunci publik (PEM)')}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-d-muted">{CONFIG[pair.alg].label} · SPKI</span>
                <div className="flex gap-2">
                  <CopyBtn value={pair.publicPem} label={tx('Copy', 'Salin')} />
                  <Btn size="sm" onClick={() => downloadBlob(new Blob([pair.publicPem], { type: 'application/x-pem-file' }), `public-${pair.alg}.pem`)}>
                    {tx('Download', 'Unduh')}
                  </Btn>
                </div>
              </div>
              <output className="block whitespace-pre-wrap break-all rounded-d bg-d-surface p-3 font-mono text-xs">{pair.publicPem}</output>
            </Section>

            <Section title={tx('3. Private key', '3. Kunci privat')}>
              <Notice tone="error">
                {tx(
                  'The private key is not encrypted. Anyone with the file can sign as you. It is shown only as a download, never on screen or in history.',
                  'Kunci privat tidak dienkripsi. Siapa pun yang memegang file ini bisa menandatangani atas nama Anda. Hanya tersedia sebagai unduhan, tidak ditampilkan di layar atau riwayat.',
                )}
              </Notice>
              <Btn variant="danger" onClick={downloadPrivate} className="self-start">
                {tx('Download private key (PEM)', 'Unduh kunci privat (PEM)')}
              </Btn>
            </Section>

            <Section title={tx('4. Sign and verify', '4. Tanda tangan dan verifikasi')}>
              <Field id="kg-msg" label={tx('Text to sign', 'Teks yang ditandatangani')}>
                <TextArea id="kg-msg" rows={3} value={message} onChange={(e) => { setMessage(e.target.value); setVerdict(null) }} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" onClick={sign}>{tx('Sign', 'Tanda tangani')}</Btn>
                <Btn onClick={verify} disabled={!signature}>{tx('Verify', 'Verifikasi')}</Btn>
              </div>
              <Field id="kg-sig" label={tx('Signature (base64)', 'Tanda tangan (base64)')}>
                <TextInput id="kg-sig" mono spellCheck={false} value={signature} onChange={(e) => { setSignature(e.target.value); setVerdict(null) }} />
              </Field>
              {signature && <CopyBtn value={signature} label={tx('Copy signature', 'Salin tanda tangan')} />}
              {verdict === 'ok' && <Notice tone="ok">{tx('Signature is valid for this text and public key.', 'Tanda tangan valid untuk teks ini dan kunci publik ini.')}</Notice>}
              {verdict === 'bad' && <Notice tone="error">{tx('Signature does not match. The text or signature was changed.', 'Tanda tangan tidak cocok. Teks atau tanda tangan telah berubah.')}</Notice>}
            </Section>
          </>
        )}
      </Column>
    </Scroll>
  )
}
