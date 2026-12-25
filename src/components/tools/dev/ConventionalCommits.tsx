'use client'

/** Conventional Commits: lint messages, compose one, and turn a pasted log into a changelog with a semver suggestion. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Section, Btn, CopyBtn, Notice, Seg, Select, TextArea, TextInput, Field, Switch, Stat, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { TYPES, parseCommit, lintCommit, splitLog, compose, bump, bumpVersion, changelog } from '@/lib/dev/commits'

const EX_LOG = `feat(auth): add passkey login
fix(api): handle empty cart on checkout
docs: update install steps
perf(db)!: drop legacy index scan
Added dark mode.
feat: Support CSV export
chore(deps): bump vite
refactor(ui)!: extract Button`

export default function ConventionalCommits() {
  const tx = useInlineText()
  const [tab, setTab] = useState<'lint' | 'compose' | 'log'>('lint')
  const [log, setLog] = useState(EX_LOG)
  const [maxHeader, setMaxHeader] = useState(72)
  const [title, setTitle] = useState('Unreleased')
  const [current, setCurrent] = useState('1.4.2')
  const [c, setC] = useState({ type: 'feat', scope: '', bang: false, subject: '', body: '', note: '', footers: '' })

  const msgs = useMemo(() => splitLog(log), [log])
  const results = useMemo(() => msgs.map((m) => ({ m, issues: lintCommit(m, { maxHeader }), c: parseCommit(m) })), [msgs, maxHeader])
  const parsed = useMemo(() => results.map((r) => r.c), [results])
  const okCount = results.filter((r) => !r.issues.some((i) => i.level === 'error')).length
  const b = useMemo(() => bump(parsed), [parsed])
  const next = bumpVersion(current, b)
  const md = useMemo(() => changelog(parsed, { title: next ? `${next} (${title})` : title }), [parsed, next, title])

  const built = compose({ type: c.type, scope: c.scope, bang: c.bang, subject: c.subject || '...', body: c.body, breakingNote: c.note, footers: c.footers })
  const builtIssues = lintCommit(c.subject ? built : '', { maxHeader })

  const bumpLabel = { major: tx('Major', 'Major'), minor: tx('Minor', 'Minor'), patch: tx('Patch', 'Patch'), none: tx('No release', 'Tanpa rilis') }[b]

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">{tx('Checks commit messages against Conventional Commits, builds a valid message, and writes a Markdown changelog with a suggested semver bump.', 'Memeriksa pesan commit terhadap Conventional Commits, menyusun pesan yang valid, dan membuat changelog Markdown dengan saran kenaikan semver.')}</p>
        <p className="text-xs text-d-muted">{tx('The imperative-mood check is a heuristic and can be wrong. It reads text only; it never talks to Git.', 'Pemeriksaan mood imperatif hanyalah heuristik dan bisa salah. Hanya membaca teks; tidak terhubung ke Git.')}</p>
        <Seg label={tx('Mode', 'Mode')} value={tab} onChange={setTab} options={[{ value: 'lint', label: tx('Lint', 'Lint') }, { value: 'compose', label: tx('Compose', 'Susun') }, { value: 'log', label: tx('Changelog', 'Changelog') }]} />

        {tab !== 'compose' && (
          <Section title={tx('Messages', 'Pesan')}>
            <div className="flex flex-wrap items-center gap-2">
              <Chip on={log === EX_LOG} onClick={() => setLog(EX_LOG)}>{tx('Try an example', 'Coba contoh')}</Chip>
              <Btn size="sm" variant="quiet" onClick={() => setLog('')}>{tx('Clear', 'Hapus')}</Btn>
            </div>
            <TextArea mono rows={8} aria-label={tx('Commit messages', 'Pesan commit')} value={log} onChange={(e) => setLog(e.target.value)} spellCheck={false}
              placeholder={tx('One message per line, or paste git log output, or separate messages with a line of ---', 'Satu pesan per baris, atau tempel keluaran git log, atau pisahkan pesan dengan baris ---')} />
            <p className="text-xs text-d-muted">{tx('Messages with bodies: separate commits with a line of --- so the split is exact.', 'Pesan dengan isi: pisahkan commit dengan baris --- agar pemisahan tepat.')}</p>
          </Section>
        )}

        {tab === 'lint' && (
          <Section title={tx(`Results: ${okCount} of ${results.length} pass`, `Hasil: ${okCount} dari ${results.length} lolos`)}>
            {results.length === 0 && <Notice tone="info">{tx('Paste commit messages above.', 'Tempel pesan commit di atas.')}</Notice>}
            {results.map((r, i) => (
              <div key={i} className="rounded-d border border-d-border bg-d-raised p-3">
                <div className="flex items-start justify-between gap-2">
                  <code className="min-w-0 break-words text-[13px] text-d-ink">{r.m.split('\n')[0]}</code>
                  <span className="shrink-0 text-xs text-d-muted">{r.c.breaking ? tx('breaking', 'breaking') : ''}</span>
                </div>
                {r.issues.length === 0
                  ? <p className="mt-1 text-xs text-d-muted">{tx('No problems found.', 'Tidak ada masalah.')}</p>
                  : <ul className="mt-2 flex flex-col gap-1">{r.issues.map((x, j) => <li key={j} className={`text-xs ${x.level === 'error' ? 'text-red-700 dark:text-red-300' : 'text-d-muted'}`}><strong>{x.level === 'error' ? tx('Error', 'Galat') : tx('Warning', 'Peringatan')}</strong> [{x.rule}] {x.message}</li>)}</ul>}
              </div>
            ))}
            <Field id="cc-max" label={tx('Maximum header length', 'Panjang header maksimum')}>
              <TextInput id="cc-max" type="number" min={20} max={200} value={maxHeader} onChange={(e) => setMaxHeader(Math.min(200, Math.max(20, Number(e.target.value) || 72)))} />
            </Field>
          </Section>
        )}

        {tab === 'compose' && (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
            <Section title={tx('Build a message', 'Susun pesan')}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field id="cc-type" label={tx('Type', 'Tipe')}>
                  <Select id="cc-type" value={c.type} onChange={(e) => setC({ ...c, type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select>
                </Field>
                <Field id="cc-scope" label={tx('Scope (optional)', 'Scope (opsional)')}><TextInput id="cc-scope" value={c.scope} onChange={(e) => setC({ ...c, scope: e.target.value })} /></Field>
              </div>
              <Field id="cc-subject" label={tx('Subject (imperative, no period)', 'Subjek (imperatif, tanpa titik)')}><TextInput id="cc-subject" value={c.subject} onChange={(e) => setC({ ...c, subject: e.target.value })} /></Field>
              <Field id="cc-body" label={tx('Body (optional)', 'Isi (opsional)')}><TextArea id="cc-body" rows={3} value={c.body} onChange={(e) => setC({ ...c, body: e.target.value })} /></Field>
              <Switch checked={c.bang} onChange={(v) => setC({ ...c, bang: v })} label={tx('Breaking change (adds "!")', 'Perubahan breaking (menambah "!")')} />
              <Field id="cc-note" label={tx('BREAKING CHANGE description', 'Deskripsi BREAKING CHANGE')}><TextInput id="cc-note" value={c.note} onChange={(e) => setC({ ...c, note: e.target.value })} /></Field>
              <Field id="cc-foot" label={tx('Other footers (e.g. Refs: #12)', 'Footer lain (mis. Refs: #12)')}><TextArea id="cc-foot" rows={2} value={c.footers} onChange={(e) => setC({ ...c, footers: e.target.value })} /></Field>
            </Section>
            <Section title={tx('Message', 'Pesan')} actions={<CopyBtn value={built} label={tx('Copy', 'Salin')} />}>
              <pre className="whitespace-pre-wrap break-words rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px] text-d-ink">{built}</pre>
              {!c.subject && <Notice tone="info">{tx('Write a subject to check the message.', 'Tulis subjek untuk memeriksa pesan.')}</Notice>}
              {c.subject && builtIssues.length === 0 && <Notice tone="ok">{tx('Valid Conventional Commit.', 'Conventional Commit valid.')}</Notice>}
              {builtIssues.map((x, j) => <Notice key={j} tone={x.level === 'error' ? 'error' : 'info'}>[{x.rule}] {x.message}</Notice>)}
            </Section>
          </div>
        )}

        {tab === 'log' && (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
            <Section title={tx('Release', 'Rilis')}>
              <div className="grid grid-cols-2 gap-3">
                <Stat label={tx('Suggested bump', 'Saran kenaikan')} value={bumpLabel} note={b === 'none' ? tx('Only docs, chores, tests or style.', 'Hanya docs, chore, test, atau style.') : undefined} />
                <Stat label={tx('Next version', 'Versi berikutnya')} value={next ?? '-'} tone="mono" />
              </div>
              <Field id="cc-cur" label={tx('Current version', 'Versi saat ini')} hint="1.4.2"><TextInput id="cc-cur" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
              <Field id="cc-title" label={tx('Heading suffix (date or label)', 'Akhiran judul (tanggal atau label)')}><TextInput id="cc-title" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
              <p className="text-xs text-d-muted">{tx('Rule: any breaking change is major, feat is minor, fix or perf is patch. Invalid messages are left out. In 0.x versions many teams treat breaking changes as minor.', 'Aturan: perubahan breaking = major, feat = minor, fix atau perf = patch. Pesan tidak valid diabaikan. Di versi 0.x banyak tim menganggap breaking sebagai minor.')}</p>
            </Section>
            <Section title="CHANGELOG.md" actions={<CopyBtn value={md} label={tx('Copy', 'Salin')} />}>
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px] text-d-ink">{md}</pre>
              <Btn size="sm" onClick={() => downloadBlob(new Blob([md], { type: 'text/markdown' }), 'CHANGELOG.md')}>{tx('Download .md', 'Unduh .md')}</Btn>
            </Section>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
