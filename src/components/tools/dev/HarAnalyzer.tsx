'use client'

/** HAR waterfall and audit. Runs on the file in the browser; nothing is sent and no URL is fetched. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Section, Btn, Notice, Stat, Empty, Row } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob, formatBytes } from '@/lib/image/util'
import { analyzeHar, harToCsv, HAR_SAMPLE, type HarFlagKind } from '@/lib/dev/har'

const MAX_BYTES = 50 * 1024 * 1024

export default function HarAnalyzer() {
  const tx = useInlineText()
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const [loadError, setLoadError] = useState('')

  const parsed = useMemo(() => {
    if (!text) return null
    try { return { report: analyzeHar(text) } } catch (e) { return { error: (e as Error).message } }
  }, [text])

  const kindLabel: Record<HarFlagKind, string> = {
    uncompressed: tx('Text not compressed', 'Teks tidak dikompresi'),
    'client-error': tx('Client error (4xx)', 'Galat klien (4xx)'),
    'server-error': tx('Server error (5xx)', 'Galat server (5xx)'),
    'no-cache': tx('No cache headers', 'Tanpa header cache'),
  }

  const load = async (f: File) => {
    setLoadError('')
    if (f.size > MAX_BYTES) { setLoadError(tx('This file is over 50 MB.', 'File ini lebih dari 50 MB.')); return }
    setName(f.name)
    setText(await f.text())
  }

  const report = parsed && 'report' in parsed ? parsed.report : null
  const error = loadError || (parsed && 'error' in parsed ? parsed.error : '')

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Shows each request in a HAR file as a waterfall with timing, size and audit flags.', 'Menampilkan tiap permintaan di file HAR sebagai waterfall dengan waktu, ukuran, dan temuan audit.')}
        </p>
        <p className="text-xs text-d-muted">
          {tx('It does not upload the file or fetch any URL in it. Export a HAR from the browser Network tab.', 'Tidak mengunggah file dan tidak mengambil URL di dalamnya. Ekspor HAR dari tab Network browser.')}
        </p>

        <Section title={tx('Open a HAR file', 'Buka file HAR')}>
          <FilePicker accept=".har,application/json" label={tx('Choose a .har file', 'Pilih file .har')} onFiles={(fs) => fs[0] && load(fs[0])} />
          <div className="flex flex-wrap items-center gap-2">
            <Btn size="sm" onClick={() => { setLoadError(''); setName('sample.har'); setText(HAR_SAMPLE) }}>{tx('Load sample', 'Muat contoh')}</Btn>
            {name && <span className="text-xs text-d-muted">{name}</span>}
          </div>
          {error && <Notice tone="error">{tx('This is not a readable HAR file.', 'Ini bukan file HAR yang bisa dibaca.')} {error}</Notice>}
        </Section>

        {!report && <Empty title={tx('No file open', 'Belum ada file')}>{tx('Choose a HAR file or load the sample.', 'Pilih file HAR atau muat contoh.')}</Empty>}

        {report && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label={tx('Requests', 'Permintaan')} value={String(report.rows.length)} />
              <Stat label={tx('Transferred', 'Ditransfer')} value={formatBytes(report.totalBytes)} />
              <Stat label={tx('Span', 'Rentang')} value={`${Math.round(report.spanMs)} ms`} />
              <Stat label={tx('Third-party hosts', 'Host pihak ketiga')} value={String(report.thirdPartyHosts.length)} note={report.firstParty} />
            </div>

            <Section title={tx('Waterfall', 'Waterfall')} actions={
              <Btn size="sm" onClick={() => downloadBlob(new Blob([harToCsv(report.rows)], { type: 'text/csv' }), 'har-requests.csv')}>{tx('Export CSV', 'Ekspor CSV')}</Btn>
            }>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="text-d-muted">
                    <tr><th className="py-1 pr-2">#</th><th className="pr-2">{tx('Method', 'Metode')}</th><th className="pr-2">{tx('Status', 'Status')}</th><th className="pr-2">{tx('Size', 'Ukuran')}</th><th className="pr-2">{tx('Time', 'Waktu')}</th><th className="w-1/2">{tx('Timing', 'Waktu muat')}</th></tr>
                  </thead>
                  <tbody>
                    {report.rows.map((r) => (
                      <tr key={r.index} className="border-t border-d-border align-top">
                        <td className="py-1 pr-2">{r.index + 1}</td>
                        <td className="pr-2">{r.method}</td>
                        <td className="pr-2">{r.status || '-'}</td>
                        <td className="pr-2">{formatBytes(r.bytes)}</td>
                        <td className="pr-2">{Math.round(r.time)} ms</td>
                        <td>
                          <div className="relative h-3 bg-d-raised" title={r.url}>
                            <div className="absolute h-3 bg-d-accent" style={{ left: `${r.left}%`, width: `${Math.max(r.width, 0.5)}%` }} />
                          </div>
                          <div className="truncate text-d-muted" title={r.url}>{r.host}{r.third ? ` · ${tx('third-party', 'pihak ketiga')}` : ''}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
              <Section title={tx('Audit flags', 'Temuan audit')}>
                {report.flags.length === 0 && <Notice tone="ok">{tx('No flags.', 'Tidak ada temuan.')}</Notice>}
                <ul className="flex flex-col gap-1 text-sm">
                  {report.flags.map((f, i) => (
                    <li key={`${f.index}-${i}`}>
                      <span className="font-mono">#{f.index + 1}</span> {kindLabel[f.kind]}
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-d-muted">{tx('Uncompressed: text at least 1 KB with no gzip, br, deflate or zstd. No cache: a 200 response without Cache-Control or Expires.', 'Tidak dikompresi: teks minimal 1 KB tanpa gzip, br, deflate, atau zstd. Tanpa cache: respons 200 tanpa Cache-Control atau Expires.')}</p>
              </Section>
              <Section title={tx('Slowest requests', 'Permintaan terlambat')}>
                {report.slowest.map((r) => (
                  <Row key={r.index} label={`#${r.index + 1} ${r.method}`} value={`${Math.round(r.time)} ms · ${r.url}`} mono />
                ))}
                <p className="text-xs text-d-muted">{tx('Third-party hosts', 'Host pihak ketiga')}: {report.thirdPartyHosts.join(', ') || '-'}</p>
              </Section>
            </div>
          </>
        )}
      </Column>
    </Scroll>
  )
}
