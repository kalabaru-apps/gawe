'use client'

/** Hash Generator — type or paste, see every digest live. Optional HMAC key and "compare with" checker. */
import { useEffect, useMemo, useState } from 'react'
import CryptoJS from 'crypto-js'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { Scroll, Column, Page, Field, TextArea, TextInput, Seg, CopyBtn, Btn, Notice } from '@/components/domain'

type Case = 'lower' | 'upper'

export default function HashGenerator({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const [input, setInput] = useState((initialState?.input as string) ?? '')
  const [hmacKey, setHmacKey] = useState('')
  const [expected, setExpected] = useState('')
  const [letterCase, setLetterCase] = useState<Case>('lower')

  const rows = useMemo(() => {
    if (!input) return []
    const fmt = (h: string) => (letterCase === 'upper' ? h.toUpperCase() : h)
    const list = [
      { label: 'MD5', value: fmt(CryptoJS.MD5(input).toString()) },
      { label: 'SHA-1', value: fmt(CryptoJS.SHA1(input).toString()) },
      { label: 'SHA-256', value: fmt(CryptoJS.SHA256(input).toString()) },
      { label: 'SHA-512', value: fmt(CryptoJS.SHA512(input).toString()) },
    ]
    if (hmacKey) list.push({ label: 'HMAC-SHA256', value: fmt(CryptoJS.HmacSHA256(input, hmacKey).toString()) })
    return list
  }, [input, letterCase, hmacKey])

  useEffect(() => {
    if (rows.length) onOutput({ input: input.slice(0, 100), hmac: !!hmacKey }, { sha256: rows.find((r) => r.label === 'SHA-256')?.value ?? '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows])

  const want = expected.trim().toLowerCase()
  const match = want && rows.find((r) => r.value.toLowerCase() === want)
  const bytes = input ? new TextEncoder().encode(input).length : 0

  return (
    <Scroll>
      <Column width="md">
        <Page className="flex flex-col gap-4 p-4">
          <Field id="hash-input" label={t('crypto.input', 'Text')} hint={`${bytes} bytes · updates as you type`}>
            <TextArea id="hash-input" mono spellCheck={false} className="min-h-[88px]" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('crypto.input_placeholder', 'Type or paste text…')} />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="hash-hmac" label="HMAC key (optional)">
              <TextInput id="hash-hmac" mono type="password" autoComplete="off" value={hmacKey} onChange={(e) => setHmacKey(e.target.value)} placeholder="secret key" />
            </Field>
            <Field id="hash-expected" label="Compare with (optional)">
              <TextInput id="hash-expected" mono value={expected} onChange={(e) => setExpected(e.target.value)} placeholder="paste a known hash" spellCheck={false} />
            </Field>
          </div>

          <div className="flex items-center justify-between gap-2">
            <Seg
              label="Letter case"
              value={letterCase}
              onChange={setLetterCase}
              options={[{ value: 'lower', label: 'a–f' }, { value: 'upper', label: 'A–F' }]}
            />
            <Btn variant="quiet" size="sm" disabled={!input} onClick={() => setInput('')}>{t('common.clear', 'Clear')}</Btn>
          </div>
        </Page>

        {!input && <Notice tone="info">{t('crypto.empty_prompt', 'Enter text to compute hashes.')}</Notice>}

        {rows.length > 0 && (
          <Page className="flex flex-col p-0">
            {rows.map((r) => (
              <div
                key={r.label}
                className={`flex items-center gap-3 px-4 py-3 ${match && match.label === r.label ? 'bg-emerald-600/10' : ''} border-b border-d-border/70 last:border-b-0`}
              >
                <span className="w-24 shrink-0 text-xs font-semibold text-d-muted">{r.label}</span>
                <output className="min-w-0 flex-1 break-all font-mono text-xs leading-relaxed">{r.value}</output>
                <CopyBtn value={r.value} size="sm" />
              </div>
            ))}
          </Page>
        )}

        {want && (
          match
            ? <Notice tone="ok">Matches {match.label}. The checksum is correct.</Notice>
            : rows.length > 0 && <Notice tone="error">No hash above matches the value you pasted.</Notice>
        )}
      </Column>
    </Scroll>
  )
}
