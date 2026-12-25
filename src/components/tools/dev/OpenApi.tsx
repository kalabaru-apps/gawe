'use client'

/** OpenAPI inspector: lists operations, resolves local $ref, flags common problems and generates TypeScript types for component schemas. Nothing is uploaded. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Field, TextArea, Btn, CopyBtn, Notice, Section, Empty, Stat } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { parseSpec, listOperations, checkDoc, toTypeScript, SAMPLE_OPENAPI, type Doc } from '@/lib/dev/openapi'

const MAX_BYTES = 5 * 1024 * 1024

export default function OpenApi() {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE_OPENAPI)
  const [fileName, setFileName] = useState('')
  const [loadError, setLoadError] = useState('')

  const load = async (f: File) => {
    setLoadError('')
    if (f.size > MAX_BYTES) { setLoadError(tx('This file is over 5 MB.', 'File ini lebih dari 5 MB.')); return }
    setFileName(f.name)
    setText(await f.text())
  }

  const result = useMemo(() => {
    try {
      const doc: Doc = parseSpec(text)
      return {
        doc,
        error: '',
        ops: listOperations(doc),
        problems: checkDoc(doc),
        ts: toTypeScript(doc),
      }
    } catch (e) {
      return { doc: null, error: (e as Error).message, ops: [], problems: [], ts: '' }
    }
  }, [text])

  const title = result.doc?.info?.title ?? '-'
  const version = result.doc?.info?.version ?? '-'
  const errors = result.problems.filter((p) => p.level === 'error').length
  const warns = result.problems.length - errors
  const fname = `${fileName ? fileName.replace(/\.[^.]+$/, '') : 'openapi'}-types.ts`

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-d-muted">
            {tx('Reads an OpenAPI 3 document (YAML or JSON), lists its operations, flags common problems and writes TypeScript types for its schemas.', 'Membaca dokumen OpenAPI 3 (YAML atau JSON), menampilkan operasinya, menandai masalah umum, dan membuat tipe TypeScript untuk skemanya.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Only local $ref values are resolved. External files are not fetched, and the spec is not sent anywhere.', 'Hanya $ref lokal yang di-resolve. File eksternal tidak diambil, dan spesifikasi tidak dikirim ke mana pun.')}
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4">
            <FilePicker
              accept=".yaml,.yml,.json,application/json,text/yaml"
              onFiles={(files) => load(files[0])}
              label={tx('Load an OpenAPI file', 'Muat file OpenAPI')}
              hint={tx('YAML or JSON, up to 5 MB. Stays on this device.', 'YAML atau JSON, maks. 5 MB. Tetap di perangkat ini.')}
            />
            {loadError && <Notice tone="error">{loadError}</Notice>}
            <Field id="oa-text" label={tx('Or paste the document', 'Atau tempel dokumennya')}>
              <TextArea id="oa-text" mono rows={16} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Btn size="sm" variant="quiet" className="self-start" onClick={() => setText(SAMPLE_OPENAPI)}>{tx('Reset to example', 'Kembali ke contoh')}</Btn>
          </div>

          <div className="mt-6 flex flex-col gap-6 lg:mt-0">
            {result.error && <Notice tone="error">{result.error}</Notice>}
            {result.doc && (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <Stat label={tx('Title', 'Judul')} value={title} tone="serif" />
                  <Stat label={tx('Version', 'Versi')} value={version} tone="mono" />
                  <Stat label={tx('Operations', 'Operasi')} value={result.ops.length} />
                </div>

                <Section title={tx('Operations', 'Operasi')}>
                  {result.ops.length === 0 ? (
                    <Empty title={tx('No operations', 'Tidak ada operasi')}>{tx('The paths object is empty or missing.', 'Objek paths kosong atau tidak ada.')}</Empty>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="text-xs text-d-muted">
                          <tr><th className="py-1 pr-2 font-medium">{tx('Method', 'Metode')}</th><th className="py-1 pr-2 font-medium">{tx('Path', 'Path')}</th><th className="py-1 pr-2 font-medium">operationId</th><th className="py-1 font-medium">{tx('Responses', 'Respons')}</th></tr>
                        </thead>
                        <tbody>
                          {result.ops.map((o) => (
                            <tr key={`${o.method} ${o.path}`} className="border-t border-d-border/70 align-top">
                              <td className="py-1.5 pr-2 font-mono text-xs">{o.method}</td>
                              <td className="py-1.5 pr-2 break-all font-mono text-xs">{o.path}</td>
                              <td className="py-1.5 pr-2 break-all font-mono text-xs">{o.operationId ?? <span className="text-d-muted">-</span>}</td>
                              <td className="py-1.5 font-mono text-xs">{o.responses.join(', ') || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Section>

                <Section title={tx('Checks', 'Pemeriksaan')} actions={<span className="text-xs text-d-muted">{errors} {tx('errors', 'galat')}, {warns} {tx('warnings', 'peringatan')}</span>}>
                  {result.problems.length === 0 ? (
                    <Notice tone="ok">{tx('No problems found by these checks.', 'Tidak ada masalah yang ditemukan oleh pemeriksaan ini.')}</Notice>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {result.problems.map((p, i) => (
                        <li key={i} className="text-sm">
                          <Notice tone={p.level === 'error' ? 'error' : 'info'}>
                            <span className="font-mono text-xs">{p.where}</span>: {p.message}
                          </Notice>
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>

                <Section title={tx('TypeScript types', 'Tipe TypeScript')} actions={<CopyBtn value={result.ts} />}>
                  <pre className="max-h-96 overflow-auto rounded-d bg-d-surface p-3 font-mono text-xs">{result.ts}</pre>
                  <Btn size="sm" className="self-start" onClick={() => downloadBlob(new Blob([result.ts], { type: 'text/plain' }), fname)}>{tx('Download .ts', 'Unduh .ts')}</Btn>
                </Section>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
