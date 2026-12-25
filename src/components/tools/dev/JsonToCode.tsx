'use client'

/** JSON to types: paste a JSON sample, get TypeScript, Zod, Go, Rust, Python or Kotlin types. Runs in the browser; the sample is never sent anywhere. */
import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextArea, TextInput, Seg, Btn, CopyBtn, Chip, Notice, Section } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { emit, infer, parseSample, LANGS, type Lang } from '@/lib/dev/json-types'

const SAMPLE = `{
  "id": 1,
  "name": "Ana",
  "email": "ana@example.com",
  "tags": ["admin", "beta"],
  "address": { "city": "Jakarta", "zip": null }
}`

const EXAMPLES: { label: string; json: string }[] = [
  { label: 'Users list', json: '{"users":[{"id":1,"name":"Ana","email":"ana@example.com"},{"id":2,"name":"Budi"}]}' },
  { label: 'Mixed array', json: '{"values":[1,2.5,"three",true,null]}' },
  { label: 'Nested object', json: '{"order":{"id":"A-1","total":125000,"items":[{"sku":"X1","qty":2}],"paid":false}}' },
]

const EXT: Record<Lang, string> = { ts: 'ts', zod: 'ts', go: 'go', rust: 'rs', python: 'py', kotlin: 'kt' }

export default function JsonToCode({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const [lang, setLang] = useState<Lang>(() => {
    const saved = initialState?.lang
    return LANGS.some((l) => l.id === saved) ? (saved as Lang) : 'ts'
  })
  const [rootName, setRootName] = useState(typeof initialState?.rootName === 'string' && initialState.rootName ? initialState.rootName : 'Root')

  // Settings only (language and root name). The JSON sample itself is not saved.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onOutput({ lang, rootName }, {}) }, [lang, rootName])

  const result = useMemo(() => {
    try {
      const value = parseSample(text)
      return { code: emit(infer(value, rootName || 'Root'), lang, rootName || 'Root'), error: '' }
    } catch (e) {
      return { code: '', error: (e as Error).message }
    }
  }, [text, lang, rootName])

  const fileName = `${rootName || 'Root'}.${EXT[lang]}`

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-d-muted">
            {tx('Paste a JSON sample and get type definitions and schemas for six languages.', 'Tempel contoh JSON dan dapatkan definisi tipe serta skema untuk enam bahasa.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Types are inferred from one sample, so optional fields and unions are guesses. Check them against real data. Nothing leaves this page.', 'Tipe disimpulkan dari satu contoh, jadi field opsional dan union adalah tebakan. Periksa dengan data asli. Tidak ada yang dikirim keluar halaman ini.')}
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-6">
            <Section title={tx('JSON sample', 'Contoh JSON')} actions={<Btn size="sm" variant="quiet" onClick={() => setText('')}>{tx('Clear', 'Hapus')}</Btn>}>
              <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
                {EXAMPLES.map((ex) => (
                  <Chip key={ex.label} on={text === ex.json} onClick={() => setText(ex.json)}>{ex.label}</Chip>
                ))}
              </div>
              <Field id="j2c-json" label={tx('JSON', 'JSON')}>
                <TextArea id="j2c-json" mono rows={12} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
              </Field>
            </Section>

            <Section title={tx('Options', 'Opsi')}>
              <Field id="j2c-root" label={tx('Root type name', 'Nama tipe utama')} hint={tx('Used for the top-level object.', 'Dipakai untuk objek paling atas.')}>
                <TextInput id="j2c-root" value={rootName} onChange={(e) => setRootName(e.target.value)} maxLength={60} />
              </Field>
              <Seg
                label={tx('Output language', 'Bahasa keluaran')}
                value={lang}
                onChange={setLang}
                options={LANGS.map((l) => ({ value: l.id, label: l.label }))}
                className="flex-wrap self-start"
              />
            </Section>
          </div>

          <div className="mt-6 flex flex-col gap-3 lg:mt-0">
            {result.error && <Notice tone="error">{result.error}</Notice>}
            {!result.error && (
              <>
                <Field id="j2c-out" label={tx('Generated code', 'Kode hasil')}>
                  <TextArea id="j2c-out" mono readOnly rows={24} value={result.code} className="min-h-72" />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <CopyBtn value={result.code} label={tx('Copy', 'Salin')} size="md" />
                  <Btn size="md" onClick={() => downloadBlob(new Blob([result.code], { type: 'text/plain' }), fileName)}>
                    {tx('Download', 'Unduh')} .{EXT[lang]}
                  </Btn>
                </div>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
