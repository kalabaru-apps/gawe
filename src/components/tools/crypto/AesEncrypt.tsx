'use client'

/** AES Encrypt/Decrypt — one form: mode, input, key, result. Crypto domain. */
import { useState, type FormEvent } from 'react'
import CryptoJS from 'crypto-js'
import { Eye, EyeOff } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { analytics } from '@/lib/analytics'
import { Scroll, Column, Page, Field, TextArea, TextInput, Seg, Btn, CopyBtn, Notice } from '@/components/domain'

type Mode = 'encrypt' | 'decrypt'

export default function AesEncrypt({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode>((initialState?.mode as Mode) ?? 'encrypt')
  const [text, setText] = useState((initialState?.text as string) ?? '')
  const [key, setKey] = useState('')
  const [show, setShow] = useState(false)
  const [result, setResult] = useState('')
  const [error, setError] = useState('')

  const switchMode = (m: Mode) => { setMode(m); setResult(''); setError('') }

  function run(e: FormEvent) {
    e.preventDefault()
    if (!text || !key) return
    setError('')
    try {
      if (mode === 'encrypt') {
        const out = CryptoJS.AES.encrypt(text, key).toString()
        setResult(out)
        onOutput({ mode }, { encrypted: out.slice(0, 64) })
      } else {
        const plain = CryptoJS.AES.decrypt(text.trim(), key).toString(CryptoJS.enc.Utf8)
        if (!plain) throw new Error(t('crypto.aes_failed', 'Wrong key or invalid ciphertext.'))
        setResult(plain)
        onOutput({ mode }, { decrypted: plain.slice(0, 64) })
      }
      analytics.buttonClick('aes-encrypt', mode)
    } catch (err) {
      setResult('')
      setError(err instanceof Error && err.message ? err.message : t('crypto.aes_failed', 'Wrong key or invalid ciphertext.'))
    }
  }

  return (
    <Scroll>
      <Column width="sm">
        <Seg
          label="Mode"
          value={mode}
          onChange={switchMode}
          options={[{ value: 'encrypt', label: t('crypto.aes_encrypt', 'Encrypt') }, { value: 'decrypt', label: t('crypto.aes_decrypt', 'Decrypt') }]}
          className="self-start"
        />

        <Page>
          <form onSubmit={run} className="flex flex-col gap-4">
            <Field id="aes-text" label={mode === 'encrypt' ? t('crypto.plaintext', 'Plaintext') : t('crypto.ciphertext', 'Ciphertext (Base64)')}>
              <TextArea id="aes-text" mono spellCheck={false} className="min-h-[88px]" value={text} onChange={(e) => setText(e.target.value)} />
            </Field>

            <Field id="aes-key" label={t('crypto.aes_key', 'Secret key')}>
              <div className="flex gap-2">
                <TextInput id="aes-key" type={show ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} className="flex-1" />
                <Btn variant="secondary" className="w-9 px-0" aria-label={show ? 'Hide key' : 'Show key'} aria-pressed={show} onClick={() => setShow((s) => !s)}>
                  {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                </Btn>
              </div>
            </Field>

            <Btn type="submit" variant="primary" disabled={!text || !key} className="w-full">
              {mode === 'encrypt' ? t('crypto.aes_encrypt', 'Encrypt') : t('crypto.aes_decrypt', 'Decrypt')}
            </Btn>
          </form>
        </Page>

        {error && <Notice tone="error">{error}</Notice>}

        {result && (
          <Page className="flex flex-col gap-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-d-muted">{mode === 'encrypt' ? t('crypto.ciphertext', 'Ciphertext') : t('crypto.plaintext', 'Plaintext')}</span>
              <CopyBtn value={result} />
            </div>
            <output className="max-h-40 overflow-auto break-all rounded-d bg-d-surface px-3 py-2 font-mono text-xs leading-relaxed">{result}</output>
          </Page>
        )}
      </Column>
    </Scroll>
  )
}
