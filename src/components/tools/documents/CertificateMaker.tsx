'use client'

/** Certificate & Batch Diploma Studio. Landscape certificates in 3 themes, one or many from a CSV roster. */
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Printer } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, TextArea, Select, Seg, Btn, Notice, Section } from '@/components/domain'
import { PrintSheet } from '@/components/tools/shared/PrintSheet'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { parseRoster, resolveCert, SAMPLE_ROSTER, MAX_ROWS, type CertFields } from '@/lib/docs/certificate'

type Theme = 'classic' | 'modern' | 'minimal'
type Paper = 'A4' | 'Letter'

interface Cfg {
  title: string; recipient: string; reason: string; date: string; org: string
  s1Name: string; s1Title: string; s2Name: string; s2Title: string
  paper: Paper; theme: Theme; accent: string
}

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const DEFAULT = (): Cfg => ({
  title: 'Certificate of Achievement', recipient: 'Siti Rahma', reason: 'in recognition of outstanding dedication and excellent work on the Harbour Project.',
  date: today(), org: 'KalaBaru Academy',
  s1Name: 'Dr. Maya Hartono', s1Title: 'Program Director', s2Name: 'Jon Ellis', s2Title: 'Head of Learning',
  paper: 'A4', theme: 'classic', accent: '#2b4c9b',
})

const THEMES: { value: Theme; label: string }[] = [
  { value: 'classic', label: 'Classic (serif, double border)' },
  { value: 'modern', label: 'Modern (sans, accent bar)' },
  { value: 'minimal', label: 'Minimal' },
]
const RATIO: Record<Paper, string> = { A4: '296 / 209', Letter: '10.95 / 8.45' }

function fmtDate(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return s
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])))
}

const strOf = (v: unknown, d: string) => (typeof v === 'string' ? v : d)

function Swatch({ theme, accent }: { theme: Theme; accent: string }) {
  return (
    <span aria-hidden className="relative inline-block h-8 w-12 shrink-0 overflow-hidden rounded-sm bg-white" style={{ border: theme === 'classic' ? `3px double ${accent}` : theme === 'minimal' ? '1px solid #aab' : '1px solid #ccd' }}>
      {theme === 'modern' && <span className="absolute inset-y-0 left-0 w-2" style={{ background: accent }} />}
    </span>
  )
}

