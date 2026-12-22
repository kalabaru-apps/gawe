'use client'

/** ATS Resume vs Job Description Matcher: keyword coverage, section hygiene and measurable results. Local and approximate. */
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextArea, Seg, Btn, CopyBtn, Notice, Section } from '@/components/domain'
import { analyze, highlight, SAMPLE_RESUME_TEXT, SAMPLE_JD } from '@/lib/docs/resumematch'
import { Check, X } from 'lucide-react'

type Tab = 'keywords' | 'sections' | 'impact'
const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d)

export default function ResumeMatcher({ onOutput, initialState }: ToolProps) {
  const [resume, setResume] = useState(str(initialState?.resume, SAMPLE_RESUME_TEXT))
  const [jd, setJd] = useState(str(initialState?.jd, SAMPLE_JD))
  const [tab, setTab] = useState<Tab>('keywords')
  const dResume = useDeferredValue(resume)
  const dJd = useDeferredValue(jd)
  const a = useMemo(() => analyze(dResume, dJd), [dResume, dJd])

  useEffect(() => {
    // ponytail: stores both texts (usually under 20 KB), add a size cap when pasted documents get huge
    onOutput({ resume: resume.slice(0, 40000), jd: jd.slice(0, 40000) }, { score: a.score })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dResume, dJd])

  const matchedKeys = useMemo(() => new Set(a.matched.map((k) => k.key)), [a])
  const parts = useMemo(() => highlight(dResume.slice(0, 20000), matchedKeys), [dResume, matchedKeys])
  const ready = resume.trim() && jd.trim()
  const tone = a.score >= 75 ? 'Strong match' : a.score >= 50 ? 'Partial match' : 'Weak match'

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          Compares your resume text with a job description and shows which keywords, sections and measurable results line up. It does not read PDFs, upload anything or predict what a real ATS will do. Nothing leaves this browser.
        </p>

        <div className="grid gap-4 md:grid-cols-2">
          <Field id="rm-resume" label="Resume text" hint="Paste plain text. Start bullet lines with - or •.">
            <TextArea id="rm-resume" rows={12} value={resume} onChange={(e) => setResume(e.target.value)} />
          </Field>
          <Field id="rm-jd" label="Job description text">
            <TextArea id="rm-jd" rows={12} value={jd} onChange={(e) => setJd(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn className="min-h-11" onClick={() => { setResume(SAMPLE_RESUME_TEXT); setJd(SAMPLE_JD) }}>Load the sample</Btn>
          <Btn className="min-h-11" variant="quiet" onClick={() => { setResume(''); setJd('') }}>Clear both</Btn>
        </div>

        {!ready ? (
          <Notice tone="info">Paste both texts to see the score.</Notice>
        ) : (
          <>
            <Page className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-5">
                <div className="text-center" role="img" aria-label={`Score ${a.score} out of 100, ${tone}`}>
                  <p className="font-display text-5xl font-semibold tabular-nums">{a.score}</p>
                  <p className="text-xs text-d-muted">out of 100</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-lg font-semibold">{tone}</p>
                  <p className="text-sm text-d-muted">Keyword coverage {Math.round(a.coverage * 100)}%. {a.bullets.quantified} of {a.bullets.total} bullets show a measurable result.</p>
                </div>
              </div>
              <ul className="grid gap-3 sm:grid-cols-3">
                {a.breakdown.map((b) => (
                  <li key={b.id} className="rounded-d border border-d-border p-3 text-sm">
                    <p className="font-medium">{b.label}</p>
                    <p className="font-display text-xl font-semibold tabular-nums">{b.points} <span className="text-sm font-normal text-d-muted">/ {b.max}</span></p>
                    <div className="my-1.5 h-1.5 rounded-full bg-d-border" aria-hidden><div className="h-full rounded-full bg-d-accent" style={{ width: `${(b.points / b.max) * 100}%` }} /></div>
                    <p className="text-xs text-d-muted">{b.note}</p>
                  </li>
                ))}
              </ul>
              <Notice tone="info">This is a rough guide. Real ATS systems differ and most do not auto-reject by score.</Notice>
            </Page>

            <Seg<Tab> label="Result view" className="self-start" value={tab} onChange={setTab}
              options={[{ value: 'keywords', label: 'Keywords' }, { value: 'sections', label: 'Sections' }, { value: 'impact', label: 'Impact' }]} />

            {tab === 'keywords' && (
              <>
                <Page>
                  <Section title={`Missing from your resume (${a.missing.length})`} actions={<CopyBtn value={a.missing.map((k) => k.display).join(', ')} label="Copy missing keywords" />}>
                    {a.missing.length ? (
                      <ul className="flex flex-wrap gap-2">{a.missing.map((k) => <li key={k.key} className="rounded-d border border-red-600/40 px-2 py-1 text-sm">{k.display}</li>)}</ul>
                    ) : <p className="text-sm text-d-muted">{a.keywords.length ? 'Nothing missing. Every job keyword appears in your resume.' : 'No keywords found in the job description yet. Paste more of it.'}</p>}
                    <p className="text-xs text-d-muted">Ordered by weight. Add a keyword only where it is true for you.</p>
                  </Section>
                </Page>
                <Page>
                  <Section title={`Matched (${a.matched.length})`}>
                    <ul className="flex flex-wrap gap-2">{a.matched.map((k) => <li key={k.key} className="rounded-d border border-emerald-600/40 px-2 py-1 text-sm">{k.display}</li>)}</ul>
                  </Section>
                  {a.extra.length > 0 && (
                    <Section title="In your resume but not asked for" className="mt-4">
                      <p className="text-sm text-d-muted">{a.extra.join(', ')}</p>
                    </Section>
                  )}
                </Page>
                <Page>
                  <Section title="Your resume with matches marked">
                    <p className="text-xs text-d-muted">Matched keywords are highlighted and underlined.</p>
                    <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-d bg-d-surface p-3 font-sans text-sm leading-relaxed">
                      {parts.map((p, i) => p.hit
                        ? <mark key={i} className="bg-emerald-500/25 text-inherit underline decoration-emerald-700 decoration-2 underline-offset-2 dark:decoration-emerald-300">{p.text}</mark>
                        : <span key={i}>{p.text}</span>)}
                    </pre>
                  </Section>
                </Page>
              </>
            )}

            {tab === 'sections' && (
              <Page>
                <Section title="Section hygiene">
                  <ul className="flex flex-col gap-2">
                    {a.sections.map((s) => (
                      <li key={s.id} className="flex min-h-11 items-center gap-2 text-sm">
                        {s.present ? <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" aria-hidden /> : <X className="h-4 w-4 text-red-700 dark:text-red-300" aria-hidden />}
                        <span className="font-medium">{s.label}:</span> {s.present ? 'found' : 'not found'}
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-d-muted">Headings are matched by name (for example Experience or Work Experience) on a line of their own. Contact info needs an email and a phone number.</p>
                </Section>
              </Page>
            )}

            {tab === 'impact' && (
              <Page>
                <Section title="Measurable results">
                  <p className="text-sm">{a.bullets.quantified} of {a.bullets.total} bullets show a measurable result (a number, percentage or amount of money).</p>
                  {a.bullets.unquantified.length > 0 && (
                    <>
                      <p className="text-sm font-medium">Bullets with no number{a.bullets.unquantified.length > 8 ? ' (first 8)' : ''}:</p>
                      <ul className="list-disc pl-5 text-sm">{a.bullets.unquantified.slice(0, 8).map((b, i) => <li key={i}>{b}</li>)}</ul>
                      <p className="text-xs text-d-muted">Ask: how many, how much, how fast, how often? Years alone do not count.</p>
                    </>
                  )}
                </Section>
              </Page>
            )}
          </>
        )}
      </Column>
    </Scroll>
  )
}
