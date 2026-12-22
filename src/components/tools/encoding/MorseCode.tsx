'use client'

/** Morse Code — Workbench domain (category = encoding). Encode/decode logic in @/lib/toolkit. */
import { useEffect, useMemo, useState } from 'react'
import { Radio } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { Scroll, Column, Page, Field, TextArea, Seg, CopyBtn } from '@/components/domain'
import { morseEncode, morseDecode } from '@/lib/toolkit'

type Mode = 'encode' | 'decode'

export default function MorseCode({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode>((initialState?.mode as Mode) ?? 'encode')
  const [input, setInput] = useState((initialState?.input as string) ?? '')

  const output = useMemo(() => (mode === 'encode' ? morseEncode(input) : morseDecode(input)), [mode, input])

  useEffect(() => {
    if (input.trim()) onOutput({ mode, input: input.slice(0, 100) }, { output: output.slice(0, 100) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, output])

  return (
    <Scroll>
      <Column width="md">
        <header className="flex items-start gap-3">
          <Radio className="mt-1 h-5 w-5 text-d-muted" aria-hidden />
          <div>
            <h1 className="font-serif text-3xl font-semibold">{t('encoding.morse_code', 'Morse Code')}</h1>
            <p className="mt-1 text-sm text-d-muted">{t('encoding.morse_code_desc', 'Encode text to Morse and decode Morse back. Letters are split by spaces, words by " / ".')}</p>
          </div>
        </header>

        <Seg
          label={t('encoding.morse_mode', 'Mode')}
          value={mode}
          onChange={setMode}
          options={[{ value: 'encode', label: 'Text → Morse' }, { value: 'decode', label: 'Morse → Text' }]}
        />

        <Page>
          <Field id="morse-input" label={mode === 'encode' ? t('encoding.morse_text', 'Text') : t('encoding.morse_code_in', 'Morse code')}>
            <TextArea
              id="morse-input"
              mono={mode === 'decode'}
              spellCheck={false}
              className="min-h-[7rem]"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={mode === 'encode' ? 'SOS' : '... --- ...'}
            />
          </Field>
        </Page>

        <Page>
          <Field id="morse-output" label={mode === 'encode' ? t('encoding.morse_code_out', 'Morse code') : t('encoding.morse_text_out', 'Text')}>
            <TextArea id="morse-output" readOnly mono={mode === 'encode'} className="min-h-[7rem]" value={output} />
          </Field>
          <div className="mt-3 flex justify-end">
            <CopyBtn value={output} />
          </div>
        </Page>
      </Column>
    </Scroll>
  )
}
