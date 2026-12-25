// Persona builder: data model, printable card lines and JSON round trip. No DOM, no PDF library here.

export interface Persona {
  name: string
  role: string
  ageRange: string
  summary: string
  goals: string[]
  frustrations: string[]
  behaviours: string[]
  quotes: string[]
}

export const PERSONA_DISCLAIMER = {
  en: 'Fictional persona for design discussion. Not a real person. Replace with findings from your own research.',
  id: 'Persona fiktif untuk diskusi desain. Bukan orang sungguhan. Ganti dengan temuan riset Anda sendiri.',
}

export const MAX_LIST = 12

/** Split a textarea into trimmed, non-empty items, capped at MAX_LIST. */
export function splitLines(text: string): string[] {
  return text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, MAX_LIST)
}

export function examplePersona(): Persona {
  return {
    name: 'Rina (fictional)',
    role: 'Small shop owner who sells online',
    ageRange: '30-39',
    summary: 'Runs a two-person shop and answers every order by hand.',
    goals: ['Ship orders on time', 'Spend less time on chat replies'],
    frustrations: ['Reports are hard to read on a phone', 'Payment links expire too soon'],
    behaviours: ['Checks the app between deliveries', 'Prefers WhatsApp for customer contact'],
    quotes: ['If it takes more than three taps, I will not use it.'],
  }
}

export function emptyPersona(): Persona {
  return { name: '', role: '', ageRange: '', summary: '', goals: [], frustrations: [], behaviours: [], quotes: [] }
}

export interface CardSection { label: string; lines: string[] }

/** Card content in one language. Name is printed with the fictional note so it never reads as a real person. */
export function personaCard(p: Persona, lang: 'en' | 'id'): { title: string; sub: string; sections: CardSection[]; disclaimer: string } {
  const L = lang === 'id'
    ? { role: 'Peran', age: 'Rentang usia', summary: 'Ringkasan', goals: 'Tujuan', frust: 'Frustrasi', beh: 'Perilaku', quotes: 'Kutipan' }
    : { role: 'Role', age: 'Age range', summary: 'Summary', goals: 'Goals', frust: 'Frustrations', beh: 'Behaviours', quotes: 'Quotes' }
  const sub = [`${L.role}: ${p.role || '-'}`, `${L.age}: ${p.ageRange || '-'}`].join('  |  ')
  const sections: CardSection[] = [
    { label: L.summary, lines: p.summary ? [p.summary] : [] },
    { label: L.goals, lines: p.goals },
    { label: L.frust, lines: p.frustrations },
    { label: L.beh, lines: p.behaviours },
    { label: L.quotes, lines: p.quotes.map((q) => `"${q}"`) },
  ].filter((s) => s.lines.length > 0)
  return { title: p.name || '-', sub, sections, disclaimer: PERSONA_DISCLAIMER[lang] }
}

export function personaToJson(p: Persona): string {
  return JSON.stringify({ format: 'gawe-persona', version: 1, fictional: true, ...p }, null, 2)
}

export type ParseResult = { ok: true; persona: Persona } | { ok: false; error: string }

const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 500) : '')
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((s) => s.slice(0, 300)).slice(0, MAX_LIST) : [])

/** Reads a file saved by personaToJson. Never throws. */
export function parsePersonaJson(text: string): ParseResult {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return { ok: false, error: 'Not valid JSON.' } }
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'File is not a persona object.' }
  const o = raw as Record<string, unknown>
  if (o.format !== 'gawe-persona') return { ok: false, error: 'Missing format marker gawe-persona.' }
  return {
    ok: true,
    persona: {
      name: str(o.name), role: str(o.role), ageRange: str(o.ageRange), summary: str(o.summary),
      goals: list(o.goals), frustrations: list(o.frustrations), behaviours: list(o.behaviours), quotes: list(o.quotes),
    },
  }
}
