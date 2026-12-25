'use client'

import { useMemo, useState } from 'react'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Seg, Btn, CopyBtn, Section, Notice, Stat } from '@/components/domain/kit'
import { downloadBlob } from '@/lib/image/util'
import { htmlToMarkdown } from '@/lib/text/html-to-md'

const SAMPLE = `<h1>Meeting notes</h1>
<p>Hello <b>team</b>, see the <a href="https://example.com/plan">plan</a> and <i>reply</i> by Friday.</p>
<ul><li>Budget<ul><li>Q1</li><li>Q2</li></ul></li><li>Hiring</li></ul>
<table><tr><th>Item</th><th>Cost</th></tr><tr><td>Laptop</td><td>10</td></tr></table>
<blockquote>Ship small, ship often.</blockquote>`

type Tab = 'paste' | 'html'

export default function RichToMarkdown() {
  const tx = useInlineText()
  const [tab, setTab] = useState<Tab>('html')
  const [html, setHtml] = useState(SAMPLE)
  const [note, setNote] = useState('')

  // Sanitise first (removes scripts, event handlers, comments), then convert with the DOM-free converter.
  const { md, safe } = useMemo(() => {
    const clean = DOMPurify.sanitize(html, { FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form'], FORBID_ATTR: ['onerror', 'onclick'] })
    return { md: htmlToMarkdown(clean), safe: clean }
  }, [html])
  const preview = useMemo(() => DOMPurify.sanitize(marked.parse(md, { async: false }) as string), [md])

  const onPaste = (e: React.ClipboardEvent) => {
    e.preventDefault()
    const h = e.clipboardData.getData('text/html')
    const t = e.clipboardData.getData('text/plain')
    if (h) { setHtml(h); setNote(tx('Read rich text from the clipboard.', 'Teks kaya dibaca dari papan klip.')) }
    else if (t) { setHtml(t.split(/\r?\n/).map((l) => `<p>${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`).join('')); setNote(tx('Clipboard had plain text only (no formatting).', 'Papan klip hanya berisi teks biasa (tanpa format).')) }
  }

  const readClipboard = async () => {
    try {
      const items = await navigator.clipboard.read()
      for (const it of items) {
        if (it.types.includes('text/html')) { setHtml(await (await it.getType('text/html')).text()); setNote(tx('Read rich text from the clipboard.', 'Teks kaya dibaca dari papan klip.')); return }
      }
      setNote(tx('No rich text on the clipboard. Copy from Word, Docs or a web page first.', 'Tidak ada teks kaya di papan klip. Salin dulu dari Word, Docs, atau halaman web.'))
    } catch {
      setNote(tx('The browser blocked clipboard reading. Click the box and press Ctrl+V instead.', 'Peramban memblokir pembacaan papan klip. Klik kotak lalu tekan Ctrl+V.'))
    }
  }

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx('Paste from Word, Google Docs or a web page and get clean Markdown. ', 'Tempel dari Word, Google Docs, atau halaman web dan dapatkan Markdown bersih. ')}
          {tx('It does not fetch images or keep colours, fonts and page layout.', 'Tidak mengunduh gambar atau mempertahankan warna, font, dan tata letak halaman.')}
        </p>
        <Seg label={tx('Input type', 'Jenis input')} value={tab} onChange={setTab} options={[{ value: 'paste', label: tx('Paste rich text', 'Tempel teks kaya') }, { value: 'html', label: tx('Raw HTML', 'HTML mentah') }]} />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            {tab === 'paste' ? (
              <>
                <div
                  role="textbox" aria-multiline="true" tabIndex={0} contentEditable suppressContentEditableWarning
                  aria-label={tx('Paste area: press Ctrl+V here', 'Area tempel: tekan Ctrl+V di sini')}
                  onPaste={onPaste}
                  onBeforeInput={(e) => e.preventDefault()}
                  onKeyDown={(e) => { if (!(e.ctrlKey || e.metaKey) && e.key.length === 1) e.preventDefault() }}
                  className="flex min-h-40 items-center justify-center rounded-d border-2 border-dashed border-d-border bg-d-raised p-4 text-center text-sm text-d-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-d-accent"
                >
                  {tx('Click here, then press Ctrl+V (or Cmd+V) to paste', 'Klik di sini, lalu tekan Ctrl+V (atau Cmd+V) untuk menempel')}
                </div>
                <div><Btn onClick={readClipboard}>{tx('Read clipboard', 'Baca papan klip')}</Btn></div>
              </>
            ) : (
              <Field id="rm-html" label={tx('HTML', 'HTML')}>
                <TextArea id="rm-html" mono rows={14} value={html} onChange={(e) => { setHtml(e.target.value); setNote('') }} />
              </Field>
            )}
            {note && <Notice tone="info">{note}</Notice>}
            <p className="text-xs text-d-muted">{tx('Scripts and event handlers are removed before conversion. Word and Google Docs wrappers are cleaned up.', 'Skrip dan penangan event dibuang sebelum konversi. Pembungkus Word dan Google Docs dibersihkan.')}</p>
          </div>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-3">
              <Stat label={tx('HTML in', 'HTML masuk')} value={html.length.toLocaleString('en-US')} />
              <Stat label={tx('Clean HTML', 'HTML bersih')} value={safe.length.toLocaleString('en-US')} />
              <Stat label="Markdown" value={md.length.toLocaleString('en-US')} />
            </div>
            <Field id="rm-md" label="Markdown">
              <TextArea id="rm-md" mono readOnly rows={12} value={md} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <CopyBtn size="md" value={md} label={tx('Copy Markdown', 'Salin Markdown')} />
              <Btn disabled={!md.trim()} onClick={() => downloadBlob(new Blob([md], { type: 'text/markdown' }), 'converted.md')}>{tx('Download .md', 'Unduh .md')}</Btn>
            </div>
          </div>
        </div>
        <Section title={tx('Rendered preview', 'Pratinjau hasil')}>
          {md.trim()
            ? <div className="max-w-none space-y-3 rounded-d border border-d-border bg-d-raised p-4 text-sm [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:pl-3 [&_code]:font-mono [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_pre]:overflow-auto [&_table]:border [&_td]:border [&_td]:px-2 [&_th]:border [&_th]:px-2 [&_ul]:list-disc" dangerouslySetInnerHTML={{ __html: preview }} />
            : <p className="text-sm text-d-muted">{tx('Nothing to preview yet.', 'Belum ada yang bisa dipratinjau.')}</p>}
        </Section>
      </Column>
    </Scroll>
  )
}
