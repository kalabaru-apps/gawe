'use client'

/** TOTP — live 6-digit code from a Base32 secret, countdown, copy. For testing and app development. */
import { useEffect, useMemo, useState } from 'react'
import * as OTPAuth from 'otpauth'
import { RefreshCw } from 'lucide-react'
import type { ToolProps } from '@/types'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Page, Field, TextInput, Btn, CopyBtn, Notice } from '@/components/domain'

const DEMO = 'JBSWY3DPEHPK3PXP'

export default function Totp({ onOutput, initialState }: ToolProps) {
  const [secret, setSecret] = useState((initialState?.secret as string) ?? DEMO)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const { code, error } = useMemo(() => {
    const clean = secret.replace(/\s/g, '').toUpperCase()
    if (!clean) return { code: '', error: '' }
    try {
      const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(clean), digits: 6, period: 30, algorithm: 'SHA1' })
      return { code: totp.generate({ timestamp: now }), error: '' }
    } catch {
      return { code: '', error: 'Invalid Base32 secret. Try the example: JBSWY3DPEHPK3PXP' }
    }
  }, [secret, now])

  useEffect(() => {
    if (code) onOutput({ digits: 6 }, { code })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  const remaining = 30 - (Math.floor(now / 1000) % 30)
  const level: 'red' | 'amber' | 'emerald' = remaining <= 5 ? 'red' : remaining <= 10 ? 'amber' : 'emerald'
  const TEXT = { red: 'text-red-600 dark:text-red-400', amber: 'text-amber-600 dark:text-amber-400', emerald: 'text-emerald-600 dark:text-emerald-400' }
  const BAR = { red: 'bg-red-600', amber: 'bg-amber-500', emerald: 'bg-emerald-600' }

  return (
    <Scroll>
      <Column width="sm">
        <Page className="flex flex-col gap-4 p-4">
          <Field id="totp-secret" label="Base32 secret" hint="From the authenticator setup screen or QR code.">
            <TextInput id="totp-secret" mono spellCheck={false} autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={DEMO} />
          </Field>
        </Page>

        {error && <Notice tone="error">{error}</Notice>}

        {code && (
          <Page className="flex flex-col items-center gap-3 p-5">
            <div className="flex items-center gap-3">
              <output aria-live="polite" className={`font-mono text-4xl font-bold tabular-nums tracking-widest ${TEXT[level]}`}>
                {code.slice(0, 3)} {code.slice(3)}
              </output>
              <CopyBtn value={code} size="md" />
            </div>
            <div className="w-full">
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-d-muted">Changes in</span>
                <span className={`font-mono font-semibold ${TEXT[level]}`}>{remaining}s</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-d-border" role="progressbar" aria-label="Seconds until next code" aria-valuemin={0} aria-valuemax={30} aria-valuenow={remaining}>
                <div className={`h-full rounded-full transition-[width] duration-1000 ${BAR[level]}`} style={{ width: `${(remaining / 30) * 100}%` }} />
              </div>
            </div>
          </Page>
        )}

        <Btn variant="secondary" className="w-full" onClick={() => { analytics.buttonClick('totp', 'refresh'); setNow(Date.now()) }}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Refresh
        </Btn>
      </Column>
    </Scroll>
  )
}
