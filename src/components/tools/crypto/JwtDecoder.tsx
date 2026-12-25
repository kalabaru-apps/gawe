'use client'

/** JWT Decoder — paste a token, see header, payload and expiry at a glance. Decodes only; never verifies. */
import { useEffect, useMemo, useState } from 'react'
import { decodeJwt } from 'jose'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, TextArea, TextInput, Field, CopyBtn, Notice, Seg, Chip, Btn } from '@/components/domain'
import { useInlineText } from '@/lib/i18n/inline'
import { buildJwt, verifyJwt, secretWarnings, nowSec, HS_ALGS, type HsAlg, type VerifyResult } from '@/lib/security/jwt-build'

type Parsed =
  | { ok: true; header: string; payload: string; alg: string; exp: 'valid' | 'expired' | 'none'; date: string | null }
  | { ok: false; error: string }

function b64url(s: string): string {
  const padded = s.replace(/-/g, '+').replace(/_/g, '/')
  return atob(padded.padEnd(padded.length + ((4 - (padded.length % 4)) % 4), '='))
}

function parse(raw: string): Parsed {
  const token = raw.trim()
  if (!token) return { ok: false, error: '' }
  if (token.split('.').length !== 3) return { ok: false, error: 'A JWT has three parts separated by dots: header.payload.signature' }
  try {
    const [h] = token.split('.')
    const headerObj = JSON.parse(b64url(h)) as { alg?: string }
    const claims = decodeJwt(token)
    const exp = typeof claims.exp === 'number' ? claims.exp : null
    return {
      ok: true,
      header: JSON.stringify(headerObj, null, 2),
      payload: JSON.stringify(claims, null, 2),
      alg: headerObj.alg ?? 'unknown',
      exp: exp === null ? 'none' : Date.now() / 1000 > exp ? 'expired' : 'valid',
      date: exp === null ? null : new Date(exp * 1000).toLocaleString(),
    }
  } catch {
    return { ok: false, error: 'This does not look like a valid JWT. Check that the header and payload are intact.' }
  }
}