function Cert({ cfg, f, logo }: { cfg: Cfg; f: CertFields; logo: string }) {
  const { theme, accent } = cfg
  const serif = theme === 'classic'
  const sig = (name: string, title: string) => (
    <div className="text-center" style={{ width: '24cqw' }}>
      <div style={{ borderTop: `0.2cqw solid ${theme === 'minimal' ? '#555' : accent}`, paddingTop: '0.6cqw' }}>
        <p className="font-semibold" style={{ fontSize: '1.7cqw' }}>{name || ' '}</p>
        <p style={{ fontSize: '1.4cqw', color: '#5b6275' }}>{title}</p>
      </div>
    </div>
  )
  return (
    <div style={{ containerType: 'inline-size', width: '100%', aspectRatio: RATIO[cfg.paper], printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
      <div
        className="relative flex h-full flex-col items-center justify-between overflow-hidden text-[#1a1f2e]"
        style={{
          background: theme === 'classic' ? '#fdfaf2' : '#fff',
          fontFamily: serif ? 'Georgia, "Times New Roman", serif' : 'system-ui, "Segoe UI", Arial, sans-serif',
          padding: theme === 'modern' ? '6cqw 6cqw 5cqw 11cqw' : '6cqw',
        }}
      >
        {theme === 'classic' && (
          <div className="pointer-events-none absolute" style={{ inset: '2cqw', border: `1.2cqw double ${accent}` }} />
        )}
        {theme === 'modern' && <div className="absolute inset-y-0 left-0" style={{ width: '4cqw', background: accent }} />}
        {theme === 'minimal' && <div className="pointer-events-none absolute" style={{ inset: '3cqw', border: '0.15cqw solid #9aa0b0' }} />}

        <header className="flex flex-col items-center" style={{ gap: '0.8cqw' }}>
          {logo && <img src={logo} alt="" style={{ maxHeight: '8cqw', maxWidth: '20cqw' }} />}
          {cfg.org && <p className="font-semibold uppercase" style={{ fontSize: '1.6cqw', letterSpacing: '0.35cqw', color: theme === 'minimal' ? '#5b6275' : accent }}>{cfg.org}</p>}
        </header>

        <div className="flex w-full flex-col items-center text-center" style={{ gap: '1.4cqw' }}>
          <h2 style={{ fontSize: theme === 'minimal' ? '4cqw' : '5.2cqw', fontWeight: theme === 'minimal' ? 300 : 700, letterSpacing: theme === 'minimal' ? '0.4cqw' : 0, color: theme === 'minimal' ? '#1a1f2e' : accent, lineHeight: 1.15 }}>{cfg.title || ' '}</h2>
          <p style={{ fontSize: '1.7cqw', color: '#5b6275' }}>This certificate is proudly presented to</p>
          <p style={{ fontSize: '6.2cqw', lineHeight: 1.1, fontStyle: serif ? 'italic' : 'normal', fontWeight: serif ? 400 : 600, borderBottom: `0.2cqw solid ${theme === 'minimal' ? '#9aa0b0' : accent}`, padding: '0 3cqw 0.8cqw', maxWidth: '100%' }}>{f.recipient || ' '}</p>
          <p style={{ fontSize: '2cqw', maxWidth: '70cqw', lineHeight: 1.45 }}>{f.reason}</p>
          <p style={{ fontSize: '1.7cqw', color: '#5b6275' }}>{fmtDate(f.date)}</p>
        </div>

        <footer className="flex w-full items-end justify-around">
          {sig(cfg.s1Name, cfg.s1Title)}
          {sig(cfg.s2Name, cfg.s2Title)}
        </footer>
      </div>
    </div>
  )
}

async function loadLogo(file: File): Promise<string> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 400 / bmp.width)
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * scale))
  c.height = Math.max(1, Math.round(bmp.height * scale))
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available in this browser.')
  ctx.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  let url = c.toDataURL('image/png')
  if (url.length * 0.75 > 150_000) {
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    url = c.toDataURL('image/jpeg', 0.8)
  }
  if (url.length * 0.75 > 150_000) throw new Error('That logo is still over 150 KB after shrinking. Try a simpler image.')
  return url
}

