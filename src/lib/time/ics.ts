// Minimal ICS writer for timed (floating local) events. Pure, no DOM.
import { parseIso, jdnToIso } from './jdn.ts'

export interface IcsEvent { uid: string; start: string; end: string; summary: string; description?: string }

const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n')
const pad = (n: number) => String(n).padStart(2, '0')

/** ICS local date-time (no zone) from yyyy-mm-dd plus minutes after midnight; minutes >= 1440 roll to later days. */
export function icsLocal(iso: string, minutes: number): string {
  const j = parseIso(iso)
  if (j === null) throw new RangeError('date must be yyyy-mm-dd')
  const day = jdnToIso(j + Math.floor(minutes / 1440)).replace(/-/g, '')
  const m = ((minutes % 1440) + 1440) % 1440
  return `${day}T${pad(Math.floor(m / 60))}${pad(m % 60)}00`
}

function fold(line: string): string {
  // ponytail: folds by UTF-16 units at 73, may split a surrogate pair; add byte-aware folding when emoji titles matter
  const out: string[] = []
  for (let i = 0; i < line.length; i += 73) out.push(line.slice(i, i + 73))
  return out.join('\r\n ')
}

export function buildIcs(prodId: string, events: IcsEvent[], stamp: string): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//Gawe//${prodId}//EN`, 'CALSCALE:GREGORIAN']
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}@gawe`, `DTSTAMP:${stamp}`, `DTSTART:${e.start}`, `DTEND:${e.end}`, `SUMMARY:${esc(e.summary)}`)
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