export default function JwtDecoder({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [tab, setTab] = useState<string>('decode')
  const [token, setToken] = useState((initialState?.token as string) ?? '')
  const parsed = useMemo(() => parse(token), [token])

  useEffect(() => {
    if (parsed.ok) onOutput({ alg: parsed.alg }, { exp: parsed.exp })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed])


  const statusTone = parsed.ok
    ? parsed.exp === 'valid' ? 'text-emerald-600 dark:text-emerald-400' : parsed.exp === 'expired' ? 'text-red-600 dark:text-red-400' : 'text-d-muted'
    : ''
  const statusText = parsed.ok
    ? parsed.exp === 'valid' ? 'Valid — not expired' : parsed.exp === 'expired' ? 'Expired' : 'No expiry claim'
    : ''

  return (
    <Scroll>
      <Column width="md">
        <Seg<string>
          value={tab}
          onChange={setTab}
          label={tx('Mode', 'Mode')}
          options={[{ value: 'decode', label: tx('Decode', 'Decode') }, { value: 'build', label: tx('Build', 'Buat') }, { value: 'verify', label: tx('Verify', 'Verifikasi') }]}
        />
        {tab === 'build' && <BuildPane onUse={(tk) => { setToken(tk); setTab('verify') }} />}
        {tab === 'verify' && <VerifyPane token={token} setToken={setToken} />}
        {tab === 'decode' && <>
        <Page className="p-4">
          <Field id="jwt-token" label="Token" hint="Signature is not verified; this tool only decodes.">
            <TextArea id="jwt-token" mono spellCheck={false} className="min-h-[96px] break-all" value={token} onChange={(e) => setToken(e.target.value)} placeholder="eyJhbGciOi…" />
          </Field>
        </Page>

        {!parsed.ok && parsed.error && <Notice tone="error">{parsed.error}</Notice>}
        {!token.trim() && <Notice tone="info">Paste a JWT to decode its header and payload.</Notice>}

        {parsed.ok && (
          <>
            <Page className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 text-xs">
              <span><span className="text-d-muted">Algorithm </span><span className="font-mono font-semibold">{parsed.alg}</span></span>
              <span className={`font-semibold ${statusTone}`}>{statusText}</span>
              {parsed.date && <span className="text-d-muted">Expires {parsed.date}</span>}
            </Page>

            <JsonBlock title="Header" value={parsed.header} />
            <JsonBlock title="Payload" value={parsed.payload} />
          </>
        )}
        </>}
      </Column>
    </Scroll>
  )
}

function JsonBlock({ title, value }: { title: string; value: string }) {
  return (
    <Page className="flex flex-col gap-2 p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-d-muted">{title}</span>
        <CopyBtn value={value} />
      </div>
      <pre className="max-h-64 overflow-auto rounded-d bg-d-surface p-3 font-mono text-xs leading-relaxed">{value}</pre>
    </Page>
  )
}

const PRIVACY = ['Keys and secrets stay in this browser tab and are never uploaded.', 'Kunci dan secret hanya ada di tab browser ini dan tidak pernah diunggah.']

function BuildPane({ onUse }: { onUse: (token: string) => void }) {
  const tx = useInlineText()
  const [alg, setAlg] = useState<HsAlg>('HS256')
  const [header, setHeader] = useState('{\n  "typ": "JWT"\n}')
  const [payload, setPayload] = useState('{\n  "sub": "1234567890",\n  "name": "Ada"\n}')
  const [secret, setSecret] = useState('')
  const [out, setOut] = useState<{ key: string; token: string; error: string } | null>(null)
  const key = [alg, header, payload, secret].join('\u0000')

  useEffect(() => {
    let live = true
    buildJwt(header, payload, alg, secret).then((r) => {
      if (live) setOut({ key, token: r.ok ? r.token : '', error: r.ok ? '' : r.error })
    })
    return () => { live = false }
  }, [alg, header, payload, secret, key])

  const addClaim = (name: string, value: number) => {
    try {
      const o = JSON.parse(payload) as Record<string, unknown>
      if (o && typeof o === 'object' && !Array.isArray(o)) setPayload(JSON.stringify({ ...o, [name]: value }, null, 2))
    } catch { /* invalid JSON: leave as is */ }
  }
  const cur = out && out.key === key ? out : null
  const warns = secretWarnings(alg, secret)

  return (
    <>
      <Notice tone="info">{tx('Signs a JWT with HMAC (HS256/384/512). It does not sign with RSA or ECDSA private keys.', 'Menandatangani JWT dengan HMAC (HS256/384/512). Tidak menandatangani dengan kunci privat RSA atau ECDSA.')}</Notice>
      <Page className="space-y-3 p-4">
        <Seg<HsAlg> value={alg} onChange={setAlg} label={tx('Algorithm', 'Algoritma')} options={HS_ALGS.map((a) => ({ value: a, label: a }))} />
        <Field id="jwt-h" label="Header (JSON)" hint={tx(`alg is forced to ${alg}`, `alg dipaksa menjadi ${alg}`)}>
          <TextArea id="jwt-h" mono spellCheck={false} className="min-h-[72px]" value={header} onChange={(e) => setHeader(e.target.value)} />
        </Field>
        <Field id="jwt-p" label="Payload (JSON)">
          <TextArea id="jwt-p" mono spellCheck={false} className="min-h-[120px]" value={payload} onChange={(e) => setPayload(e.target.value)} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => addClaim('iat', nowSec())}>iat = now</Chip>
          <Chip on={false} onClick={() => addClaim('exp', nowSec() + 3600)}>exp = now + 1h</Chip>
          <Chip on={false} onClick={() => addClaim('nbf', nowSec())}>nbf = now</Chip>
        </div>
        <Field id="jwt-s" label="Secret" hint={tx(...PRIVACY as [string, string])}>
          <TextInput id="jwt-s" mono value={secret} onChange={(e) => setSecret(e.target.value)} spellCheck={false} autoComplete="off" />
        </Field>
        {warns.includes('common') && <Notice tone="error">{tx('This secret is a well-known default and is trivial to guess.', 'Secret ini adalah bawaan yang umum dan sangat mudah ditebak.')}</Notice>}
        {warns.some((w) => w.startsWith('short')) && <Notice tone="info">{tx(`Weak secret: use at least ${warns.find((w) => w.startsWith('short'))!.split(':')[1]} random characters for ${alg}.`, `Secret lemah: pakai minimal ${warns.find((w) => w.startsWith('short'))!.split(':')[1]} karakter acak untuk ${alg}.`)}</Notice>}
        <Notice tone="info">{tx('Never accept alg "none": it means no signature. A verifier must pick the algorithm itself, not trust the token header.', 'Jangan pernah menerima alg "none": artinya tanpa tanda tangan. Verifier harus menentukan algoritma sendiri, bukan percaya header token.')}</Notice>
      </Page>
      {cur?.error && <Notice tone="error">{cur.error}</Notice>}
      {cur?.token && (
        <Page className="flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-d-muted">Token</span>
            <CopyBtn value={cur.token} />
          </div>
          <pre className="whitespace-pre-wrap break-all rounded-d bg-d-surface p-3 font-mono text-xs leading-relaxed">{cur.token}</pre>
          <div><Btn variant="secondary" size="sm" onClick={() => onUse(cur.token)}>{tx('Verify this token', 'Verifikasi token ini')}</Btn></div>
        </Page>
      )}
    </>
  )
}

