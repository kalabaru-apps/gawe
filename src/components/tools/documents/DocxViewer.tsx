'use client'

// Word (.docx) viewer. Shows the document in a sandboxed frame with no scripts, exports Markdown, plain text and HTML.
// mammoth only reads the file: macros, scripts and embedded objects are never run.
import { useEffect, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Btn, CopyBtn, Notice, Stat } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, baseName } from '@/lib/image/util'
import { htmlToMarkdown, htmlToText } from '@/lib/documents/docx-md'

type Doc = { name: string; html: string; md: string; txt: string; warnings: string[]; words: number }
type Tab = 'page' | 'md' | 'txt'

async function convert(name: string, buf: ArrayBuffer): Promise<Doc> {
  const lib = await import('@/lib/documents/docx')
  const r = await lib.convertDocx(buf)
  const txt = htmlToText(r.html)
  return { name, html: r.html, md: htmlToMarkdown(r.html), txt, warnings: r.warnings, words: txt.split(/\s+/).filter(Boolean).length }
}

export default function DocxViewer({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [doc, setDoc] = useState<Doc | null>(null)
  const [srcDoc, setSrcDoc] = useState('')
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>(initialState?.tab === 'md' || initialState?.tab === 'txt' ? initialState.tab : 'page')

  // Settings only: document text never goes to history.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => {
    emit.current({ tab }, { words: doc?.words ?? 0 })
  }, [tab, doc])

  async function show(name: string, buf: ArrayBuffer) {
    try {
      const d = await convert(name, buf)
      const lib = await import('@/lib/documents/docx')
      setSrcDoc(lib.previewDoc(d.html))
      setDoc(d)
      setError('')
    } catch {
      setDoc(null)
      setError(tx('This file is not a readable .docx. Check that it opens in Word.', 'File ini bukan .docx yang bisa dibaca. Pastikan bisa dibuka di Word.'))
    }
  }

  // Worked example on first open, so the screen is never empty. Built once; if it fails the file picker still works.
  useEffect(() => {
    let live = true
    import('@/lib/documents/docx')
      .then((l) => l.sampleDocx().then((buf) => convert('sample.docx', buf)).then(async (d) => {
        if (live) { setSrcDoc(l.previewDoc(d.html)); setDoc(d) }
      }))
      .catch(() => undefined)
    return () => { live = false }
  }, [])

  const base = doc ? baseName(doc.name) : 'document'

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Opens a .docx and shows it as a page. Exports Markdown, plain text or HTML.',
              'Membuka .docx dan menampilkannya sebagai halaman. Ekspor ke Markdown, teks biasa, atau HTML.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'It does not edit or save the Word file. Macros, scripts and embedded objects are never run. Nothing is uploaded.',
              'Tidak mengedit atau menyimpan file Word. Makro, skrip, dan objek tertanam tidak pernah dijalankan. Tidak ada yang diunggah.',
            )}
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <Section title={tx('Input', 'Masukan')}>
            <FilePicker
              accept=".docx"
              label={tx('Open a Word file', 'Buka file Word')}
              hint={tx('.docx only. Drop, click, or paste.', 'Hanya .docx. Seret, klik, atau tempel.')}
              onFiles={(f) => { f[0].arrayBuffer().then((b) => show(f[0].name, b)) }}
            />
            {error && <Notice tone="error">{error}</Notice>}
            {doc && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Stat label={tx('Words', 'Kata')} value={doc.words} />
                  <Stat label={tx('Notes from reader', 'Catatan pembaca')} value={doc.warnings.length} />
                </div>
                {doc.warnings.length > 0 && (
                  <Notice tone="info">
                    <ul className="list-disc pl-4">
                      {doc.warnings.map((w, i) => <li key={i}>{w}</li>)}
                    </ul>
                  </Notice>
                )}
                <p className="text-xs text-d-muted">{tx(`Showing ${doc.name}`, `Menampilkan ${doc.name}`)}</p>
              </>
            )}
          </Section>

          <Section title={tx('Preview and export', 'Pratinjau dan ekspor')}>
            <Seg
              label={tx('View', 'Tampilan')}
              value={tab}
              onChange={setTab}
              options={[
                { value: 'page', label: tx('Page', 'Halaman') },
                { value: 'md', label: 'Markdown' },
                { value: 'txt', label: tx('Plain text', 'Teks biasa') },
              ]}
            />
            {doc && tab === 'page' && (
              <iframe
                title={tx('Word document preview', 'Pratinjau dokumen Word')}
                sandbox=""
                srcDoc={srcDoc}
                className="h-96 w-full rounded-d border border-d-border bg-white"
              />
            )}
            {doc && tab === 'md' && (
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-d border border-d-border bg-d-raised p-3 font-mono text-xs">{doc.md}</pre>
            )}
            {doc && tab === 'txt' && (
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-d border border-d-border bg-d-raised p-3 font-mono text-xs">{doc.txt}</pre>
            )}
            {doc && (
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" variant="primary" onClick={() => downloadBlob(new Blob([doc.md], { type: 'text/markdown;charset=utf-8' }), `${base}.md`)}>
                  {tx('Download .md', 'Unduh .md')}
                </Btn>
                <Btn size="sm" onClick={() => downloadBlob(new Blob([doc.txt], { type: 'text/plain;charset=utf-8' }), `${base}.txt`)}>
                  {tx('Download .txt', 'Unduh .txt')}
                </Btn>
                <Btn size="sm" onClick={() => downloadBlob(new Blob([srcDoc], { type: 'text/html;charset=utf-8' }), `${base}.html`)}>
                  {tx('Download .html', 'Unduh .html')}
                </Btn>
                <CopyBtn value={doc.md} label={tx('Copy Markdown', 'Salin Markdown')} />
              </div>
            )}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