export default function CertificateMaker({ onOutput, initialState }: ToolProps) {
  const [cfg, setCfg] = useState<Cfg>(() => {
    const d = DEFAULT()
    const s = (initialState?.cfg ?? {}) as Record<string, unknown>
    const out: Cfg = { ...d }
    for (const k of Object.keys(d) as (keyof Cfg)[]) (out as unknown as Record<string, unknown>)[k] = strOf(s[k], d[k])
    if (!['classic', 'modern', 'minimal'].includes(out.theme)) out.theme = 'classic'
    if (out.paper !== 'Letter') out.paper = 'A4'
    if (!/^#[0-9a-f]{6}$/i.test(out.accent)) out.accent = d.accent
    return out
  })
  const [rosterText, setRosterText] = useState(typeof initialState?.roster === 'string' ? initialState.roster.slice(0, 40_000) : '')
  const [logo, setLogo] = useState('')
  const [logoErr, setLogoErr] = useState('')
  const [idx, setIdx] = useState(0)
  const [only, setOnly] = useState(false)
  const [view, setView] = useState<'edit' | 'preview'>('edit')

  const set = (p: Partial<Cfg>) => setCfg((c) => ({ ...c, ...p }))
  const roster = useMemo(() => parseRoster(rosterText), [rosterText])
  const batch = roster.rows.length > 0
  const count = batch ? roster.rows.length : 1
  const cur = Math.min(idx, count - 1)
  const resolved = (i: number) => resolveCert(cfg, batch ? roster.rows[i] : undefined, cfg.recipient)

  useEffect(() => {
    onOutput({ cfg, roster: rosterText }, { certificates: count })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg, rosterText, count])

  const print = (one: boolean) => {
    setOnly(one)
    setTimeout(() => window.print(), 80)
  }

  const onLogo = async (files: File[]) => {
    setLogoErr('')
    try { setLogo(await loadLogo(files[0])) } catch (e) { setLogoErr(e instanceof Error ? e.message : 'Could not read that image.') }
  }

  const id = (s: string) => `cert-${s}`
  const preview = <Cert cfg={cfg} f={resolved(cur)} logo={logo} />
  const sheetIdx = only ? [cur] : Array.from({ length: count }, (_, i) => i)

  return (
    <>
      <Scroll className="print:hidden">
        <Column width="xl">
          <p className="text-sm text-d-muted">Design a landscape certificate and print one or a whole class from a CSV list. It does not sign, verify or register certificates. Saved only in this browser (the logo is not kept).</p>
          <Seg label="Show" value={view} onChange={setView} options={[{ value: 'edit', label: 'Edit' }, { value: 'preview', label: 'Preview' }]} className="self-start lg:hidden [&_button]:min-h-11" />

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <div className={`flex flex-col gap-6 ${view === 'edit' ? '' : 'hidden lg:flex'}`}>
              <Page className="flex flex-col gap-3">
                <Section title="Wording">
                  <Field id={id('title')} label="Certificate title"><TextInput id={id('title')} className="h-11" value={cfg.title} onChange={(e) => set({ title: e.target.value })} /></Field>
                  <Field id={id('rec')} label="Recipient name" hint={batch ? 'Ignored while a roster is loaded; names come from the roster.' : undefined}>
                    <TextInput id={id('rec')} className="h-11" value={cfg.recipient} disabled={batch} onChange={(e) => set({ recipient: e.target.value })} />
                  </Field>
                  <Field id={id('reason')} label="Reason or description"><TextArea id={id('reason')} rows={3} value={cfg.reason} onChange={(e) => set({ reason: e.target.value })} /></Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id={id('date')} label="Date"><TextInput id={id('date')} type="date" className="h-11" value={cfg.date} onChange={(e) => set({ date: e.target.value })} /></Field>
                    <Field id={id('org')} label="Organisation"><TextInput id={id('org')} className="h-11" value={cfg.org} onChange={(e) => set({ org: e.target.value })} /></Field>
                    <Field id={id('s1')} label="Signer 1 name"><TextInput id={id('s1')} className="h-11" value={cfg.s1Name} onChange={(e) => set({ s1Name: e.target.value })} /></Field>
                    <Field id={id('s1t')} label="Signer 1 title"><TextInput id={id('s1t')} className="h-11" value={cfg.s1Title} onChange={(e) => set({ s1Title: e.target.value })} /></Field>
                    <Field id={id('s2')} label="Signer 2 name"><TextInput id={id('s2')} className="h-11" value={cfg.s2Name} onChange={(e) => set({ s2Name: e.target.value })} /></Field>
                    <Field id={id('s2t')} label="Signer 2 title"><TextInput id={id('s2t')} className="h-11" value={cfg.s2Title} onChange={(e) => set({ s2Title: e.target.value })} /></Field>
                  </div>
                </Section>
              </Page>

              <Page className="flex flex-col gap-3">
                <Section title="Look">
                  <div className="flex items-end gap-3">
                    <Swatch theme={cfg.theme} accent={cfg.accent} />
                    <Field id={id('theme')} label="Theme" className="flex-1">
                      <Select id={id('theme')} className="h-11" value={cfg.theme} onChange={(e) => set({ theme: e.target.value as Theme })}>
                        {THEMES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </Select>
                    </Field>
                    <Field id={id('accent')} label="Accent colour">
                      <input id={id('accent')} type="color" value={cfg.accent} onChange={(e) => set({ accent: e.target.value })} className="h-11 w-14 cursor-pointer rounded-d border border-d-border bg-d-raised p-1" />
                    </Field>
                  </div>
                  <Seg label="Paper size (landscape)" value={cfg.paper} onChange={(paper) => set({ paper })} options={[{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }]} className="self-start [&_button]:min-h-11" />
                  <FilePicker accept="image/*" onFiles={onLogo} label={logo ? 'Replace logo' : 'Add a logo (optional)'} hint="Shrunk on your device, kept under 150 KB." />
                  {logo && <Btn size="lg" onClick={() => setLogo('')}>Remove logo</Btn>}
                  {logoErr && <Notice tone="error">{logoErr}</Notice>}
                </Section>
              </Page>

              <Page className="flex flex-col gap-3">
                <Section title="Batch from a CSV roster (optional)">
                  <FilePicker accept=".csv,.tsv,.txt,text/csv,text/plain" onFiles={async (f) => { setRosterText(await f[0].text()); setIdx(0) }} label="Choose a CSV roster" hint={`A "name" column is required. Optional: reason, date. Up to ${MAX_ROWS} rows.`} />
                  <Field id={id('roster')} label="Or paste the roster">
                    <TextArea id={id('roster')} rows={5} mono spellCheck={false} placeholder={'name,reason,date\nAna Lee,Top score,2026-06-01'} value={rosterText} onChange={(e) => { setRosterText(e.target.value); setIdx(0) }} />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <Btn size="lg" onClick={() => { setRosterText(SAMPLE_ROSTER); setIdx(0) }}>Try a sample roster</Btn>
                    {rosterText && <Btn size="lg" onClick={() => { setRosterText(''); setIdx(0) }}>Clear roster</Btn>}
                  </div>
                  {roster.error && <Notice tone="error">{roster.error}</Notice>}
                </Section>
              </Page>
            </div>

            <div className={`flex flex-col gap-4 lg:sticky lg:top-0 ${view === 'preview' ? '' : 'hidden lg:flex'}`}>
              <div className="overflow-hidden rounded-d border border-d-border shadow-sm" aria-label="Certificate preview">{preview}</div>
              <div className="flex flex-wrap items-center gap-2">
                <Btn size="lg" disabled={cur === 0} onClick={() => setIdx(cur - 1)}><ChevronLeft className="h-4 w-4" aria-hidden /> Previous</Btn>
                <span className="text-sm tabular-nums" aria-live="polite">{cur + 1} of {count}</span>
                <Btn size="lg" disabled={cur >= count - 1} onClick={() => setIdx(cur + 1)}>Next <ChevronRight className="h-4 w-4" aria-hidden /></Btn>
              </div>
              <p className="text-sm"><b>{count}</b> {count === 1 ? 'certificate' : 'certificates'}{batch ? ' from the roster' : ''}.</p>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" size="lg" onClick={() => print(false)}><Printer className="h-4 w-4" aria-hidden /> Print all ({count})</Btn>
                {batch && <Btn size="lg" onClick={() => print(true)}>Print this one</Btn>}
              </div>
              <p className="text-xs text-d-muted">Choose Save as PDF in the print dialog. One certificate per landscape page.</p>
            </div>
          </div>
        </Column>
      </Scroll>

      <PrintSheet size={cfg.paper} orientation="landscape" margin="0">
        {sheetIdx.map((i, k) => (
          <div key={i} className={k < sheetIdx.length - 1 ? 'break-after-page' : ''}>
            <Cert cfg={cfg} f={resolved(i)} logo={logo} />
          </div>
        ))}
      </PrintSheet>
    </>
  )
}