function VerifyPane({ token, setToken }: { token: string; setToken: (v: string) => void }) {
  const tx = useInlineText()
  const [keyText, setKeyText] = useState('')
  const [res, setRes] = useState<{ key: string; r: VerifyResult } | null>(null)
  const alg = useMemo(() => {
    try { return String((JSON.parse(atob(token.trim().split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))) as { alg?: string }).alg ?? '') } catch { return '' }
  }, [token])
  const hs = alg.startsWith('HS')
  const key = token + '\u0000' + keyText

  useEffect(() => {
    if (!token.trim() || (!keyText.trim() && alg.toLowerCase() !== 'none')) return
    let live = true
    const k = hs ? { secret: keyText } : keyText.trim().startsWith('{') ? parseJwk(keyText) : { pem: keyText }
    verifyJwt(token, k).then((r) => { if (live) setRes({ key, r }) })
    return () => { live = false }
  }, [token, keyText, hs, alg, key])

  const cur = res && res.key === key && token.trim() ? res.r : null
  return (
    <>
      <Notice tone="info">{tx('Checks the signature only (HS, RS, ES 256/384/512). It does not check exp, nbf, issuer or audience.', 'Hanya memeriksa tanda tangan (HS, RS, ES 256/384/512). Tidak memeriksa exp, nbf, issuer, atau audience.')}</Notice>
      <Page className="space-y-3 p-4">
        <Field id="jwt-vt" label="Token">
          <TextArea id="jwt-vt" mono spellCheck={false} className="min-h-[96px] break-all" value={token} onChange={(e) => setToken(e.target.value)} placeholder="eyJhbGciOi…" />
        </Field>
        <Field id="jwt-vk" label={hs ? 'Secret' : tx('Public key (PEM or JWK)', 'Kunci publik (PEM atau JWK)')} hint={alg ? `alg: ${alg}. ` + PRIVACY[tx('0', '1') === '1' ? 1 : 0] : PRIVACY[tx('0', '1') === '1' ? 1 : 0]}>
          {hs ? (
            <TextInput id="jwt-vk" mono value={keyText} onChange={(e) => setKeyText(e.target.value)} spellCheck={false} autoComplete="off" />
          ) : (
            <TextArea id="jwt-vk" mono spellCheck={false} className="min-h-[120px]" value={keyText} onChange={(e) => setKeyText(e.target.value)} placeholder="-----BEGIN PUBLIC KEY-----" />
          )}
        </Field>
      </Page>
      {cur && (cur.valid
        ? <Notice tone="ok">{tx(`Signature valid (${cur.alg}).`, `Tanda tangan valid (${cur.alg}).`)}</Notice>
        : <Notice tone="error">{cur.error ?? tx('Signature does NOT match this key.', 'Tanda tangan TIDAK cocok dengan kunci ini.')}</Notice>)}
    </>
  )
}

function parseJwk(text: string): { jwk?: JsonWebKey; pem?: string } {
  try { return { jwk: JSON.parse(text) as JsonWebKey } } catch { return { pem: text } }
}
