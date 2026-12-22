'use client'

/** Password Generator — compact form: output, strength, length, character sets. Crypto domain. */
import { useEffect, useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Page, Btn, CopyBtn, Notice, TextInput } from '@/components/domain'

const SETS = [
  { key: 'lower', label: 'a–z', chars: 'abcdefghijklmnopqrstuvwxyz' },
  { key: 'upper', label: 'A–Z', chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' },
  { key: 'digits', label: '0–9', chars: '0123456789' },
  { key: 'symbols', label: '!@#$', chars: '!@#$%^&*-_+=?' },
] as const
type SetKey = (typeof SETS)[number]['key']

function generatePassword(length: number, charset: string): string {
  const array = new Uint32Array(length)
  crypto.getRandomValues(array)
  return Array.from(array, (n) => charset[n % charset.length]).join('')
}

export default function PasswordGenerator({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const [length, setLength] = useState(Number(initialState?.length) || 20)
  const [on, setOn] = useState<Record<SetKey, boolean>>({ lower: true, upper: true, digits: true, symbols: false })
  const [seed, setSeed] = useState(0) // bump to regenerate with same options

  const charset = SETS.filter((s) => on[s.key]).map((s) => s.chars).join('')
  const password = useMemo(
    () => (charset ? generatePassword(length, charset) : ''),
    // seed is the regenerate trigger; the random output is intentionally not a dependency
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [length, charset, seed],
  )
  const bits = charset ? Math.round(length * Math.log2(charset.length)) : 0
  const strength = bits < 40
    ? { label: t('crypto.strength.weak', 'Weak'), color: 'text-red-600 dark:text-red-400', bar: 'bg-red-600', pct: 'w-1/4' }
    : bits < 80
      ? { label: t('crypto.strength.fair', 'Fair'), color: 'text-amber-600 dark:text-amber-400', bar: 'bg-amber-500', pct: 'w-2/4' }
      : bits < 120
        ? { label: t('crypto.strength.strong', 'Strong'), color: 'text-emerald-600 dark:text-emerald-400', bar: 'bg-emerald-600', pct: 'w-3/4' }
        : { label: t('crypto.strength.very_strong', 'Very strong'), color: 'text-emerald-700 dark:text-emerald-300', bar: 'bg-emerald-700', pct: 'w-full' }

  useEffect(() => {
    if (password) onOutput({ length, sets: SETS.filter((s) => on[s.key]).map((s) => s.key) }, { bits })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [password])

  const toggle = (k: SetKey) => setOn((o) => ({ ...o, [k]: !o[k] }))
  const regenerate = () => { analytics.buttonClick('password-generator', 'regenerate'); setSeed((s) => s + 1) }

  return (
    <Scroll>
      <Column width="sm">
        <Page className="flex flex-col gap-4 p-4">
          <div className="flex items-center gap-2">
            <output aria-live="polite" className="min-w-0 flex-1 break-all rounded-d bg-d-surface px-3 py-2 font-mono text-base leading-snug">
              {password || <span className="text-d-muted">{t('crypto.pick_one_set', 'Pick at least one set')}</span>}
            </output>
            <CopyBtn value={password} size="md" />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className={`font-semibold ${strength.color}`}>{password ? strength.label : '—'}</span>
              <span className="font-mono text-d-muted">{bits} bits</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-d-border" role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={128} aria-valuenow={bits}>
              <div className={`h-full rounded-full transition-all ${password ? `${strength.bar} ${strength.pct}` : 'w-0'}`} />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label htmlFor="pw-length" className="text-xs font-medium">{t('crypto.password_length', 'Length')}</label>
              <TextInput
                id="pw-length-num"
                type="number"
                min={4}
                max={128}
                value={length}
                aria-label="Length in characters"
                onChange={(e) => setLength(Math.min(128, Math.max(4, Number(e.target.value) || 4)))}
                className="h-8 w-20 py-1 text-center font-mono"
              />
            </div>
            <input
              id="pw-length"
              type="range"
              min={4}
              max={128}
              value={length}
              onChange={(e) => setLength(Number(e.target.value))}
              className="w-full cursor-pointer accent-d-accent"
            />
          </div>

          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="sr-only">Character sets</legend>
            {SETS.map((s) => (
              <label
                key={s.key}
                className={`flex h-9 cursor-pointer items-center gap-2 rounded-d border px-3 text-xs transition-colors ${
                  on[s.key] ? 'border-d-accent bg-d-accent/10 text-d-ink' : 'border-d-border text-d-muted hover:bg-d-border/40'
                }`}
              >
                <input type="checkbox" checked={on[s.key]} onChange={() => toggle(s.key)} className="h-3.5 w-3.5 accent-d-accent" />
                <span className="font-mono">{s.label}</span>
              </label>
            ))}
          </fieldset>

          <Btn variant="primary" onClick={regenerate} disabled={!charset} className="w-full">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden /> {t('crypto.regenerate', 'Generate new')}
          </Btn>
        </Page>

        {bits > 0 && bits < 40 && <Notice tone="error">{t('crypto.weak_hint', 'Short or simple passwords are easy to guess. Use at least 16 characters.')}</Notice>}
      </Column>
    </Scroll>
  )
}
