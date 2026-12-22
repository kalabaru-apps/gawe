'use client'

/** JWT Decoder — paste a token, see header, payload and expiry at a glance. Decodes only; never verifies. */
import { useEffect, useMemo, useState } from 'react'
import { decodeJwt } from 'jose'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, TextArea, Field, CopyBtn, Notice } from '@/components/domain'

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
