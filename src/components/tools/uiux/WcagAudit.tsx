'use client'

/** WCAG 2.2 A and AA checklist: mark each criterion pass, fail or not applicable, note failures, export PDF or CSV. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Seg, Select, TextInput, TextArea, Btn, Notice, Chip, Stat, Field } from '@/components/domain'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/image/util'
import { toCsv } from '@/lib/documents/csv'
import { useInlineText } from '@/lib/i18n/inline'
import {
  WCAG_CRITERIA, SEVERITIES, type Criterion, type Level, type Result, type Severity, type Status,
  cleanResults, summarize, auditRows, principleOf,
} from '@/lib/uiux/wcag'

type Shot = { name: string; url: string }

const full = (status: Status, severity: Severity = 'serious', note = ''): Result => ({ status, severity, note })
const SAMPLE: Record<string, Result> = {
  '1.1.1': full('fail', 'critical', 'Logo image has no alt text.'),
  '1.3.1': full('pass'),
  '1.4.1': full('pass'),
  '1.4.3': full('fail', 'serious', 'Grey caption text is about 2.9:1 on white.'),
  '2.1.1': full('pass'),
  '2.4.2': full('pass'),
  '2.4.7': full('pass'),
  '2.5.8': full('fail', 'moderate', 'Icon-only close button is 24 px square.'),
  '3.3.2': full('pass'),
  '4.1.2': full('fail', 'serious', 'Custom dropdown exposes no role or state.'),
  '4.1.3': full('na'),
}
const PRINCIPLES: [string, string][] = [
  ['Perceivable', 'Dapat dipersepsi'], ['Operable', 'Dapat dioperasikan'], ['Understandable', 'Dapat dipahami'], ['Robust', 'Robust'],
]

export default function WcagAudit({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [title, setTitle] = useState('')
  const [level, setLevel] = useState<'all' | Level>('all')
  const [results, setResults] = useState<Record<string, Result>>(() => cleanResults(initialState?.results))
  const [shots, setShots] = useState<Record<string, Shot>>({})

  const summary = useMemo(() => summarize(results), [results])

  // Statuses and severities only: notes and screenshots stay in this tab. Ref keeps the effect from re-running when the parent re-renders.
  const emit = useRef(onOutput)
  useEffect(() => { emit.current = onOutput })
  useEffect(() => {
    if (summary.tested === 0) return
    const compact = Object.fromEntries(Object.entries(results).map(([id, r]) => [id, { status: r.status, severity: r.severity }]))
    emit.current({ results: compact }, { summary })
  }, [results, summary])

  const get = (id: string): Result => results[id] ?? full('untested')
  const patch = (id: string, p: Partial<Result>) => setResults((prev) => ({ ...prev, [id]: { ...(prev[id] ?? full('untested')), ...p } }))

  const setShot = (id: string, file: File | undefined) => {
    if (shots[id]) URL.revokeObjectURL(shots[id].url)
    setShots((prev) => {
      const next = { ...prev }
      if (file) next[id] = { name: file.name, url: URL.createObjectURL(file) }
      else delete next[id]
      return next
    })
  }

  const statusOptions: { value: Status; label: string }[] = [
    { value: 'pass', label: tx('Pass', 'Lulus') },
    { value: 'fail', label: tx('Fail', 'Gagal') },
    { value: 'na', label: tx('N/A', 'Tidak berlaku') },
    { value: 'untested', label: tx('Not tested', 'Belum diuji') },
  ]
  const severityLabel: Record<Severity, string> = {
    critical: tx('Critical', 'Kritis'), serious: tx('Serious', 'Serius'), moderate: tx('Moderate', 'Sedang'), minor: tx('Minor', 'Ringan'),
  }

  const visible = WCAG_CRITERIA.filter((c) => level === 'all' || c.level === level)
  const groups = PRINCIPLES.map(([en, idLabel]) => ({
    title: tx(en, idLabel),
    items: visible.filter((c) => principleOf(c.id) === en),
  }))

  const exportCsv = () => {
    const rows = auditRows(results).map((r) => [r.id, r.title, r.level, r.principle, r.status, r.severity, r.note, shots[r.id]?.name ?? ''])
    const csv = toCsv([['No.', 'Criterion', 'Level', 'Principle', 'Status', 'Severity', 'Note', 'Screenshot file'], ...rows])
    downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), 'wcag-22-audit.csv')
  }
  const exportPdf = async () => {
    const { wcagReportPdf } = await import('@/lib/uiux/wcag-pdf')
    const bytes = await wcagReportPdf({ title, date: new Date().toISOString().slice(0, 10) }, results)
    downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), 'wcag-22-audit.pdf')
  }
  const reset = () => {
    if (Object.keys(results).length && !window.confirm(tx('Clear all statuses, notes and screenshots?', 'Hapus semua status, catatan, dan tangkapan layar?'))) return
    Object.values(shots).forEach((s) => URL.revokeObjectURL(s.url))
    setShots({})
    setResults({})
  }

  const row = (c: Criterion) => {
    const r = get(c.id)
    const shot = shots[c.id]
    return (
      <li key={c.id} className="rounded-d border border-d-border bg-d-raised p-3">
        <div className="flex flex-wrap items-start gap-2">
          <span className="font-mono text-xs text-d-muted">{c.id}</span>
          <p className="min-w-0 flex-1 text-sm font-medium">{c.title}</p>
          <span className="rounded border border-d-border px-1.5 text-[11px] text-d-muted">{c.level}</span>
        </div>
        <Seg
          label={`${c.id}`}
          value={r.status}
          onChange={(v) => patch(c.id, { status: v })}
          options={statusOptions}
          className="mt-2 max-w-full [&_button]:h-11 sm:[&_button]:h-8"
        />
        {r.status === 'fail' && (
          <div className="mt-3 flex flex-col gap-3">
            <Field id={`sev-${c.id}`} label={tx('Severity', 'Tingkat keparahan')}>
              <Select id={`sev-${c.id}`} value={r.severity} onChange={(e) => patch(c.id, { severity: e.target.value as Severity })}>
                {SEVERITIES.map((s) => <option key={s} value={s}>{severityLabel[s]}</option>)}
              </Select>
            </Field>
            <Field id={`note-${c.id}`} label={tx('Note (where, what, how to fix)', 'Catatan (lokasi, masalah, cara perbaikan)')}>
              <TextArea id={`note-${c.id}`} rows={2} value={r.note} onChange={(e) => patch(c.id, { note: e.target.value })} />
            </Field>
            {shot ? (
              <div className="flex flex-wrap items-center gap-3">
                <img src={shot.url} alt={tx(`Screenshot for ${c.id}`, `Tangkapan layar untuk ${c.id}`)} className="h-24 rounded-d border border-d-border object-contain" />
                <Btn size="sm" variant="quiet" onClick={() => setShot(c.id, undefined)}>{tx('Remove screenshot', 'Hapus tangkapan layar')}</Btn>
              </div>
            ) : (
              <FilePicker
                accept="image/*"
                label={tx('Add screenshot (optional)', 'Tambah tangkapan layar (opsional)')}
                hint={tx('Stays in this tab, not in the export.', 'Tetap di tab ini, tidak ikut ekspor.')}
                onFiles={(files) => setShot(c.id, files[0])}
              />
            )}
          </div>
        )}
      </li>
    )
  }

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-xl font-semibold">{tx('WCAG 2.2 AA Audit Checklist & Report', 'Checklist Audit WCAG 2.2 AA & Laporan')}</h1>
          <p className="text-sm text-d-muted">{tx('Mark each WCAG 2.2 level A and AA criterion as pass, fail or not applicable, then export a PDF or CSV report.', 'Tandai tiap kriteria WCAG 2.2 level A dan AA sebagai lulus, gagal, atau tidak berlaku, lalu ekspor laporan PDF atau CSV.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not scan your page: you judge each criterion yourself.', 'Alat ini tidak memindai halaman: Anda menilai tiap kriteria sendiri.')}</p>
        </header>

        <Notice tone="info">
          {tx('Checklist aid, not a conformance certificate. Check each criterion against https://www.w3.org/TR/WCAG22/ before you claim compliance.', 'Alat bantu checklist, bukan sertifikat kepatuhan. Periksa tiap kriteria di https://www.w3.org/TR/WCAG22/ sebelum mengklaim kepatuhan.')}
        </Notice>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => { setTitle(tx('Sample landing page', 'Contoh halaman utama')); setResults(SAMPLE) }}>{tx('Try an example', 'Coba contoh')}</Chip>
        </div>

        <Field id="wcag-title" label={tx('Page or product audited (optional)', 'Halaman atau produk yang diaudit (opsional)')}>
          <TextInput id="wcag-title" value={title} onChange={(e) => setTitle(e.target.value)} autoComplete="off" />
        </Field>

        <div role="progressbar" aria-label={tx('Criteria tested', 'Kriteria yang sudah diuji')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={summary.percent} className="h-2 overflow-hidden rounded-full bg-d-border">
          <div className="h-full bg-d-accent transition-[width]" style={{ width: `${summary.percent}%` }} />
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Stat label={tx('Tested', 'Diuji')} value={`${summary.tested} / ${summary.total}`} note={`${summary.percent}%`} />
          <Stat label={tx('Pass rate', 'Tingkat lulus')} value={summary.passRate === null ? '-' : `${summary.passRate}%`} note={tx('of pass + fail', 'dari lulus + gagal')} />
          <Stat label={tx('Fail', 'Gagal')} value={summary.fail} note={`${tx('Level A', 'Level A')}: ${summary.failA} · ${tx('AA', 'AA')}: ${summary.failAA}`} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Seg
            label={tx('Show level', 'Tampilkan level')}
            value={level}
            onChange={setLevel}
            options={[{ value: 'all', label: tx('All', 'Semua') }, { value: 'A', label: 'A' }, { value: 'AA', label: 'AA' }]}
          />
          <div className="flex flex-wrap gap-2">
            <Btn onClick={exportCsv}>{tx('Export CSV', 'Ekspor CSV')}</Btn>
            <Btn variant="primary" onClick={exportPdf}>{tx('Export PDF', 'Ekspor PDF')}</Btn>
            <Btn variant="danger" onClick={reset}>{tx('Reset', 'Reset')}</Btn>
          </div>
        </div>

        {groups.map((g) => (
          <Section key={g.title} title={g.title}>
            <ul className="flex flex-col gap-2">{g.items.map(row)}</ul>
          </Section>
        ))}
      </Column>
    </Scroll>
  )
}
