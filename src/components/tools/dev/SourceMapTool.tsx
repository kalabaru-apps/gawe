'use client'

/** Source map viewer: decode mappings, unminify stack traces, look up generated positions. Files stay in this tab. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Section, Notice, Seg, TextArea, TextInput, Field, Stat, Chip, Btn } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { encodeVlq, parseSourceMap, parseStack, originalPositionFor, sourceContext, type Decoded, type Frame } from '@/lib/dev/sourcemap'

function exampleMap(): string {
  const segs = [[0, 0, 0, 0, -1], [9, 0, 0, 9, 0], [11, 0, 0, 13, 1], [13, 0, 0, 15, 2], [27, 0, 1, 0, -1], [39, 0, 1, 12, 0]]
  let prev = [0, 0, 0, 0, 0]
  const m = segs.map((s) => {
    const f = [s[0] - prev[0], s[1] - prev[1], s[2] - prev[2], s[3] - prev[3]]
    if (s[4] >= 0) f.push(s[4] - prev[4])
    prev = [s[0], s[1], s[2], s[3], s[4] >= 0 ? s[4] : prev[4]]
    return f.map(encodeVlq).join('')
  }).join(',')
  return JSON.stringify({ version: 3, file: 'min.js', sources: ['src/math.js'], sourcesContent: ['function add(a,b){return a+b}\nconsole.log(add(1,2))'], names: ['add', 'a', 'b'], mappings: m }, null, 2)
}
const EX_STACK = `TypeError: x is not a function
    at n (https://example.com/min.js:1:40)
    at https://example.com/min.js:1:28
add@https://example.com/min.js:1:10`

export default function SourceMapTool() {
  const tx = useInlineText()
  const [raw, setRaw] = useState('')
  const [stack, setStack] = useState('')
  const [base, setBase] = useState<'1' | '0'>('1')
  const [lookLine, setLookLine] = useState('1')
  const [lookCol, setLookCol] = useState('0')
  const [view, setView] = useState<number | null>(null)

  const parsed = useMemo(() => (raw.trim() ? parseSourceMap(raw) : null), [raw])
  const d: Decoded | undefined = parsed?.decoded
  const segCount = useMemo(() => (d ? d.lines.reduce((a, l) => a + l.length, 0) : 0), [d])
  const frames = useMemo(() => parseStack(stack), [stack])
  const off = base === '1' ? 1 : 0

  const look = useMemo(() => {
    if (!d) return null
    const l = Number(lookLine), c = Number(lookCol)
    if (!Number.isInteger(l) || !Number.isInteger(c) || l < 1 || c < 0) return undefined
    const o = originalPositionFor(d, l, c)
    return o ? { o, ctx: sourceContext(d, o.sourceIndex, o.line, 2) } : null
  }, [d, lookLine, lookCol])

  const ctxView = (ctx: ReturnType<typeof sourceContext>) => ctx && (
    <pre className="mt-1 overflow-x-auto rounded-d border border-d-border bg-d-raised p-2 font-mono text-[12px] text-d-ink">
      {ctx.map((c) => `${c.hit ? '>' : ' '} ${String(c.n).padStart(4)}  ${c.text}`).join('\n')}
    </pre>
  )

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">{tx('Reads a source map (.map) and shows where minified stack frames or line:column positions came from in the original source.', 'Membaca source map (.map) dan menunjukkan asal frame stack atau posisi baris:kolom hasil minify di kode sumber asli.')}</p>
        <p className="text-xs text-d-muted">{tx('One map covers one generated file: frames are mapped regardless of their file name. Index maps ("sections") are not supported. Nothing is uploaded.', 'Satu map hanya untuk satu file hasil: frame dipetakan tanpa melihat nama filenya. Index map ("sections") tidak didukung. Tidak ada yang diunggah.')}</p>

        <Section title={tx('1. Source map', '1. Source map')}>
          <FilePicker accept=".map,.json,application/json" label={tx('Load a .map file', 'Muat file .map')} onFiles={(fs) => fs[0] && fs[0].text().then(setRaw)} />
          <TextArea mono rows={6} aria-label={tx('Source map JSON', 'JSON source map')} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder='{"version":3,"sources":[...],"mappings":"..."}' spellCheck={false} />
          <div className="flex flex-wrap gap-2">
            <Chip on={false} onClick={() => { setRaw(exampleMap()); setStack(EX_STACK) }}>{tx('Try an example', 'Coba contoh')}</Chip>
            <Btn size="sm" variant="quiet" onClick={() => { setRaw(''); setStack('') }}>{tx('Clear', 'Hapus')}</Btn>
          </div>
          {parsed?.error && <Notice tone="error">{parsed.error}</Notice>}
          {d && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label={tx('Sources', 'Sumber')} value={d.map.sources.length} />
              <Stat label={tx('Names', 'Nama')} value={d.map.names?.length ?? 0} />
              <Stat label={tx('Generated lines', 'Baris hasil')} value={d.lines.length} />
              <Stat label={tx('Mappings', 'Pemetaan')} value={segCount} />
            </div>
          )}
        </Section>

        {d && (
          <>
            <Section title={tx('2. Unminify a stack trace', '2. Urai stack trace')}>
              <TextArea mono rows={5} aria-label={tx('Stack trace', 'Stack trace')} value={stack} onChange={(e) => setStack(e.target.value)} placeholder="at fn (https://site/app.min.js:1:2345)&#10;fn@https://site/app.min.js:1:2345" spellCheck={false} />
              <div className="flex flex-wrap items-center gap-3">
                <Seg label={tx('Column numbers start at', 'Nomor kolom mulai dari')} value={base} onChange={setBase} options={[{ value: '1', label: tx('Column 1 (browsers)', 'Kolom 1 (browser)') }, { value: '0', label: tx('Column 0', 'Kolom 0') }]} />
              </div>
              <div className="flex flex-col gap-2">
                {frames.map((fr, i) => {
                  if (typeof fr === 'string') return <p key={i} className="font-mono text-xs text-d-muted">{fr}</p>
                  const f = fr as Frame
                  const o = originalPositionFor(d, f.line, f.col - off)
                  return (
                    <div key={i} className="rounded-d border border-d-border bg-d-raised p-3">
                      <p className="font-mono text-[12px] text-d-muted break-all">{f.raw.trim()}</p>
                      {o ? (
                        <>
                          <p className="mt-1 font-mono text-[13px] text-d-ink break-all">{o.name ?? f.fn ?? ''}{o.name || f.fn ? ' ' : ''}<span className="text-d-muted">{tx('at', 'di')}</span> {o.source}:{o.line}:{o.column + 1}</p>
                          <button className="mt-1 text-xs text-d-accent underline focus-visible:outline-2 focus-visible:outline-d-accent" onClick={() => setView(view === i ? null : i)} aria-expanded={view === i}>{view === i ? tx('Hide source', 'Sembunyikan sumber') : tx('Show source', 'Tampilkan sumber')}</button>
                          {view === i && (ctxView(sourceContext(d, o.sourceIndex, o.line, 3)) ?? <p className="mt-1 text-xs text-d-muted">{tx('This map has no sourcesContent for that file.', 'Map ini tidak punya sourcesContent untuk file itu.')}</p>)}
                        </>
                      ) : <p className="mt-1 text-xs text-d-muted">{tx('No mapping at this position (it may belong to another file).', 'Tidak ada pemetaan di posisi ini (mungkin milik file lain).')}</p>}
                    </div>
                  )
                })}
                {!stack.trim() && <p className="text-xs text-d-muted">{tx('Paste a stack trace above. Chrome "at fn (file:line:col)" and Firefox "fn@file:line:col" are both read.', 'Tempel stack trace di atas. Format Chrome "at fn (file:line:col)" dan Firefox "fn@file:line:col" sama-sama dibaca.')}</p>}
              </div>
            </Section>

            <Section title={tx('3. Look up a position', '3. Cari posisi')}>
              <div className="grid grid-cols-2 gap-3 sm:max-w-md">
                <Field id="sm-line" label={tx('Generated line (from 1)', 'Baris hasil (mulai 1)')}><TextInput id="sm-line" inputMode="numeric" value={lookLine} onChange={(e) => setLookLine(e.target.value)} /></Field>
                <Field id="sm-col" label={tx('Generated column (from 0)', 'Kolom hasil (mulai 0)')}><TextInput id="sm-col" inputMode="numeric" value={lookCol} onChange={(e) => setLookCol(e.target.value)} /></Field>
              </div>
              {look === undefined && <Notice tone="error">{tx('Enter a whole line (1 or more) and column (0 or more).', 'Isi baris bulat (1 atau lebih) dan kolom (0 atau lebih).')}</Notice>}
              {look === null && <Notice tone="info">{tx('No mapping at or before that position.', 'Tidak ada pemetaan pada atau sebelum posisi itu.')}</Notice>}
              {look && (
                <div>
                  <p className="font-mono text-[13px] text-d-ink break-all">{look.o.source}:{look.o.line}:{look.o.column + 1}{look.o.name ? `  (${look.o.name})` : ''}</p>
                  {ctxView(look.ctx) ?? <p className="text-xs text-d-muted">{tx('No sourcesContent in this map.', 'Map ini tidak punya sourcesContent.')}</p>}
                </div>
              )}
            </Section>

            <Section title={tx('Sources', 'Sumber')}>
              <ul className="flex flex-col gap-1">
                {d.map.sources.map((s, i) => (
                  <li key={i} className="font-mono text-[13px] text-d-ink break-all">{s} <span className="text-xs text-d-muted">{typeof d.map.sourcesContent?.[i] === 'string' ? tx('(content embedded)', '(isi tertanam)') : tx('(no content)', '(tanpa isi)')}</span></li>
                ))}
              </ul>
            </Section>
          </>
        )}
      </Column>
    </Scroll>
  )
}
