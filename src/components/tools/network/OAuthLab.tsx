'use client'

// OAuth 2.0 & PKCE URL lab. Builds and reads URLs only; it never contacts any server.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Dices } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Select, Section, Btn, Notice, Row, CopyBtn, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import {
  generateVerifier, challengeS256, randomToken, verifierProblem, buildAuthUrl, parseCallback, tokenBody, tokenCurl, checklist,
  type AuthParams,
} from '@/lib/network/oauth'

const RFC_VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'

export default function OAuthLab({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [endpoint, setEndpoint] = useState((initialState?.endpoint as string) ?? 'https://auth.example.com/authorize')
  const [tokenEndpoint, setTokenEndpoint] = useState((initialState?.tokenEndpoint as string) ?? 'https://auth.example.com/token')
  const [clientId, setClientId] = useState('my-client-id')
  const [redirectUri, setRedirectUri] = useState('https://app.example.com/callback')
  const [scope, setScope] = useState('openid profile email')
  const [responseType, setResponseType] = useState('code')
  const [extra, setExtra] = useState('')
  const [method, setMethod] = useState<'S256' | 'plain' | 'none'>('S256')
  const [verifier, setVerifier] = useState(RFC_VERIFIER)
  const [s256, setS256] = useState('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  const [state, setState] = useState('xyz-state-123')
  const [nonce, setNonce] = useState('')
  const [secret, setSecret] = useState('')
  const [cb, setCb] = useState('https://app.example.com/callback?code=SplxlOBeZQQYbYS6WxSbIA&state=xyz-state-123')
  const [len, setLen] = useState('64')

  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => { emit.current({ endpoint, tokenEndpoint }, {}) }, [endpoint, tokenEndpoint])

  useEffect(() => {
    let live = true
    challengeS256(verifier).then((c) => { if (live) setS256(c) })
    return () => { live = false }
  }, [verifier])
  const challenge = method === 'plain' ? verifier : s256

  const newVerifier = () => setVerifier(generateVerifier(Number(len)))
  const problem = verifierProblem(verifier)
  const params: AuthParams = { endpoint, clientId, redirectUri, scope, responseType, state, nonce, challenge, method, extra }
  const url = useMemo(() => buildAuthUrl(params), [endpoint, clientId, redirectUri, scope, responseType, state, nonce, challenge, method, extra]) // eslint-disable-line react-hooks/exhaustive-deps
  const parsed = useMemo(() => (cb.trim() ? parseCallback(cb) : null), [cb])
  const checks = checklist(params, { sentState: state, cbState: parsed ? parsed.state ?? '' : undefined })
  const req = { tokenEndpoint, clientId, clientSecret: secret, redirectUri, code: parsed?.code ?? '<code>', verifier: method === 'none' ? '' : verifier }

  const words: Record<string, string> = {
    flowCode: tx('Authorization code flow.', 'Alur authorization code.'),
    flowMissing: tx('Choose a response type (use code).', 'Pilih response type (gunakan code).'),
    flowImplicit: tx('Implicit flow (token) returns tokens in the URL and is discouraged. Use code with PKCE.', 'Alur implicit (token) mengembalikan token di URL dan tidak disarankan. Pakai code dengan PKCE.'),
    pkceS256: tx('PKCE with S256.', 'PKCE dengan S256.'),
    pkcePlain: tx('PKCE plain: use S256 unless the server cannot.', 'PKCE plain: pakai S256 kecuali server tidak mendukung.'),
    pkceNone: tx('No PKCE: public clients (browser, mobile) should always use it.', 'Tanpa PKCE: klien publik (browser, mobile) sebaiknya selalu memakainya.'),
    redirectOk: tx('Redirect URI is absolute. The server must match it exactly, character for character.', 'Redirect URI absolut. Server harus mencocokkannya persis, karakter demi karakter.'),
    redirectMissing: tx('Redirect URI is empty.', 'Redirect URI kosong.'),
    redirectHttp: tx('Redirect URI uses http outside localhost.', 'Redirect URI memakai http di luar localhost.'),
    redirectWildcard: tx('Wildcards in a redirect URI are unsafe.', 'Wildcard pada redirect URI tidak aman.'),
    redirectFragment: tx('A redirect URI must not contain a fragment.', 'Redirect URI tidak boleh berisi fragment.'),
    redirectRelative: tx('Redirect URI is not an absolute URL.', 'Redirect URI bukan URL absolut.'),
    stateSet: tx('state is set. Compare it with the callback before using the code.', 'state terisi. Bandingkan dengan callback sebelum memakai code.'),
    stateMissing: tx('state is empty: add one to block CSRF.', 'state kosong: tambahkan untuk menahan CSRF.'),
    stateMatch: tx('Callback state matches.', 'state pada callback cocok.'),
    stateMismatch: tx('Callback state does NOT match: reject this response.', 'state pada callback TIDAK cocok: tolak respons ini.'),
    nonceSet: tx('nonce is set for the ID token.', 'nonce terisi untuk ID token.'),
    nonceMissing: tx('openid scope without a nonce: add one and check it in the ID token.', 'Scope openid tanpa nonce: tambahkan dan periksa di ID token.'),
  }

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">{tx('Generates PKCE values, builds an authorization URL, reads a callback URL and drafts the token request.', 'Membuat nilai PKCE, menyusun URL otorisasi, membaca URL callback, dan menyiapkan permintaan token.')}</p>
          <p className="text-xs text-d-muted">{tx('Everything runs in your browser and nothing is sent. It does not log in anywhere or validate tokens. Do not paste real secrets or live codes.', 'Semua berjalan di browser dan tidak ada yang dikirim. Alat ini tidak melakukan login dan tidak memvalidasi token. Jangan tempel secret atau code asli.')}</p>
        </div>

        <div role="group" aria-label={tx('Try an example', 'Coba contoh')} className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => { setVerifier(RFC_VERIFIER); setMethod('S256'); setResponseType('code') }}>{tx('RFC 7636 test vector', 'Vektor uji RFC 7636')}</Chip>
          <Chip on={false} onClick={() => { setResponseType('token'); setMethod('none') }}>{tx('Implicit flow (bad)', 'Alur implicit (buruk)')}</Chip>
          <Chip on={false} onClick={() => { setCb('https://app.example.com/callback?error=access_denied&error_description=User%20cancelled&state=xyz-state-123') }}>{tx('Error callback', 'Callback galat')}</Chip>
          <Chip on={false} onClick={() => { setCb('https://app.example.com/callback#access_token=abc&token_type=bearer&state=xyz-state-123') }}>{tx('Fragment callback', 'Callback fragment')}</Chip>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-6">
            <Section title={tx('1. PKCE values', '1. Nilai PKCE')}>
              <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
                <Field id="o-verifier" label="code_verifier" error={problem ? ({ short: tx('Must be 43 to 128 characters.', 'Harus 43 sampai 128 karakter.'), long: tx('Must be 43 to 128 characters.', 'Harus 43 sampai 128 karakter.'), chars: tx('Only A-Z a-z 0-9 - . _ ~ allowed.', 'Hanya A-Z a-z 0-9 - . _ ~ yang boleh.') } as Record<string, string>)[problem] : undefined}>
                  <TextInput id="o-verifier" mono value={verifier} onChange={(e) => setVerifier(e.target.value)} spellCheck={false} />
                </Field>
                <Field id="o-len" label={tx('Length', 'Panjang')}>
                  <Select id="o-len" value={len} onChange={(e) => setLen(e.target.value)}>{['43', '64', '96', '128'].map((n) => <option key={n}>{n}</option>)}</Select>
                </Field>
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" onClick={newVerifier}><Dices className="h-4 w-4" aria-hidden />{tx('New verifier', 'Verifier baru')}</Btn>
                <CopyBtn value={verifier} label={tx('Copy verifier', 'Salin verifier')} />
              </div>
              <Field id="o-method" label="code_challenge_method">
                <Select id="o-method" value={method} onChange={(e) => setMethod(e.target.value as 'S256' | 'plain' | 'none')}>
                  <option value="S256">S256</option><option value="plain">plain</option><option value="none">{tx('none (no PKCE)', 'none (tanpa PKCE)')}</option>
                </Select>
              </Field>
              {method !== 'none' && <Row label="code_challenge" value={challenge} mono copy />}
              <div className="grid gap-2 sm:grid-cols-2">
                <Field id="o-state" label="state"><div className="flex gap-2"><TextInput id="o-state" mono value={state} onChange={(e) => setState(e.target.value)} /><Btn size="sm" aria-label={tx('Generate state', 'Buat state')} onClick={() => setState(randomToken(16))}><Dices className="h-4 w-4" aria-hidden /></Btn></div></Field>
                <Field id="o-nonce" label="nonce"><div className="flex gap-2"><TextInput id="o-nonce" mono value={nonce} onChange={(e) => setNonce(e.target.value)} /><Btn size="sm" aria-label={tx('Generate nonce', 'Buat nonce')} onClick={() => setNonce(randomToken(16))}><Dices className="h-4 w-4" aria-hidden /></Btn></div></Field>
              </div>
            </Section>

            <Section title={tx('2. Authorization request', '2. Permintaan otorisasi')}>
              <Field id="o-ep" label={tx('Authorize endpoint', 'Endpoint authorize')}><TextInput id="o-ep" mono value={endpoint} onChange={(e) => setEndpoint(e.target.value)} /></Field>
              <Field id="o-cid" label="client_id"><TextInput id="o-cid" mono value={clientId} onChange={(e) => setClientId(e.target.value)} /></Field>
              <Field id="o-ru" label="redirect_uri"><TextInput id="o-ru" mono value={redirectUri} onChange={(e) => setRedirectUri(e.target.value)} /></Field>
              <Field id="o-scope" label="scope" hint={tx('Separate with spaces.', 'Pisahkan dengan spasi.')}><TextInput id="o-scope" mono value={scope} onChange={(e) => setScope(e.target.value)} /></Field>
              <Field id="o-rt" label="response_type"><Select id="o-rt" value={responseType} onChange={(e) => setResponseType(e.target.value)}><option>code</option><option>token</option><option>id_token</option><option>code id_token</option></Select></Field>
              <Field id="o-extra" label={tx('Extra parameters', 'Parameter tambahan')} hint={tx('One key=value per line, for example prompt=login.', 'Satu key=value per baris, misalnya prompt=login.')}><TextArea id="o-extra" mono rows={2} value={extra} onChange={(e) => setExtra(e.target.value)} /></Field>
            </Section>
          </div>

          <div className="flex flex-col gap-6">
            <Section title={tx('Authorization URL', 'URL otorisasi')}>
              {url ? (
                <>
                  <p className="break-all rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px]" data-testid="auth-url">{url}</p>
                  <div><CopyBtn value={url} label={tx('Copy URL', 'Salin URL')} /></div>
                </>
              ) : <Notice tone="error">{tx('The authorize endpoint must be a full URL starting with https://.', 'Endpoint authorize harus URL lengkap yang diawali https://.')}</Notice>}
            </Section>

            <Section title={tx('3. Read the callback', '3. Baca callback')}>
              <Field id="o-cb" label={tx('Pasted redirect URL', 'URL redirect yang ditempel')}><TextArea id="o-cb" mono rows={3} value={cb} onChange={(e) => setCb(e.target.value)} spellCheck={false} /></Field>
              {cb.trim() && !parsed && <Notice tone="error">{tx('This is not a full URL.', 'Ini bukan URL lengkap.')}</Notice>}
              {parsed && (
                <>
                  <dl>
                    <Row label={tx('Found in', 'Ditemukan di')} value={parsed.where === 'fragment' ? tx('fragment (#)', 'fragment (#)') : parsed.where === 'query' ? tx('query (?)', 'query (?)') : tx('nothing', 'tidak ada')} />
                    <Row label="code" value={parsed.code ?? ''} mono />
                    <Row label="state" value={parsed.state ?? ''} mono />
                    <Row label="error" value={parsed.error ?? ''} />
                    <Row label="error_description" value={parsed.errorDescription ?? ''} />
                  </dl>
                  {(parsed.accessToken || parsed.idToken) && <Notice tone="error">{tx('Tokens arrived in the URL: this is the implicit flow. They can leak through history, logs and Referer headers. Switch to code with PKCE.', 'Token datang lewat URL: ini alur implicit. Token bisa bocor lewat riwayat, log, dan header Referer. Pindah ke code dengan PKCE.')}</Notice>}
                  {parsed.error && <Notice tone="error">{tx('The server returned an error. Show the user a safe message; do not echo error_description into the page unescaped.', 'Server mengembalikan galat. Tampilkan pesan aman; jangan menampilkan error_description tanpa di-escape.')}</Notice>}
                </>
              )}
            </Section>

            <Section title={tx('4. Token request', '4. Permintaan token')}>
              <Field id="o-te" label={tx('Token endpoint', 'Endpoint token')}><TextInput id="o-te" mono value={tokenEndpoint} onChange={(e) => setTokenEndpoint(e.target.value)} /></Field>
              <Field id="o-sec" label="client_secret" hint={tx('Leave blank for public clients. Never put a secret in browser or mobile code.', 'Kosongkan untuk klien publik. Jangan taruh secret di kode browser atau mobile.')}><TextInput id="o-sec" mono type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} /></Field>
              <p className="text-xs text-d-muted">Content-Type: application/x-www-form-urlencoded</p>
              <pre className="overflow-x-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px] whitespace-pre-wrap break-all">{tokenBody(req)}</pre>
              <pre className="overflow-x-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px]">{tokenCurl(req)}</pre>
              <div className="flex gap-2"><CopyBtn value={tokenBody(req)} label={tx('Copy body', 'Salin body')} /><CopyBtn value={tokenCurl(req)} label={tx('Copy curl', 'Salin curl')} /></div>
            </Section>

            <Section title={tx('Checklist', 'Daftar periksa')}>
              <ul className="flex flex-col gap-2">
                {checks.map((c) => (
                  <li key={c.key}><Notice tone={c.level === 'ok' ? 'ok' : c.level === 'bad' ? 'error' : 'info'}>{words[c.key]}</Notice></li>
                ))}
              </ul>
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
