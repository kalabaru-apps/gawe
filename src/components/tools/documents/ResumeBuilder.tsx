'use client'

/** ATS Resume Builder: single-column resume with live preview, ATS check and print/export. All local. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Plus, Trash2, Printer, Download, Check, X } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, TextArea, Seg, Btn, IconBtn, Notice, Section } from '@/components/domain'
import { PrintSheet } from '@/components/tools/shared/PrintSheet'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/imaging'
import {
  type Resume, type Paper, type Look, PAPERS, MARGIN_MM, LOOKS, EMPTY_RESUME, SAMPLE_RESUME,
  lines, dateRange, resumeToText, parseResume, atsCheck,
} from '@/lib/docs/resume'

const move = <T,>(a: T[], i: number, d: -1 | 1) => {
  const j = i + d
  if (j < 0 || j >= a.length) return a
  const c = [...a]
  ;[c[i], c[j]] = [c[j], c[i]]
  return c
}
const patchAt = <T,>(a: T[], i: number, p: Partial<T>) => a.map((x, k) => (k === i ? { ...x, ...p } : x))

// ---- preview document (same component on screen and in the print sheet) ----
const FONTS: Record<Look, string> = {
  classic: 'Georgia, "Times New Roman", serif',
  modern: 'Arial, Helvetica, sans-serif',
  compact: 'Arial, Helvetica, sans-serif',
}

function ResumeDoc({ r, docRef }: { r: Resume; docRef?: React.Ref<HTMLDivElement> }) {
  const cw = PAPERS[r.paper].w - 2 * MARGIN_MM
  const compact = r.look === 'compact'
  const size = ((r.fontSize * 0.3528) / cw) * 100 * (compact ? 0.92 : 1)
  const c = r.contact
  const contact = [c.email, c.phone, c.location, ...c.links].map((x) => x.trim()).filter(Boolean)
  const gap = compact ? '0.55em' : '0.9em'
  const H = (children: string) => (
    <h2 key={children}
      style={{
        margin: `${gap} 0 0.3em`, fontSize: '1em', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
        borderBottom: r.look === 'modern' ? 'none' : '0.08em solid #111', color: r.look === 'modern' ? '#1f3a5f' : '#111', paddingBottom: '0.1em',
      }}
    >
      {children}
    </h2>
  )
  const bullets = (text: string) => {
    const l = lines(text)
    return l.length ? <ul style={{ listStyleType: 'disc', margin: '0.2em 0 0', paddingLeft: '1.3em' }}>{l.map((b, i) => <li key={i}>{b}</li>)}</ul> : null
  }
  const row = (left: React.ReactNode, right: string) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1em', fontWeight: 700 }}>
      <span>{left}</span>
      <span style={{ fontWeight: 400, whiteSpace: 'nowrap' }}>{right}</span>
    </div>
  )
  const jobs = r.experience.filter((j) => j.company.trim() || j.title.trim() || j.bullets.trim())
  const edus = r.education.filter((e) => e.school.trim() || e.degree.trim())
  const projs = r.projects.filter((p) => p.name.trim() || p.bullets.trim())
  const skills = lines(r.skills)
  const certs = lines(r.certifications)
  const empty = !c.name.trim() && !contact.length && !r.summary.trim() && !jobs.length && !edus.length && !skills.length && !projs.length && !certs.length

  return (
    <div style={{ containerType: 'inline-size', width: '100%' }}>
      <div ref={docRef} style={{ fontSize: `${size}cqw`, lineHeight: compact ? 1.28 : 1.4, fontFamily: FONTS[r.look], color: '#111', background: '#fff' }}>
        {empty && <p style={{ color: '#666' }}>Your resume appears here as you type.</p>}
        {(c.name.trim() || c.headline.trim() || contact.length > 0) && (
          <header style={{ textAlign: r.look === 'modern' ? 'left' : 'center' }}>
            {c.name.trim() && <h1 style={{ fontSize: '2em', fontWeight: 700, lineHeight: 1.15, margin: 0 }}>{c.name}</h1>}
            {c.headline.trim() && <p style={{ margin: '0.15em 0 0', fontSize: '1.1em' }}>{c.headline}</p>}
            {contact.length > 0 && <p style={{ margin: '0.25em 0 0' }}>{contact.join('  |  ')}</p>}
          </header>
        )}
        {r.summary.trim() && <>{H('Summary')}<p style={{ margin: 0, whiteSpace: 'pre-line' }}>{r.summary}</p></>}
        {jobs.length > 0 && (
          <>
            {H('Experience')}
            {jobs.map((j, i) => (
              <div key={i} style={{ marginTop: i ? '0.6em' : 0, breakInside: 'avoid-page' }}>
                {row(<>{j.title}{j.title && j.company ? ', ' : ''}{j.company}</>, dateRange(j.start, j.end))}
                {j.location.trim() && <div>{j.location}</div>}
                {bullets(j.bullets)}
              </div>
            ))}
          </>
        )}
        {edus.length > 0 && (
          <>
            {H('Education')}
            {edus.map((e, i) => (
              <div key={i} style={{ marginTop: i ? '0.5em' : 0 }}>
                {row(<>{e.degree}{e.degree && e.school ? ', ' : ''}{e.school}</>, dateRange(e.start, e.end))}
                {e.notes.trim() && <div>{e.notes}</div>}
              </div>
            ))}
          </>
        )}
        {skills.length > 0 && <>{H('Skills')}{skills.map((s, i) => <p key={i} style={{ margin: 0 }}>{s}</p>)}</>}
        {projs.length > 0 && (
          <>
            {H('Projects')}
            {projs.map((p, i) => (
              <div key={i} style={{ marginTop: i ? '0.5em' : 0 }}>
                {row(p.name, p.link.trim())}
                {bullets(p.bullets)}
              </div>
            ))}
          </>
        )}
        {certs.length > 0 && <>{H('Certifications')}<ul style={{ listStyleType: 'disc', margin: 0, paddingLeft: '1.3em' }}>{certs.map((s, i) => <li key={i}>{s}</li>)}</ul></>}
      </div>
    </div>
  )
}

// ---- form helpers ----
function T({ id, label, value, onChange, ...p }: { id: string; label: string; value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'id'>) {
  return <Field id={id} label={label}><TextInput id={id} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" {...p} /></Field>
}

function ItemShell({ title, i, n, onMove, onRemove, children }: { title: string; i: number; n: number; onMove: (d: -1 | 1) => void; onRemove: () => void; children: React.ReactNode }) {
  const b = 'h-11 w-11 border border-d-border'
  return (
    <div className="flex flex-col gap-3 rounded-d border border-d-border p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">{title} {i + 1}</p>
        <div className="flex gap-1">
          <IconBtn label={`Move ${title.toLowerCase()} ${i + 1} up`} className={b} disabled={i === 0} onClick={() => onMove(-1)}><ChevronUp className="h-4 w-4" aria-hidden /></IconBtn>
          <IconBtn label={`Move ${title.toLowerCase()} ${i + 1} down`} className={b} disabled={i === n - 1} onClick={() => onMove(1)}><ChevronDown className="h-4 w-4" aria-hidden /></IconBtn>
          <IconBtn label={`Remove ${title.toLowerCase()} ${i + 1}`} className={b} onClick={onRemove}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
        </div>
      </div>
      {children}
    </div>
  )
}

const AddBtn = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <Btn className="min-h-11 self-start" onClick={onClick}><Plus className="h-4 w-4" aria-hidden /> {children}</Btn>
)

export default function ResumeBuilder({ onOutput, initialState }: ToolProps) {
  const [r, setR] = useState<Resume>(() => {
    const p = initialState?.resume ? parseResume(initialState.resume) : null
    return p?.ok ? p.resume : SAMPLE_RESUME
  })
  const [view, setView] = useState<'edit' | 'preview'>('edit')
  const [fsText, setFsText] = useState(String(r.fontSize))
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const docRef = useRef<HTMLDivElement>(null)

  const set = (p: Partial<Resume>) => setR((x) => ({ ...x, ...p }))
  const setContact = (p: Partial<Resume['contact']>) => setR((x) => ({ ...x, contact: { ...x.contact, ...p } }))
  const checks = useMemo(() => atsCheck(r), [r])
  const passed = checks.filter((c) => c.ok).length
  const text = useMemo(() => resumeToText(r), [r])

  useEffect(() => {
    onOutput({ resume: r }, { name: r.contact.name, atsPassed: passed, atsTotal: checks.length })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r])

  // Page fit: compare rendered height with one page of content area.
  useLayoutEffect(() => {
    const el = docRef.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth
      if (!w) return
      const { w: pw, h: ph } = PAPERS[r.paper]
      const allowed = ((ph - 2 * MARGIN_MM) / (pw - 2 * MARGIN_MM)) * w
      const line = parseFloat(getComputedStyle(el).fontSize) * 1.3 || 14
      const extra = el.scrollHeight - allowed
      setOver(extra > 1 ? Math.ceil(extra / line) : 0)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [r.paper, r.fontSize, r.look, view])

  const fsNum = Number(fsText)
  const fsBad = fsText.trim() === '' || !Number.isFinite(fsNum) || fsNum < 8 || fsNum > 12
  const setFont = (v: number) => { set({ fontSize: v }); setFsText(String(v)) }

  const exportJson = () => downloadBlob(new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' }), 'resume-backup.json')
  const exportTxt = () => downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'resume.txt')
  const importJson = async (files: File[]) => {
    const f = files[0]
    if (f.size > 300_000) return setMsg({ tone: 'error', text: 'That file is too large to be a resume backup (limit 300 KB).' })
    try {
      const p = parseResume(JSON.parse(await f.text()))
      if (!p.ok) return setMsg({ tone: 'error', text: p.error })
      setR(p.resume); setFsText(String(p.resume.fontSize))
      setMsg({ tone: 'ok', text: 'Backup loaded.' })
    } catch {
      setMsg({ tone: 'error', text: 'That file is not valid JSON. Choose a backup made by this tool.' })
    }
  }
  const clear = () => { setR({ ...EMPTY_RESUME, look: r.look, paper: r.paper, fontSize: r.fontSize }); setMsg(null) }

  const c = r.contact
  const links = [0, 1, 2].map((i) => c.links[i] ?? '')
  const setLink = (i: number, v: string) => setContact({ links: links.map((l, k) => (k === i ? v : l)) })

  const form = (
    <div className={view === 'edit' ? 'flex flex-col gap-6' : 'hidden flex-col gap-6 lg:flex'}>
      <Page>
        <Section title="Contact">
          <div className="grid gap-3 sm:grid-cols-2">
            <T id="rb-name" label="Full name" value={c.name} onChange={(v) => setContact({ name: v })} />
            <T id="rb-head" label="Headline" value={c.headline} onChange={(v) => setContact({ headline: v })} />
            <T id="rb-email" label="Email" type="email" inputMode="email" value={c.email} onChange={(v) => setContact({ email: v })} />
            <T id="rb-phone" label="Phone" type="tel" inputMode="tel" value={c.phone} onChange={(v) => setContact({ phone: v })} />
            <T id="rb-loc" label="Location" value={c.location} onChange={(v) => setContact({ location: v })} />
            {links.map((l, i) => <T key={i} id={`rb-link${i}`} label={`Link ${i + 1} (optional)`} value={l} onChange={(v) => setLink(i, v)} />)}
          </div>
        </Section>
      </Page>

      <Page>
        <Section title="Summary">
          <Field id="rb-sum" label="Two or three sentences" hint="Plain sentences. Name the job you want and your strongest proof.">
            <TextArea id="rb-sum" rows={4} value={r.summary} onChange={(e) => set({ summary: e.target.value })} />
          </Field>
        </Section>
      </Page>

      <Page>
        <Section title="Experience" actions={<span className="text-xs text-d-muted">Latest job first</span>}>
          {r.experience.map((j, i) => (
            <ItemShell key={i} title="Job" i={i} n={r.experience.length} onMove={(d) => set({ experience: move(r.experience, i, d) })} onRemove={() => set({ experience: r.experience.filter((_, k) => k !== i) })}>
              <div className="grid gap-3 sm:grid-cols-2">
                <T id={`rb-j${i}-t`} label="Job title" value={j.title} onChange={(v) => set({ experience: patchAt(r.experience, i, { title: v }) })} />
                <T id={`rb-j${i}-c`} label="Company" value={j.company} onChange={(v) => set({ experience: patchAt(r.experience, i, { company: v }) })} />
                <T id={`rb-j${i}-l`} label="Location" value={j.location} onChange={(v) => set({ experience: patchAt(r.experience, i, { location: v }) })} />
                <div className="grid grid-cols-2 gap-3">
                  <T id={`rb-j${i}-s`} label="Start" placeholder="Mar 2021" value={j.start} onChange={(v) => set({ experience: patchAt(r.experience, i, { start: v }) })} />
                  <T id={`rb-j${i}-e`} label="End or Present" placeholder="Present" value={j.end} onChange={(v) => set({ experience: patchAt(r.experience, i, { end: v }) })} />
                </div>
              </div>
              <Field id={`rb-j${i}-b`} label="Bullets, one per line" hint="Start with a verb and add a number where you can.">
                <TextArea id={`rb-j${i}-b`} rows={5} value={j.bullets} onChange={(e) => set({ experience: patchAt(r.experience, i, { bullets: e.target.value }) })} />
              </Field>
            </ItemShell>
          ))}
          <AddBtn onClick={() => set({ experience: [...r.experience, { company: '', title: '', location: '', start: '', end: '', bullets: '' }] })}>Add job</AddBtn>
        </Section>
      </Page>

      <Page>
        <Section title="Education">
          {r.education.map((e, i) => (
            <ItemShell key={i} title="School" i={i} n={r.education.length} onMove={(d) => set({ education: move(r.education, i, d) })} onRemove={() => set({ education: r.education.filter((_, k) => k !== i) })}>
              <div className="grid gap-3 sm:grid-cols-2">
                <T id={`rb-e${i}-s`} label="School" value={e.school} onChange={(v) => set({ education: patchAt(r.education, i, { school: v }) })} />
                <T id={`rb-e${i}-d`} label="Degree" value={e.degree} onChange={(v) => set({ education: patchAt(r.education, i, { degree: v }) })} />
                <T id={`rb-e${i}-st`} label="Start" value={e.start} onChange={(v) => set({ education: patchAt(r.education, i, { start: v }) })} />
                <T id={`rb-e${i}-en`} label="End" value={e.end} onChange={(v) => set({ education: patchAt(r.education, i, { end: v }) })} />
              </div>
              <T id={`rb-e${i}-n`} label="Notes (optional)" value={e.notes} onChange={(v) => set({ education: patchAt(r.education, i, { notes: v }) })} />
            </ItemShell>
          ))}
          <AddBtn onClick={() => set({ education: [...r.education, { school: '', degree: '', start: '', end: '', notes: '' }] })}>Add school</AddBtn>
        </Section>
      </Page>

      <Page>
        <Section title="Skills">
          <Field id="rb-skills" label="One group per line" hint='Example: "Languages: Python, Go". Real words only, no rating bars.'>
            <TextArea id="rb-skills" rows={4} value={r.skills} onChange={(e) => set({ skills: e.target.value })} />
          </Field>
        </Section>
      </Page>

      <Page>
        <Section title="Projects">
          {r.projects.map((p, i) => (
            <ItemShell key={i} title="Project" i={i} n={r.projects.length} onMove={(d) => set({ projects: move(r.projects, i, d) })} onRemove={() => set({ projects: r.projects.filter((_, k) => k !== i) })}>
              <div className="grid gap-3 sm:grid-cols-2">
                <T id={`rb-p${i}-n`} label="Project name" value={p.name} onChange={(v) => set({ projects: patchAt(r.projects, i, { name: v }) })} />
                <T id={`rb-p${i}-l`} label="Link (optional)" value={p.link} onChange={(v) => set({ projects: patchAt(r.projects, i, { link: v }) })} />
              </div>
              <Field id={`rb-p${i}-b`} label="Bullets, one per line">
                <TextArea id={`rb-p${i}-b`} rows={3} value={p.bullets} onChange={(e) => set({ projects: patchAt(r.projects, i, { bullets: e.target.value }) })} />
              </Field>
            </ItemShell>
          ))}
          <AddBtn onClick={() => set({ projects: [...r.projects, { name: '', link: '', bullets: '' }] })}>Add project</AddBtn>
        </Section>
      </Page>

      <Page>
        <Section title="Certifications">
          <Field id="rb-certs" label="One per line">
            <TextArea id="rb-certs" rows={3} value={r.certifications} onChange={(e) => set({ certifications: e.target.value })} />
          </Field>
        </Section>
      </Page>
    </div>
  )

  const side = (
    <div className={view === 'preview' ? 'flex flex-col gap-4' : 'hidden flex-col gap-4 lg:flex'}>
      <Page className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Look</span>
            <Seg<Look> label="Look" value={r.look} onChange={(v) => set({ look: v })} options={LOOKS} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Paper</span>
            <Seg<Paper> label="Paper" value={r.paper} onChange={(v) => set({ paper: v })} options={[{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }]} />
          </div>
        </div>
        <Field id="rb-fs" label="Font size (pt)" error={fsBad ? 'Enter a size from 8 to 12.' : undefined}>
          <div className="flex items-center gap-3">
            <input type="range" aria-label="Font size slider" min={8} max={12} step={0.5} value={r.fontSize} onChange={(e) => setFont(Number(e.target.value))} className="min-h-11 flex-1 cursor-pointer accent-d-accent" />
            <TextInput id="rb-fs" inputMode="decimal" value={fsText} className="h-11 w-20"
              onChange={(e) => { setFsText(e.target.value); const v = Number(e.target.value); if (e.target.value.trim() && Number.isFinite(v) && v >= 8 && v <= 12) set({ fontSize: v }) }} />
          </div>
        </Field>
        <div className="mx-auto w-full border border-d-border bg-white shadow-md" style={{ padding: `${(MARGIN_MM / PAPERS[r.paper].w) * 100}%`, aspectRatio: `${PAPERS[r.paper].w} / ${PAPERS[r.paper].h}` }}>
          <ResumeDoc r={r} docRef={docRef} />
        </div>
        {over === null ? null : over === 0
          ? <Notice tone="ok">Fits on 1 page.</Notice>
          : <Notice tone="info">About {over} line{over === 1 ? '' : 's'} too long for 1 page. Shorten bullets, use Compact, or lower the font size. Extra text prints on page 2.</Notice>}
      </Page>

      <Page>
        <Section title="ATS check" actions={<span className="text-xs text-d-muted">{passed} of {checks.length} pass</span>}>
          <ul className="flex flex-col gap-2">
            {checks.map((c) => (
              <li key={c.id} className="flex items-start gap-2 text-sm">
                {c.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-300" aria-hidden />}
                <span><span className="font-medium">{c.ok ? 'Pass' : 'Fix'}: {c.label}.</span> <span className="text-d-muted">{c.detail}</span></span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-d-muted">This is a guide. It checks structure, not whether you will get the job.</p>
        </Section>
      </Page>
    </div>
  )

  return (
    <>
      <Scroll className="print:hidden">
        <Column width="xl">
          <p className="text-sm text-d-muted">
            Builds a clean one-column resume with real text that applicant tracking systems can read. It does not use templates with columns, icons or photos, and it does not upload anything. Saved only in this browser.
          </p>

          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" size="lg" onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden /> Print / Save as PDF</Btn>
            <Btn size="lg" onClick={exportTxt}><Download className="h-4 w-4" aria-hidden /> Plain text (.txt)</Btn>
            <Btn size="lg" onClick={exportJson}><Download className="h-4 w-4" aria-hidden /> JSON backup</Btn>
            <Btn size="lg" variant="danger" onClick={clear}>Clear sample</Btn>
            <Btn size="lg" variant="quiet" onClick={() => { setR(SAMPLE_RESUME); setFsText(String(SAMPLE_RESUME.fontSize)) }}>Load sample</Btn>
          </div>
          <p className="-mt-3 text-xs text-d-muted">Choose Save as PDF in the print dialog. The .txt file shows how a parser reads your resume.</p>
          <FilePicker accept="application/json,.json" onFiles={importJson} label="Import a JSON backup" hint="Drop a file made by this tool" />
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

          <Seg<'edit' | 'preview'> label="View" className="self-start lg:hidden" value={view} onChange={setView} options={[{ value: 'edit', label: 'Edit' }, { value: 'preview', label: 'Preview' }]} />
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {form}
            <div className="lg:sticky lg:top-0">{side}</div>
          </div>
        </Column>
      </Scroll>
      <PrintSheet size={r.paper} margin={`${MARGIN_MM}mm`} id="resume-print"><ResumeDoc r={r} /></PrintSheet>
    </>
  )
}
