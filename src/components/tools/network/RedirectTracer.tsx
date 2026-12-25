'use client'

/**
 * Redirect Chain Tracer. Reads response headers you copied from devtools, one hop per block.
 * Does not send any request.
 */

import { useMemo, useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Btn, Section, Notice, Row, Empty, Chip, CopyBtn } from '@/components/domain/kit'
import { traceRedirects, MAX_HOPS } from '@/lib/network/redirect-trace'

const SAMPLE = `URL: http://example.com/a
HTTP/1.1 301 Moved Permanently
Location: https://example.com/a

HTTP/2 301
location: /a/

HTTP/2 302
Location: https://www.example.com/a/

HTTP/2 200`

const LOOP = `URL: https://example.com/x
HTTP/1.1 302 Found
Location: /y

HTTP/1.1 302 Found
Location: /x

HTTP/1.1 302 Found
Location: /y`

const META = `URL: https://example.com/old
HTTP/1.1 200 OK

<meta http-equiv="refresh" content="0; url=https://example.com/new">`

// Nothing persisted: the pasted headers are the only state and may contain cookies or tokens.
export default function RedirectTracer() {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const trace = useMemo(() => (text.trim() ? traceRedirects(text) : null), [text])

  const kindLabel = (k: string) =>
    ({ http: tx('HTTP redirect', 'Redirect HTTP'), meta: tx('Meta refresh', 'Meta refresh'), final: tx('Final', 'Akhir'), error: tx('Problem', 'Masalah') })[k] ?? k

  const summary = trace
    ? [
        `${tx('Start', 'Awal')}: ${trace.startUrl ?? '-'}`,
        ...trace.hops.map((h) => `${h.index}. ${h.statusClass} ${h.status ?? ''} ${h.target ?? h.requestUrl ?? ''}`.trim()),
        `${tx('Final', 'Akhir')}: ${trace.finalUrl ?? '-'}`,
      ].join('\n')
    : ''

  return (
    <Scroll>
      <Column width="lg">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold text-d-ink">{tx('Redirect Chain Tracer', 'Pelacak Rantai Redirect')}</h1>
          <p className="text-sm text-d-muted">
            {tx(
              'Lists each hop of a redirect chain from response headers you copied from devtools, with loops, HTTP to HTTPS steps and hop count.',
              'Menampilkan setiap hop rantai redirect dari header respons yang Anda salin dari devtools, dengan loop, langkah HTTP ke HTTPS, dan jumlah hop.',
            )}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not fetch any URL. What you paste is the only input.', 'Tool ini tidak mengambil URL apa pun. Yang Anda tempel adalah satu-satunya input.')}
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => setText(SAMPLE)}>{tx('Three redirects, then 200', 'Tiga redirect, lalu 200')}</Chip>
          <Chip on={false} onClick={() => setText(LOOP)}>{tx('Loop', 'Loop')}</Chip>
          <Chip on={false} onClick={() => setText(META)}>{tx('Meta refresh', 'Meta refresh')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 space-y-6 lg:space-y-0">
          <Section title={tx('Input', 'Input')} className="space-y-4">
            <Field
              id="redirect-text"
              label={tx('Response headers per hop', 'Header respons per hop')}
              hint={tx('One block per hop, blank line between blocks. Optional "URL:" line for the first request.', 'Satu blok per hop, pisahkan dengan baris kosong. Baris "URL:" opsional untuk request pertama.')}
            >
              <TextArea id="redirect-text" mono rows={14} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Btn variant="secondary" onClick={() => setText('')}>{tx('Clear', 'Bersihkan')}</Btn>
          </Section>

          <Section title={tx('Chain', 'Rantai')} className="space-y-4">
            {!trace && <Empty title={tx('Paste hops', 'Tempel hop')}>{tx('The chain appears here.', 'Rantai akan tampil di sini.')}</Empty>}
            {trace && (
              <>
                {trace.loop && (
                  <Notice tone="error">
                    {tx('Loop: URL repeats at step', 'Loop: URL berulang pada langkah')} {trace.loop.at + 1}: {trace.loop.url}
                  </Notice>
                )}
                {trace.tooManyHops && (
                  <Notice tone="error">
                    {tx(`More than ${MAX_HOPS} redirects. Browsers and crawlers may give up. Cut the chain to one hop.`, `Lebih dari ${MAX_HOPS} redirect. Browser dan crawler bisa menyerah. Pangkas rantai menjadi satu hop.`)}
                  </Notice>
                )}
                {trace.errors.map((e) => (
                  <Notice key={e} tone="error">{e}</Notice>
                ))}
                <ol className="space-y-2">
                  {trace.hops.map((h) => (
                    <li key={h.index} className="rounded-d border border-d-border p-3 text-sm space-y-1">
                      <div className="font-mono">
                        {h.index}. {h.statusClass} {h.status ?? ''} · {kindLabel(h.kind)}
                      </div>
                      {h.requestUrl && <div className="font-mono break-all text-d-muted">{tx('From', 'Dari')}: {h.requestUrl}</div>}
                      {h.target && <div className="font-mono break-all">{tx('To', 'Ke')}: {h.target}</div>}
                      <div className="text-d-muted">{h.note}</div>
                    </li>
                  ))}
                </ol>
                <Row label={tx('Redirects', 'Jumlah redirect')} value={`${trace.redirectCount} (${tx('limit', 'batas')} ${MAX_HOPS})`} mono />
                <Row label={tx('Final URL', 'URL akhir')} value={trace.finalUrl ?? '-'} mono />
                <Row label={tx('Final status', 'Status akhir')} value={trace.finalStatus !== undefined ? String(trace.finalStatus) : '-'} mono />
                <Row label={tx('HTTP to HTTPS steps', 'Langkah HTTP ke HTTPS')} value={String(trace.httpToHttps)} mono />
                {trace.httpsToHttp > 0 && <Notice tone="error">{tx('HTTPS to HTTP downgrade found.', 'Ditemukan penurunan HTTPS ke HTTP.')}</Notice>}
                <CopyBtn value={summary} label={tx('Copy chain', 'Salin rantai')} size="md" />
              </>
            )}
            {trace && trace.hops.length === 0 && <Notice tone="info">{tx('No hops found. Check the format.', 'Tidak ada hop. Periksa formatnya.')}</Notice>}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
