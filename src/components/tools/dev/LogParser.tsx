'use client'

/** Log parser: nginx access, syslog RFC 3164, JSON lines. Runs in the browser; nothing is uploaded. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Section, Btn, Notice, Stat, Empty, Seg, TextArea, Row } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { parseLogs, filterLogs, logsToCsv } from '@/lib/dev/logs'

const SAMPLE = [
  '203.0.113.5 - - [10/Oct/2026:13:55:36 +0000] "GET /login HTTP/1.1" 200 512',
  '203.0.113.9 - - [10/Oct/2026:13:55:41 +0000] "GET /api/items?page=2 HTTP/1.1" 500 80',
  '203.0.113.5 - - [10/Oct/2026:13:56:02 +0000] "GET /missing HTTP/1.1" 404 146',
  '<27>Oct 10 13:56:10 web01 sshd[811]: Failed password for root from 203.0.113.9',
  '{"time":"2026-10-10T13:57:00Z","level":"error","msg":"database timeout","status":504}',
  'this line matches no format',
].join('\n')

export default function LogParser() {
  const tx = useInlineText()
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const [level, setLevel] = useState('')
  const [err, setErr] = useState('')

  const report = useMemo(() => parseLogs(text), [text])
  const shown = useMemo(() => filterLogs(report.lines, { status, level }), [report, status, level])
  const maxBar = Math.max(1, ...report.timeline.map((t) => t.count))

  const load = async (f: File) => {
    if (f.size > 20 * 1024 * 1024) { setErr(tx('This file is over 20 MB. Cut it down to the time range you need.', 'File ini lebih dari 20 MB. Potong sesuai rentang waktu yang diperlukan.')); return }
    setErr('')
    setText(await f.text())
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Detects nginx access, syslog and JSON-lines logs, then shows a per-minute timeline, filters and top paths and IPs.', 'Mendeteksi log akses nginx, syslog, dan JSON lines, lalu menampilkan grafik per menit, filter, dan jalur serta IP teratas.')}
        </p>
        <p className="text-xs text-d-muted">{tx('It does not send logs anywhere. Syslog has no year, so the current year is used for the timeline.', 'Tidak mengirim log ke mana pun. Syslog tidak memuat tahun, jadi tahun sekarang dipakai untuk grafik.')}</p>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
          <Section title={tx('Logs', 'Log')}>
            <FilePicker accept=".log,.txt,.jsonl,.ndjson,text/plain" label={tx('Load a log file', 'Muat file log')} onFiles={(fs) => fs[0] && load(fs[0])} />
            <TextArea mono rows={10} aria-label={tx('Paste log lines', 'Tempel baris log')} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx('Paste log lines here', 'Tempel baris log di sini')} />
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" onClick={() => { setErr(''); setText(SAMPLE) }}>{tx('Try an example', 'Coba contoh')}</Btn>
              <Btn size="sm" variant="quiet" onClick={() => setText('')}>{tx('Clear', 'Hapus')}</Btn>
            </div>
            {err && <Notice tone="error">{err}</Notice>}
          </Section>

          <Section title={tx('Result', 'Hasil')}>
            {!text.trim() && <Empty title={tx('No logs yet', 'Belum ada log')}>{tx('Paste lines or try the example.', 'Tempel baris atau coba contohnya.')}</Empty>}
            {text.trim() && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <Stat label={tx('Parsed', 'Terbaca')} value={String(report.lines.length)} />
                  <Stat label={tx('Parse errors', 'Gagal baca')} value={String(report.errors)} />
                  <Stat label={tx('Shown', 'Ditampilkan')} value={String(shown.length)} />
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <Seg label={tx('Status', 'Status')} value={status} onChange={setStatus} options={[{ value: '', label: tx('Any', 'Semua') }, { value: '5xx', label: '5xx' }, { value: '4xx', label: '4xx' }, { value: '200', label: '200' }]} />
                  <Seg label={tx('Level', 'Level')} value={level} onChange={setLevel} options={[{ value: '', label: tx('Any', 'Semua') }, { value: 'info', label: 'info' }, { value: 'warn', label: 'warn' }, { value: 'error', label: 'error' }]} />
                </div>
                <div role="img" aria-label={tx('Requests per minute', 'Permintaan per menit')} className="flex h-24 items-end gap-px overflow-hidden">
                  {report.timeline.map((t) => (
                    <div key={t.minute} title={`${t.minute} · ${t.count}`} className="min-w-[2px] flex-1 bg-d-accent" style={{ height: `${(t.count / maxBar) * 100}%` }} />
                  ))}
                </div>
                <p className="text-xs text-d-muted">{report.timeline.length ? `${report.timeline[0].minute} → ${report.timeline[report.timeline.length - 1].minute} (UTC)` : tx('No timestamps found.', 'Tidak ada cap waktu.')}</p>
                <Row label={tx('Top paths', 'Jalur teratas')} value={report.topPaths.map(([p, n]) => `${p} (${n})`).join(', ') || '-'} mono />
                <Row label={tx('Top IPs', 'IP teratas')} value={report.topIps.map(([p, n]) => `${p} (${n})`).join(', ') || '-'} mono />
                <Btn size="sm" onClick={() => downloadBlob(new Blob([logsToCsv(shown)], { type: 'text/csv' }), 'log-lines.csv')}>{tx('Export CSV', 'Ekspor CSV')}</Btn>
              </>
            )}
          </Section>
        </div>

        {shown.length > 0 && (
          <Section title={tx('Lines', 'Baris')}>
            <div className="max-h-96 overflow-auto font-mono text-xs">
              {shown.slice(0, 500).map((l) => (
                <div key={l.line} className="border-t border-d-border py-1">
                  <span className="text-d-muted">{l.line} {l.format} {l.level}</span> {l.message}
                </div>
              ))}
              {shown.length > 500 && <p className="text-d-muted">{tx('First 500 shown. Export CSV for all lines.', '500 pertama ditampilkan. Ekspor CSV untuk semua baris.')}</p>}
            </div>
          </Section>
        )}
      </Column>
    </Scroll>
  )
}
