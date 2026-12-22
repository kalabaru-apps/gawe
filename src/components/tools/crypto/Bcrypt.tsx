'use client'

/** Bcrypt — one compact form: Hash or Verify, result shown inline below. Crypto domain. */
import { useState, type FormEvent } from 'react'
import bcrypt from 'bcryptjs'
import { Eye, EyeOff } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Page, Field, TextInput, Seg, Btn, CopyBtn, Notice } from '@/components/domain'

type Mode = 'hash' | 'verify'

export default function Bcrypt({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode>((initialState?.mode as Mode) ?? 'hash')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [rounds, setRounds] = useState(Number(initialState?.rounds) || 12)
  const [hashInput, setHashInput] = useState('')
  const [result, setResult] = useState<{ hash: string; rounds: number } | null>(null)
  const [match, setMatch] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const switchMode = (m: Mode) => { setMode(m); setResult(null); setMatch(null); setError('') }

  async function run(e: FormEvent) {
    e.preventDefault()
    if (!password || loading) return
    setLoading(true)
    setError('')
    try {
      if (mode === 'hash') {
        const hash = await bcrypt.hash(password, rounds)
        setResult({ hash, rounds })
        analytics.buttonClick('bcrypt', 'hash')
        onOutput({ rounds }, { hash })
      } else {
        if (!hashInput.trim()) return
        const ok = await bcrypt.compare(password, hashInput.trim())
        setMatch(ok)
        analytics.buttonClick('bcrypt', 'verify')
        onOutput({}, { match: ok })
      }
    } catch {
      setError(mode === 'hash' ? t('action.error', 'Could not hash this input') : t('action.error', 'That is not a valid bcrypt hash'))
      setMatch(null)
    } finally {
      setLoading(false)
    }
  }

  const canRun = !!password && (mode === 'hash' || !!hashInput.trim())

  return (
    <Scroll>
      <Column width="sm">
        <Seg
          label="Mode"
          value={mode}
          onChange={switchMode}
          options={[{ value: 'hash', label: t('crypto.bcrypt_hash', 'Hash') }, { value: 'verify', label: t('crypto.bcrypt_verify', 'Verify') }]}
          className="self-start"
        />

        <Page>
          <form onSubmit={run} className="flex flex-col gap-4">
            <Field id="bc-password" label={t('crypto.passphrase', 'Password')}>
              <div className="flex gap-2">
                <TextInput
                  id="bc-password"
                  type={show ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('crypto.passphrase', 'Enter password')}
                  className="flex-1"
                />
                <Btn variant="secondary" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow((s) => !s)} className="w-9 px-0">
                  {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                </Btn>
              </div>
            </Field>

            {mode === 'hash' ? (
              <Field
                id="bc-rounds"
                label={`${t('crypto.bcrypt_rounds', 'Cost')}: ${rounds}`}
                hint={t('crypto.bcrypt_cost_hint', 'Each +1 doubles the work. 12 is a good default; higher is slower and safer.')}
              >
                <input id="bc-rounds" type="range" min={8} max={14} value={rounds} onChange={(e) => setRounds(Number(e.target.value))} className="w-full cursor-pointer accent-d-accent" />
              </Field>
            ) : (
              <Field id="bc-hash" label={t('crypto.bcrypt_hash', 'Bcrypt hash')}>
                <TextInput id="bc-hash" mono value={hashInput} onChange={(e) => setHashInput(e.target.value)} placeholder="$2b$12$…" spellCheck={false} autoComplete="off" />
              </Field>
            )}

            <Btn type="submit" variant="primary" disabled={!canRun || loading} className="w-full">
              {loading
                ? t('common.processing', 'Working…')
                : mode === 'hash' ? t('crypto.bcrypt_hash_action', 'Hash password') : t('crypto.bcrypt_verify_action', 'Check match')}
            </Btn>
          </form>
        </Page>

        {error && <Notice tone="error">{error}</Notice>}

        {mode === 'hash' && result && (
          <Page className="flex flex-col gap-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-d-muted">{t('crypto.bcrypt_result', 'Hash')} · {result.rounds} rounds</span>
              <CopyBtn value={result.hash} />
            </div>
            <output className="break-all rounded-d bg-d-surface px-3 py-2 font-mono text-xs leading-relaxed">{result.hash}</output>
          </Page>
        )}

        {mode === 'verify' && match !== null && (
          <Notice tone={match ? 'ok' : 'error'}>
            {match
              ? t('crypto.bcrypt_match', 'Match: this password produced that hash.')
              : t('crypto.bcrypt_no_match', 'No match: this password does not produce that hash.')}
          </Notice>
        )}
      </Column>
    </Scroll>
  )
}
