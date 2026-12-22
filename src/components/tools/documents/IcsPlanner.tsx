'use client'

/** ICS Calendar to Printable Planner. Reads .ics locally, draws monthly wall calendars and weekly agendas for printing. */
import { useEffect, useMemo, useState } from 'react'
import { Printer, ChevronLeft, ChevronRight } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Page, Field, TextInput, TextArea, Seg, Btn, Notice, Section } from '@/components/domain'
import { PrintSheet } from '@/components/tools/shared/PrintSheet'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import {
  parseIcs, expandAll, occurrencesOnDay, monthGrid, weekDays, eventRange,
  type Occurrence, type WeekStart,
} from '@/lib/docs/ics'

type View = 'month' | 'week'
type Paper = 'A4' | 'Letter'
const PAPER_MM = { A4: { w: 210, h: 297 }, Letter: { w: 215.9, h: 279.4 } }
const MARGIN = 10
const MAX_MONTHS = 24

const pad = (n: number) => String(n).padStart(2, '0')
const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
const fromKey = (k: string) => { const [y, m] = k.split('-').map(Number); return y && m ? new Date(y, m - 1, 1) : null }
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const monthName = (d: Date) => d.toLocaleDateString('en', { month: 'long', year: 'numeric' })
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1)

function sampleIcs(): string {
  const t = new Date()
  const ymd = (day: number) => `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(day)}`
  const ev = (uid: string, lines: string[]) => ['BEGIN:VEVENT', `UID:${uid}`, ...lines, 'END:VEVENT'].join('\r\n')
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0',
    ev('s1', ['SUMMARY:Team stand-up', `DTSTART:${ymd(1)}T090000`, `DTEND:${ymd(1)}T091500`, 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=40']),
    ev('s2', ['SUMMARY:Project launch', `DTSTART;VALUE=DATE:${ymd(10)}`, `DTEND;VALUE=DATE:${ymd(12)}`]),
    ev('s3', ['SUMMARY:Dentist\\, Dr. Lee', `DTSTART:${ymd(15)}T143000`, `DTEND:${ymd(15)}T153000`, 'LOCATION:Main Street 5']),
    ev('s4', ['SUMMARY:Pay rent', `DTSTART;VALUE=DATE:${ymd(25)}`, 'RRULE:FREQ=MONTHLY;COUNT=12']),
    'END:VCALENDAR',
  ].join('\r\n')
}

function MonthPage({ month, occs, ws, print, w, h }: { month: Date; occs: Occurrence[]; ws: WeekStart; print?: boolean; w: number; h: number }) {
  const weeks = monthGrid(month.getFullYear(), month.getMonth(), ws).filter((r) => r.some((c) => c.inMonth))
  const names = ws === 'mon' ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return (
    <div style={{ containerType: 'inline-size', width: print ? `${w}mm` : '100%', aspectRatio: `${w} / ${h}`, overflow: 'hidden', background: '#fff', color: '#111', fontFamily: 'Arial, Helvetica, sans-serif', display: 'flex', flexDirection: 'column' }}>
      <div style={{ fontSize: '3cqw', fontWeight: 700, padding: '0 0 0.8cqw' }}>{monthName(month)}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gridTemplateRows: `auto repeat(${weeks.length},1fr)`, flex: 1, border: '0.1cqw solid #666', minHeight: 0 }}>
        {names.map((n) => <div key={n} style={{ fontSize: '1.2cqw', fontWeight: 700, textAlign: 'center', background: '#e5e7eb', padding: '0.3cqw', borderLeft: '0.1cqw solid #999' }}>{n}</div>)}
        {weeks.flat().map(({ date, inMonth }) => {
          const list = occurrencesOnDay(occs, date)
          const shown = list.slice(0, 3)
          return (
            <div key={date.getTime()} style={{ borderTop: '0.1cqw solid #999', borderLeft: '0.1cqw solid #999', padding: '0.3cqw 0.5cqw', overflow: 'hidden', background: inMonth ? '#fff' : '#f3f4f6', color: inMonth ? '#111' : '#9ca3af', minWidth: 0 }}>
              <div style={{ fontSize: '1.3cqw', fontWeight: 700 }}>{date.getDate()}</div>
              {inMonth && shown.map((o, i) => (
                <div key={i} style={{ fontSize: '1cqw', lineHeight: 1.25, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', ...(o.allDay ? { background: '#dbeafe', borderRadius: '0.2cqw', padding: '0 0.3cqw' } : {}) }}>
                  {!o.allDay && <b>{hhmm(o.start)} </b>}{o.summary}
                </div>
              ))}
              {inMonth && list.length > shown.length && <div style={{ fontSize: '1cqw', color: '#555' }}>+{list.length - shown.length} more</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function WeekPage({ start, occs, ws, print, w, h }: { start: Date; occs: Occurrence[]; ws: WeekStart; print?: boolean; w: number; h: number }) {
  const days = weekDays(start, ws)
  const last = days[6]
  return (
    <div style={{ containerType: 'inline-size', width: print ? `${w}mm` : '100%', aspectRatio: `${w} / ${h}`, overflow: 'hidden', background: '#fff', color: '#111', fontFamily: 'Arial, Helvetica, sans-serif', display: 'flex', flexDirection: 'column' }}>
      <div style={{ fontSize: '4cqw', fontWeight: 700, paddingBottom: '1.5cqw' }}>
        {days[0].toLocaleDateString('en', { month: 'short', day: 'numeric' })} - {last.toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })}
      </div>
      <div style={{ flex: 1, display: 'grid', gridTemplateRows: 'repeat(7,1fr)', border: '0.2cqw solid #666', minHeight: 0 }}>
        {days.map((d) => {
          const list = occurrencesOnDay(occs, d)
          return (
            <div key={d.getTime()} style={{ display: 'flex', gap: '2cqw', borderTop: '0.15cqw solid #999', padding: '1cqw 1.5cqw', overflow: 'hidden', background: d.getDay() === 0 || d.getDay() === 6 ? '#f9fafb' : '#fff' }}>
              <div style={{ width: '14cqw', flexShrink: 0, fontSize: '3cqw', fontWeight: 700 }}>
                {d.toLocaleDateString('en', { weekday: 'short' })}<br /><span style={{ fontSize: '2.4cqw', fontWeight: 400 }}>{d.toLocaleDateString('en', { month: 'short', day: 'numeric' })}</span>
              </div>
              <div style={{ flex: 1, minWidth: 0, fontSize: '2.5cqw', lineHeight: 1.3 }}>
                {list.slice(0, 6).map((o, i) => (
                  <div key={i} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <b>{o.allDay ? 'All day' : hhmm(o.start)}</b> {o.summary}{o.location ? <span style={{ color: '#555' }}> ({o.location})</span> : null}
                  </div>
                ))}
                {list.length > 6 && <div style={{ color: '#555' }}>+{list.length - 6} more</div>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function IcsPlanner({ onOutput, initialState }: ToolProps) {
  const [text, setText] = useState(() => (typeof initialState?.text === 'string' && initialState.text.includes('BEGIN:VEVENT') ? initialState.text : sampleIcs()))
  const [view, setView] = useState<View>(() => (initialState?.view === 'week' ? 'week' : 'month'))
  const [ws, setWs] = useState<WeekStart>(() => (initialState?.weekStart === 'sun' ? 'sun' : 'mon'))
  const [paper, setPaper] = useState<Paper>(() => (initialState?.paper === 'Letter' ? 'Letter' : 'A4'))
  const [focus, setFocus] = useState(() => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()) })
  const [rangeMode, setRangeMode] = useState<'this' | 'range'>('this')
  const [from, setFrom] = useState(() => monthKey(new Date()))
  const [to, setTo] = useState(() => monthKey(addMonths(new Date(), 2)))

  const parsed = useMemo(() => parseIcs(text), [text])
  const span = useMemo(() => eventRange(parsed.events), [parsed])

  const fromD = fromKey(from)
  const toD = fromKey(to)
  const rangeErr = rangeMode === 'range'
    ? (!fromD || !toD ? 'Pick both months.' : toD < fromD ? 'The end month must not be before the start month.'
      : (toD.getFullYear() - fromD.getFullYear()) * 12 + toD.getMonth() - fromD.getMonth() + 1 > MAX_MONTHS ? `Print at most ${MAX_MONTHS} months at once.` : '')
    : ''
  const focusMonth = new Date(focus.getFullYear(), focus.getMonth(), 1)
  const printMonths = useMemo(() => {
    if (rangeMode === 'this' || rangeErr || !fromD || !toD) return [focusMonth]
    const out: Date[] = []
    for (let m = fromD; m <= toD; m = addMonths(m, 1)) out.push(m)
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeMode, rangeErr, from, to, focus])
  const printWeeks = useMemo(() => {
    const first = weekDays(printMonths[0], ws)[0]
    const lastMonth = printMonths[printMonths.length - 1]
    const end = new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)
    const out: Date[] = []
    for (let d = first; d <= end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)) out.push(d)
    return out
  }, [printMonths, ws])

  const occs = useMemo(() => {
    const lo = new Date(Math.min(addMonths(focusMonth, 0).getTime(), printMonths[0].getTime()) - 8 * 86400000)
    const lastM = printMonths[printMonths.length - 1]
    const hi = new Date(Math.max(addMonths(focusMonth, 1).getTime(), addMonths(lastM, 1).getTime()) + 8 * 86400000)
    return expandAll(parsed.events, lo, hi)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, printMonths, focus])

  useEffect(() => {
    onOutput(
      { text: text.length < 90_000 ? text : '', view, weekStart: ws, paper },
      { events: parsed.events.length },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, view, ws, paper])

  const nav = (dir: number) => setFocus((f) => (view === 'month' ? new Date(f.getFullYear(), f.getMonth() + dir, 1) : new Date(f.getFullYear(), f.getMonth(), f.getDate() + 7 * dir)))
  const p = PAPER_MM[paper]
  const land = view === 'month'
  const pw = (land ? p.h : p.w) - 2 * MARGIN
  const ph = (land ? p.w : p.h) - 2 * MARGIN - 1
  const weekStartDate = weekDays(focus, ws)[0]
  const pages = view === 'month' ? printMonths.length : printWeeks.length
  const fmt = (d: Date) => d.toLocaleDateString('en', { month: 'short', year: 'numeric' })

  const readFile = async (files: File[]) => setText(await files[0].text())

  return (
    <>
      <Scroll className="print:hidden">
        <Column width="xl">
          <p className="text-sm text-d-muted">
            Load a .ics calendar file and print it as monthly wall calendars or weekly agendas. Does not sync, edit events or convert time zones. Saved only in this browser.
          </p>

          <Page className="flex flex-col gap-3">
            <FilePicker accept=".ics,text/calendar" onFiles={readFile} label="Choose a .ics file" />
            <Field id="ics-text" label="Or paste calendar text" hint="Starts with BEGIN:VCALENDAR. A sample for this month is loaded.">
              <TextArea id="ics-text" mono rows={4} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
            </Field>
            {parsed.events.length === 0
              ? <Notice tone="error">No events found. Check that the text contains BEGIN:VEVENT blocks.</Notice>
              : <Notice tone="ok">{parsed.events.length} event{parsed.events.length === 1 ? '' : 's'}{span ? `. Events from ${fmt(span.from)} to ${fmt(span.to)}` : ''}.</Notice>}
            {parsed.unsupported.length > 0 && (
              <Notice tone="info">
                Repeat rules not supported, these events show only once or not at all: {[...new Set(parsed.unsupported)].slice(0, 10).join(', ')}.
              </Notice>
            )}
            <p className="text-xs text-d-muted">Times with a time-zone name are shown as the wall-clock time written in the file; times ending in Z are converted to this device&apos;s time zone.</p>
          </Page>

          <div className="flex flex-wrap items-center gap-3">
            <Seg label="View" value={view} onChange={setView} options={[{ value: 'month', label: 'Monthly' }, { value: 'week', label: 'Weekly' }]} />
            <Seg label="Week starts on" value={ws} onChange={setWs} options={[{ value: 'mon', label: 'Mon' }, { value: 'sun', label: 'Sun' }]} />
            <Seg label="Paper" value={paper} onChange={setPaper} options={[{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }]} />
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <Btn size="lg" onClick={() => nav(-1)} aria-label={view === 'month' ? 'Previous month' : 'Previous week'}><ChevronLeft className="h-4 w-4" aria-hidden /> Previous</Btn>
            <Field id="ics-month" label="Go to month"><TextInput id="ics-month" type="month" value={monthKey(focus)} onChange={(e) => { const d = fromKey(e.target.value); if (d) setFocus(d) }} className="h-11" /></Field>
            <Btn size="lg" onClick={() => nav(1)} aria-label={view === 'month' ? 'Next month' : 'Next week'}>Next <ChevronRight className="h-4 w-4" aria-hidden /></Btn>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[640px] max-w-4xl rounded border border-d-border shadow-sm">
              {view === 'month'
                ? <MonthPage month={focusMonth} occs={occs} ws={ws} w={pw} h={ph} />
                : <div className="mx-auto max-w-xl"><WeekPage start={weekStartDate} occs={occs} ws={ws} w={pw} h={ph} /></div>}
            </div>
          </div>

          <Section title="Print">
            <div className="flex flex-wrap items-end gap-3">
              <Seg label="Print range" value={rangeMode} onChange={setRangeMode} options={[{ value: 'this', label: 'This month' }, { value: 'range', label: 'From - to' }]} />
              {rangeMode === 'range' && (
                <>
                  <Field id="ics-from" label="From month"><TextInput id="ics-from" type="month" value={from} onChange={(e) => setFrom(e.target.value)} className="h-11" /></Field>
                  <Field id="ics-to" label="To month"><TextInput id="ics-to" type="month" value={to} onChange={(e) => setTo(e.target.value)} className="h-11" /></Field>
                </>
              )}
              <Btn variant="primary" size="lg" disabled={!!rangeErr} onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden /> Print / Save as PDF ({pages} page{pages === 1 ? '' : 's'})</Btn>
            </div>
            {rangeErr && <Notice tone="error">{rangeErr}</Notice>}
            <p className="text-xs text-d-muted">Choose Save as PDF in the print dialog. {view === 'month' ? 'Monthly pages are landscape; up to 3 events show per day.' : 'Weekly pages are portrait.'}</p>
          </Section>
        </Column>
      </Scroll>

      <PrintSheet size={paper} orientation={land ? 'landscape' : 'portrait'} margin={`${MARGIN}mm`}>
        {view === 'month'
          ? printMonths.map((m, i) => <div key={m.getTime()} className={i < printMonths.length - 1 ? 'break-after-page' : ''}><MonthPage print month={m} occs={occs} ws={ws} w={pw} h={ph} /></div>)
          : printWeeks.map((d, i) => <div key={d.getTime()} className={i < printWeeks.length - 1 ? 'break-after-page' : ''}><WeekPage print start={d} occs={occs} ws={ws} w={pw} h={ph} /></div>)}
      </PrintSheet>
    </>
  )
}
