'use client'

/** Query tester: JSONPath on JSON, XPath and CSS selectors on XML or HTML. Documents are parsed with DOMParser (no scripts run, nothing loads). Nothing is uploaded. */
import { useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextArea, TextInput, Seg, Notice, Section, Chip, Empty } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { query, formatPath } from '@/lib/dev/jsonpath'

type Mode = 'jsonpath' | 'xpath' | 'css'
type DocType = 'xml' | 'html'

interface Found { where: string; text: string }

const EXAMPLES: Record<Mode, { doc: string; q: string }[]> = {
  jsonpath: [
    { doc: '{"store":{"book":[{"title":"Sayings","price":8},{"title":"Swords","price":12},{"title":"Poems","price":5}]}}', q: '$.store.book[?(@.price < 10)].title' },
    { doc: '{"store":{"book":[{"title":"Sayings","price":8},{"title":"Swords","price":12}]}}', q: '$..price' },
  ],
  xpath: [
    { doc: '<catalog><book id="1"><title>Sayings</title></book><book id="2"><title>Swords</title></book></catalog>', q: '//book[@id="2"]/title' },
  ],
  css: [
    { doc: '<ul id="menu"><li class="item">Home</li><li class="item active">Docs</li></ul>', q: 'li.item.active' },
  ],
}

function elementPath(el: Element): string {
  const parts: string[] = []
  let cur: Element | null = el
  while (cur && cur.nodeType === 1) {
    const sameTag = Array.from(cur.parentElement?.children ?? []).filter((c) => c.tagName === cur!.tagName)
    const idx = sameTag.indexOf(cur) + 1
    parts.unshift(`${cur.tagName.toLowerCase()}${sameTag.length > 1 ? `[${idx}]` : ''}`)
    cur = cur.parentElement
  }
  return `/${parts.join('/')}`
}

export default function PathTester({ initialState }: ToolProps) {
  const tx = useInlineText()
  const [mode, setMode] = useState<Mode>(() => {
    const saved = initialState?.mode
    return saved === 'xpath' || saved === 'css' ? saved : 'jsonpath'
  })
  const [docType, setDocType] = useState<DocType>('xml')
  const [doc, setDoc] = useState(EXAMPLES.jsonpath[0].doc)
  const [q, setQ] = useState(EXAMPLES.jsonpath[0].q)

  const switchMode = (m: Mode) => {
    setMode(m)
    setDoc(EXAMPLES[m][0].doc)
    setQ(EXAMPLES[m][0].q)
    if (m === 'jsonpath') setDocType('xml')
  }

  const result = useMemo((): { found: Found[]; error: string } => {
    if (!q.trim()) return { found: [], error: tx('Enter a query.', 'Masukkan kueri.') }
    try {
      if (mode === 'jsonpath') {
        let parsed: unknown
        try { parsed = JSON.parse(doc) } catch (e) { return { found: [], error: `${tx('Document is not valid JSON', 'Dokumen bukan JSON yang valid')}: ${(e as Error).message}` } }
        const r = query(parsed, q)
        if (!r.ok) return { found: [], error: r.error }
        return { found: r.hits.map((h) => ({ where: formatPath(h.path), text: JSON.stringify(h.value) ?? 'undefined' })), error: '' }
      }
      const parser = new DOMParser()
      const parsed = parser.parseFromString(doc, docType === 'html' ? 'text/html' : 'application/xml')
      if (docType === 'xml' && parsed.getElementsByTagName('parsererror').length) {
        return { found: [], error: tx('The XML is not well formed. Switch to HTML or fix the markup.', 'XML tidak well-formed. Ganti ke HTML atau perbaiki markup.') }
      }
      if (mode === 'css') {
        const els = Array.from(parsed.querySelectorAll(q))
        return { found: els.map((el) => ({ where: elementPath(el), text: el.outerHTML.slice(0, 200) })), error: '' }
      }
      const snap = parsed.evaluate(q, parsed, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null)
      const found: Found[] = []
      for (let i = 0; i < snap.snapshotLength && i < 500; i++) {
        const node = snap.snapshotItem(i)!
        if (node.nodeType === 1) found.push({ where: elementPath(node as Element), text: (node as Element).outerHTML.slice(0, 200) })
        else found.push({ where: `node ${i + 1}`, text: (node.nodeValue ?? node.textContent ?? '').slice(0, 200) })
      }
      return { found, error: '' }
    } catch (e) {
      return { found: [], error: `${tx('Query error', 'Galat kueri')}: ${(e as Error).message}` }
    }
  }, [mode, doc, docType, q, tx])

  const modes: { value: Mode; label: string }[] = [
    { value: 'jsonpath', label: 'JSONPath' },
    { value: 'xpath', label: 'XPath' },
    { value: 'css', label: 'CSS selector' },
  ]

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-d-muted">
            {tx('Test a JSONPath, XPath or CSS selector against a document and see every match with its path.', 'Uji JSONPath, XPath, atau selector CSS terhadap dokumen dan lihat setiap hasil beserta path-nya.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('JSONPath supports a subset (no slices or unions). Documents are parsed in the page without running scripts or loading resources. Nothing is uploaded.', 'JSONPath mendukung subset (tanpa slice atau union). Dokumen di-parse di halaman tanpa menjalankan skrip atau memuat sumber daya. Tidak ada yang diunggah.')}
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-6">
            <Section title={tx('Query', 'Kueri')}>
              <Seg label={tx('Query language', 'Bahasa kueri')} value={mode} onChange={switchMode} options={modes} className="flex-wrap self-start" />
              {mode !== 'jsonpath' && (
                <Seg
                  label={tx('Document type', 'Jenis dokumen')}
                  value={docType}
                  onChange={setDocType}
                  options={[{ value: 'xml', label: 'XML' }, { value: 'html', label: 'HTML' }]}
                  className="self-start"
                />
              )}
              <Field id="pt-q" label={tx('Selector or path', 'Selector atau path')}>
                <TextInput id="pt-q" mono value={q} onChange={(e) => setQ(e.target.value)} spellCheck={false} autoComplete="off" />
              </Field>
              <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
                {EXAMPLES[mode].map((ex) => (
                  <Chip key={ex.q} on={q === ex.q && doc === ex.doc} onClick={() => { setQ(ex.q); setDoc(ex.doc) }}>{ex.q}</Chip>
                ))}
              </div>
            </Section>
            <Field id="pt-doc" label={mode === 'jsonpath' ? tx('JSON document', 'Dokumen JSON') : tx('Document', 'Dokumen')}>
              <TextArea id="pt-doc" mono rows={10} spellCheck={false} value={doc} onChange={(e) => setDoc(e.target.value)} />
            </Field>
          </div>

          <div className="mt-6 flex flex-col gap-3 lg:mt-0" aria-live="polite">
            {result.error && <Notice tone="error">{result.error}</Notice>}
            {!result.error && result.found.length === 0 && (
              <Empty title={tx('No matches', 'Tidak ada hasil')}>{tx('The query ran, but nothing matched.', 'Kueri berjalan, tetapi tidak ada yang cocok.')}</Empty>
            )}
            {!result.error && result.found.length > 0 && (
              <>
                <p className="text-sm font-medium">{tx('Matches', 'Hasil')}: {result.found.length}</p>
                <ol className="flex flex-col gap-2">
                  {result.found.map((f, i) => (
                    <li key={`${f.where}-${i}`} className="rounded-d border border-d-border bg-d-raised p-3">
                      <p className="break-all font-mono text-xs text-d-muted">{f.where}</p>
                      <p className="mt-1 break-all font-mono text-sm">{f.text}</p>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
