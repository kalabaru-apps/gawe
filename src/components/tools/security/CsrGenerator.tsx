'use client'

// CSR generator and self-signed certificate maker. Keys are created with the browser's WebCrypto and never leave this page.
import { useState } from 'react'
import { Download, KeyRound } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Section, Btn, Notice, CopyBtn, Switch } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { generateKeyPair, buildCsr, buildSelfSigned, privateKeyPem, parseSans, validateInput, KEY_KINDS, type KeyKind } from '@/lib/security/csr'

interface Result { csr: string; cert: string; key: string }
const LABEL: Record<KeyKind, string> = { 'rsa-2048': 'RSA 2048', 'rsa-3072': 'RSA 3072', 'ec-p256': 'ECDSA P-256', 'ec-p384': 'ECDSA P-384' }

export default function CsrGenerator({ initialState }: ToolProps) {
  const tx = useInlineText()
  const [kind, setKind] = useState<KeyKind>(KEY_KINDS.includes(initialState?.kind as KeyKind) ? (initialState!.kind as KeyKind) : 'ec-p256')
  const [f, setF] = useState({ cn: 'example.test', o: '', ou: '', c: '', st: '', l: '', email: '' })
  const [sans, setSans] = useState('example.test, www.example.test')
  const [selfSign, setSelfSign] = useState(true)
  const [days, setDays] = useState('365')
  const [isCa, setIsCa] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [res, setRes] = useState<Result | null>(null)

  const problems = validateInput(f, sans)
  const hard = problems.filter((p) => p !== 'sanEmpty')
  const dayNum = Number(days)
  const daysOk = Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= 3650
  const words: Record<string, string> = {
    cnMissing: tx('Common name (CN) is required.', 'Common name (CN) wajib diisi.'),
    countryLen: tx('Country must be a 2-letter code such as ID.', 'Negara harus kode 2 huruf seperti ID.'),
    emailBad: tx('Email looks wrong.', 'Email tampak salah.'),
    sanBad: tx('Some alternative names are not valid host names or IP addresses.', 'Sebagian nama alternatif bukan nama host atau alamat IP yang valid.'),
    sanEmpty: tx('No alternative names. Browsers ignore the CN and need a DNS name in SAN, so add at least one.', 'Tidak ada nama alternatif. Browser mengabaikan CN dan butuh nama DNS di SAN, jadi tambahkan minimal satu.'),
  }

  const run = async () => {
    setBusy(true); setError(''); setRes(null)
    try {
      const kp = await generateKeyPair(kind)
      const entries = parseSans(sans).ok
      const csr = await buildCsr(kp, f, entries)
      const cert = selfSign ? await buildSelfSigned(kp, f, entries, { days: dayNum, isCa }) : null
      setRes({ csr: csr.pem, cert: cert?.pem ?? '', key: await privateKeyPem(kp) })
    } catch (e) {
      setError(e instanceof Error ? e.message : tx('Could not generate keys in this browser.', 'Tidak bisa membuat kunci di browser ini.'))
    } finally { setBusy(false) }
  }
  const up = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const save = (text: string, name: string) => downloadBlob(new Blob([text], { type: 'application/x-pem-file' }), name)
  const slug = f.cn.trim().replace(/[^a-z0-9.-]+/gi, '_').slice(0, 40) || 'request'

  const block = (id: string, title: string, text: string, file: string) => (
    <Section title={title}>
      <TextArea id={id} aria-label={title} mono readOnly rows={6} value={text} />
      <div className="flex flex-wrap gap-2"><CopyBtn value={text} label={tx('Copy', 'Salin')} /><Btn size="sm" onClick={() => save(text, file)}><Download className="h-4 w-4" aria-hidden />{tx('Download', 'Unduh')}</Btn></div>
    </Section>
  )

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">{tx('Creates a key pair, a certificate signing request (CSR) and optionally a self-signed certificate, all in your browser.', 'Membuat pasangan kunci, certificate signing request (CSR), dan opsional sertifikat self-signed, semuanya di browser Anda.')}</p>
          <p className="text-xs text-d-muted">{tx('It is not a certificate authority: a CSR still has to be signed by one for public use, and self-signed certificates are for development and testing only.', 'Ini bukan certificate authority: CSR tetap harus ditandatangani CA untuk pemakaian publik, dan sertifikat self-signed hanya untuk pengembangan dan pengujian.')}</p>
        </div>
        <Notice tone="info">{tx('The private key is generated here, in your browser, and never leaves this device. Nothing is uploaded or stored; closing the tab loses it. Save it safely or generate again.', 'Kunci privat dibuat di sini, di browser Anda, dan tidak pernah meninggalkan perangkat. Tidak ada yang diunggah atau disimpan; menutup tab menghilangkannya. Simpan dengan aman atau buat ulang.')}</Notice>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section title={tx('Request details', 'Detail permintaan')}>
            <Field id="csr-kind" label={tx('Key type', 'Jenis kunci')} hint={tx('ECDSA is small and fast; RSA 2048 is the most widely accepted.', 'ECDSA kecil dan cepat; RSA 2048 paling luas diterima.')}>
              <Select id="csr-kind" value={kind} onChange={(e) => setKind(e.target.value as KeyKind)}>{KEY_KINDS.map((k) => <option key={k} value={k}>{LABEL[k]}</option>)}</Select>
            </Field>
            <Field id="csr-cn" label={tx('Common name (CN)', 'Common name (CN)')}><TextInput id="csr-cn" value={f.cn} onChange={up('cn')} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="csr-o" label={tx('Organization (O)', 'Organisasi (O)')}><TextInput id="csr-o" value={f.o} onChange={up('o')} /></Field>
              <Field id="csr-ou" label={tx('Unit (OU)', 'Unit (OU)')}><TextInput id="csr-ou" value={f.ou} onChange={up('ou')} /></Field>
              <Field id="csr-c" label={tx('Country (C)', 'Negara (C)')} hint="ID"><TextInput id="csr-c" maxLength={2} value={f.c} onChange={up('c')} /></Field>
              <Field id="csr-st" label={tx('State / province (ST)', 'Provinsi (ST)')}><TextInput id="csr-st" value={f.st} onChange={up('st')} /></Field>
              <Field id="csr-l" label={tx('City (L)', 'Kota (L)')}><TextInput id="csr-l" value={f.l} onChange={up('l')} /></Field>
              <Field id="csr-e" label="Email"><TextInput id="csr-e" type="email" value={f.email} onChange={up('email')} /></Field>
            </div>
            <Field id="csr-san" label={tx('Alternative names (SAN)', 'Nama alternatif (SAN)')} hint={tx('DNS names and IP addresses, separated by commas, spaces or new lines.', 'Nama DNS dan alamat IP, pisahkan dengan koma, spasi, atau baris baru.')}>
              <TextArea id="csr-san" mono rows={3} value={sans} onChange={(e) => setSans(e.target.value)} spellCheck={false} />
            </Field>
            <Switch checked={selfSign} onChange={setSelfSign} label={tx('Also make a self-signed certificate', 'Buat juga sertifikat self-signed')} />
            {selfSign && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="csr-days" label={tx('Valid for (days)', 'Berlaku (hari)')} error={daysOk ? undefined : tx('Use a whole number from 1 to 3650.', 'Pakai bilangan bulat 1 sampai 3650.')}>
                  <TextInput id="csr-days" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
                </Field>
                <div className="flex items-end"><Switch checked={isCa} onChange={setIsCa} label={tx('Mark as CA (local root)', 'Tandai sebagai CA (root lokal)')} /></div>
              </div>
            )}
            <ul className="flex flex-col gap-2">{problems.map((p) => <li key={p}><Notice tone={p === 'sanEmpty' ? 'info' : 'error'}>{words[p]}</Notice></li>)}</ul>
            <div><Btn variant="primary" disabled={busy || hard.length > 0 || (selfSign && !daysOk)} onClick={run}><KeyRound className="h-4 w-4" aria-hidden />{busy ? tx('Generating...', 'Membuat...') : tx('Generate', 'Buat')}</Btn></div>
            {error && <Notice tone="error">{error}</Notice>}
          </Section>

          <div className="flex flex-col gap-6">
            {!res && <Notice>{tx('Results appear here after you press Generate.', 'Hasil muncul di sini setelah Anda menekan Buat.')}</Notice>}
            {res && (
              <>
                {block('csr-out', tx('Certificate request (CSR)', 'Certificate request (CSR)'), res.csr, `${slug}.csr`)}
                {res.cert && (
                  <>
                    {block('crt-out', tx('Self-signed certificate (development only)', 'Sertifikat self-signed (hanya pengembangan)'), res.cert, `${slug}.crt`)}
                    <Notice>{tx('Browsers will warn about this certificate unless you trust it locally. Never use it for a public site.', 'Browser akan memperingatkan sertifikat ini kecuali Anda mempercayainya secara lokal. Jangan dipakai untuk situs publik.')}</Notice>
                  </>
                )}
                {block('key-out', tx('Private key (PKCS#8). Keep secret.', 'Kunci privat (PKCS#8). Jaga rahasia.'), res.key, `${slug}.key`)}
                <Notice tone="error">{tx('Anyone with this private key can impersonate your certificate. Do not paste it into chats, tickets or other websites.', 'Siapa pun yang memegang kunci privat ini dapat menyamar sebagai sertifikat Anda. Jangan tempel ke obrolan, tiket, atau situs lain.')}</Notice>
                <div><Btn variant="quiet" onClick={() => setRes(null)}>{tx('Clear from this page', 'Hapus dari halaman ini')}</Btn></div>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
