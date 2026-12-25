'use client'

/** Git conflict resolver: pick ours, theirs, both or edit per hunk, plus a 3-way merge of three texts. Runs in the browser. */
import { useState } from 'react'
import { Scroll, Column, Section, Btn, CopyBtn, Notice, Seg, TextArea, Field, Empty } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { parseConflicts, hunkCount, resolveSegments, pickLines, merge3, type Hunk, type Segment } from '@/lib/dev/merge'

type Choice = 'ours' | 'theirs' | 'both' | 'edit'

const SAMPLE = `const timeout = 30
<<<<<<< HEAD
const retries = 3
=======
const retries = 5
>>>>>>> feature/retry
export default timeout
<<<<<<< HEAD
export const name = 'api'
=======
export const name = 'api-v2'
>>>>>>> feature/retry`

const markers = (h: Hunk) => [`<<<<<<< ${h.oursLabel}`, ...h.ours, '=======', ...h.theirs, `>>>>>>> ${h.theirsLabel}`]

export default function GitConflict() {
  const tx = useInlineText()
  const [text, setText] = useState('')
  const [picks, setPicks] = useState<Record<number, Choice>>({})
  const [edits, setEdits] = useState<Record<number, string>>({})
  const [base, setBase] = useState('')
  const [ours, setOurs] = useState('')
  const [theirs, setTheirs] = useState('')

  let segs: Segment[] = []
  let parseError = ''
  try { segs = text.trim() ? parseConflicts(text) : [] } catch (e) { parseError = (e as Error).message }
  const count = hunkCount(segs)
  const resolved = resolveSegments(segs, (i, h) => {
    const c = picks[i]
    if (!c) return markers(h)
    if (c === 'edit') return (edits[i] ?? pickLines(h, 'ours').join('\n')).split('\n')
    return pickLines(h, c)
  })
  const open = count - Object.keys(picks).length
  const m3 = ours || theirs || base ? merge3(base, ours, theirs) : null

  const setAll = (value: string) => { setText(value); setPicks({}); setEdits({}) }
  const load = async (f: File) => { setAll(await f.text()) }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Resolves git conflict markers hunk by hunk, and runs a 3-way merge of base, ours and theirs.', 'Menyelesaikan penanda konflik git per blok, dan menjalankan merge 3 arah dari base, ours, dan theirs.')}
        </p>
        <p className="text-xs text-d-muted">{tx('It works on text only and does not touch your repository. Export the resolved file and copy it back yourself.', 'Hanya bekerja pada teks dan tidak menyentuh repositori Anda. Ekspor file hasil dan salin kembali sendiri.')}</p>

        <Section title={tx('Conflicted file', 'File konflik')}>
          <FilePicker accept=".txt,.md,.ts,.tsx,.js,.jsx,.json,.yml,.yaml,.css,.html,.py,.go,.rs,.java,.c,.h,.cpp,.env,.gitignore,text/*" label={tx('Load a conflicted file', 'Muat file yang konflik')} onFiles={(fs) => fs[0] && load(fs[0])} />
          <TextArea mono rows={8} aria-label={tx('Conflicted file text', 'Teks file konflik')} value={text} onChange={(e) => setAll(e.target.value)} placeholder={tx('Paste text with <<<<<<< markers', 'Tempel teks dengan penanda <<<<<<<')} />
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" onClick={() => setAll(SAMPLE)}>{tx('Try an example', 'Coba contoh')}</Btn>
            <Btn size="sm" variant="quiet" onClick={() => setAll('')}>{tx('Clear', 'Hapus')}</Btn>
          </div>
          {parseError && <Notice tone="error">{parseError}</Notice>}
        </Section>

        {!count && !parseError && text.trim() && <Notice tone="ok">{tx('No conflict markers found.', 'Tidak ada penanda konflik.')}</Notice>}
        {!text.trim() && <Empty title={tx('No conflicts yet', 'Belum ada konflik')}>{tx('Load a file or try the example.', 'Muat file atau coba contohnya.')}</Empty>}

        {count > 0 && (
          <Section title={tx(`Hunks (${count}, ${open} open)`, `Blok (${count}, ${open} belum dipilih)`)}>
            {segs.filter((s): s is { hunk: Hunk } => 'hunk' in s).map((s, i) => (
              <div key={i} className="flex flex-col gap-2 border-b border-d-border pb-3">
                <div className="text-sm font-semibold">{tx('Hunk', 'Blok')} {i + 1} · {tx('line', 'baris')} {s.hunk.line}</div>
                <div className="grid gap-2 md:grid-cols-2 text-xs font-mono">
                  <pre className="overflow-auto whitespace-pre rounded-d border border-d-border p-2">{s.hunk.ours.join('\n') || '(empty)'}</pre>
                  <pre className="overflow-auto whitespace-pre rounded-d border border-d-border p-2">{s.hunk.theirs.join('\n') || '(empty)'}</pre>
                </div>
                <Seg label={tx('Choose', 'Pilih')} value={picks[i] ?? ''} onChange={(c) => {
                  setPicks((p) => ({ ...p, [i]: c as Choice }))
                  if (c === 'edit') setEdits((e) => ({ ...e, [i]: e[i] ?? pickLines(s.hunk, 'ours').join('\n') }))
                }} options={[
                  { value: 'ours', label: tx('Ours', 'Ours') },
                  { value: 'theirs', label: tx('Theirs', 'Theirs') },
                  { value: 'both', label: tx('Both', 'Keduanya') },
                  { value: 'edit', label: tx('Edit', 'Ubah') },
                ]} />
                {picks[i] === 'edit' && (
                  <TextArea mono rows={4} aria-label={tx(`Edit hunk ${i + 1}`, `Ubah blok ${i + 1}`)} value={edits[i] ?? ''} onChange={(e) => setEdits((x) => ({ ...x, [i]: e.target.value }))} />
                )}
              </div>
            ))}
          </Section>
        )}

        {text.trim() && (
          <Section title={tx('Resolved file', 'File hasil')} actions={<CopyBtn value={resolved} label={tx('Copy', 'Salin')} />}>
            <pre className="max-h-72 overflow-auto whitespace-pre rounded-d border border-d-border p-2 font-mono text-xs">{resolved}</pre>
            <Btn size="sm" onClick={() => downloadBlob(new Blob([resolved], { type: 'text/plain' }), 'resolved.txt')}>{tx('Export file', 'Ekspor file')}</Btn>
            {open > 0 && <p className="text-xs text-d-muted">{tx('Unchosen hunks keep their markers.', 'Blok yang belum dipilih tetap memakai penanda.')}</p>}
          </Section>
        )}

        <Section title={tx('3-way merge', 'Merge 3 arah')}>
          <p className="text-xs text-d-muted">{tx('Paste the common base, your side and their side. Identical edits merge cleanly; different edits to the same lines become a conflict block.', 'Tempel base bersama, sisi Anda, dan sisi mereka. Perubahan yang sama digabung; perubahan berbeda pada baris yang sama menjadi blok konflik.')}</p>
          <div className="grid gap-3 md:grid-cols-3">
            <Field id="m3-base" label="Base"><TextArea id="m3-base" mono rows={6} value={base} onChange={(e) => setBase(e.target.value)} /></Field>
            <Field id="m3-ours" label={tx('Ours', 'Ours')}><TextArea id="m3-ours" mono rows={6} value={ours} onChange={(e) => setOurs(e.target.value)} /></Field>
            <Field id="m3-theirs" label={tx('Theirs', 'Theirs')}><TextArea id="m3-theirs" mono rows={6} value={theirs} onChange={(e) => setTheirs(e.target.value)} /></Field>
          </div>
          {m3 && (
            <>
              {m3.conflicts > 0 ? <Notice tone="error">{tx(`${m3.conflicts} conflict block(s) left for you to resolve.`, `${m3.conflicts} blok konflik perlu Anda selesaikan.`)}</Notice> : <Notice tone="ok">{tx('Merged with no conflicts.', 'Digabung tanpa konflik.')}</Notice>}
              <pre className="max-h-72 overflow-auto whitespace-pre rounded-d border border-d-border p-2 font-mono text-xs">{m3.text}</pre>
              <CopyBtn value={m3.text} label={tx('Copy merge', 'Salin hasil merge')} />
            </>
          )}
        </Section>
      </Column>
    </Scroll>
  )
}
