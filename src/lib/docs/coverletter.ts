/** Cover letter text from fields. Deterministic templates (no AI). Pure: no React, no DOM. */

export type Tone = 'professional' | 'warm' | 'concise'
export type Template = 'formal' | 'modern' | 'minimal'
export type Paper = 'A4' | 'Letter'

export interface Letter {
  name: string; contact: string; date: string
  recipientName: string; salutation: string; recipientTitle: string; company: string; address: string
  role: string; source: string; achievements: string; why: string; closing: string
  tone: Tone; template: Template; paper: Paper
}

export const PAPERS: Record<Paper, { w: number; h: number }> = { A4: { w: 210, h: 297 }, Letter: { w: 215.9, h: 279.4 } }
export const MARGIN_MM = 22

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function todayISO(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

/** "2026-12-22" becomes "22 December 2026". Anything else is returned as typed. */
export function formatDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) return iso.trim()
  return `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}`
}

export const lines = (s: string) => s.split(/\r?\n/).map((l) => l.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean)

export function greeting(f: Pick<Letter, 'recipientName' | 'salutation'>) {
  const n = f.recipientName.trim()
  if (!n) return 'Dear Hiring Manager,'
  const last = n.split(/\s+/).pop()!
  return f.salutation.trim() ? `Dear ${f.salutation.trim()} ${last},` : `Dear ${n},`
}

export const signoff = (t: Tone) => ({ professional: 'Sincerely,', warm: 'Warm regards,', concise: 'Best regards,' })[t]

const sentence = (s: string) => { const t = s.trim().replace(/^because\s+/i, ''); return /[.!?]$/.test(t) ? t : t + '.' }

export function generateBody(f: Letter): string {
  const role = f.role.trim() || 'the open position'
  const company = f.company.trim() || 'your company'
  const src = f.source.trim()
  const ach = lines(f.achievements)
  const t = f.tone

  const p1 = {
    professional: `I am writing to apply for the ${role} position at ${company}${src ? `, which I found through ${src}` : ''}. My background fits the needs of this role, and I am keen to contribute to your team.`,
    warm: `I was delighted to see the ${role} opening at ${company}${src ? ` through ${src}` : ''}, and I would love to be considered for it.`,
    concise: `I am applying for the ${role} role at ${company}${src ? ` (found through ${src})` : ''}.`,
  }[t]

  const intro = { professional: 'Highlights of my experience include:', warm: 'A few things I am proud of:', concise: 'Key results:' }[t]
  const p2 = ach.length
    ? `${intro}\n${ach.map((a) => `- ${a.replace(/[.]$/, '')}`).join('\n')}`
    : { professional: 'I would welcome the chance to share more about my experience and results.', warm: 'I would be happy to tell you more about my experience and what I have achieved.', concise: 'My experience is detailed in my resume.' }[t]

  const p3 = f.why.trim()
    ? { professional: `I am drawn to ${company} because ${sentence(f.why)}`, warm: `I am especially excited about ${company} because ${sentence(f.why)}`, concise: `Why ${company}: ${sentence(f.why)}` }[t]
    : { professional: `I would bring focus and reliability to ${role} at ${company}.`, warm: `I would bring care and energy to ${role} at ${company}.`, concise: `I can start contributing to ${company} quickly.` }[t]

  const close = f.closing.trim() || {
    professional: 'Thank you for your time and consideration. I look forward to discussing how I can contribute.',
    warm: 'Thank you so much for reading. I would be glad to talk whenever suits you.',
    concise: 'Thank you for your time. I am available for an interview at your convenience.',
  }[t]

  return [greeting(f), p1, p2, p3, close].join('\n\n')
}

export const wordCount = (s: string) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length
export const readingMinutes = (words: number) => Math.max(1, Math.round(words / 200))

export function wordHint(n: number) {
  if (n === 0) return 'Nothing written yet.'
  if (n < 250) return `${n} words. A little short: about 250-400 words is typical.`
  if (n > 400) return `${n} words. A little long: about 250-400 words is typical.`
  return `${n} words. Within the usual 250-400 range.`
}

export function letterWarnings(f: Letter, body: string): string[] {
  const w: string[] = []
  if (!f.name.trim()) w.push('Add your name.')
  if (!f.contact.trim()) w.push('Add contact lines (email, phone) so they can reach you.')
  if (!f.role.trim()) w.push('Add the role you are applying for.')
  if (!f.company.trim()) w.push('Add the company name.')
  if (!f.recipientName.trim()) w.push('No recipient name: the letter opens with "Dear Hiring Manager,".')
  if (lines(f.achievements).length < 2) w.push('Add 2 or 3 key achievements; they make the letter specific.')
  if (!body.trim()) w.push('The letter body is empty. Press "Regenerate from fields".')
  return w
}

export function letterToText(f: Letter, body: string): string {
  const recipient = [f.recipientName, f.recipientTitle, f.company, ...lines(f.address)].map((x) => x.trim()).filter(Boolean)
  return [
    [f.name.trim(), ...lines(f.contact)].filter(Boolean).join('\n'),
    formatDate(f.date),
    recipient.join('\n'),
    body.trim(),
    [signoff(f.tone), f.name.trim()].filter(Boolean).join('\n'),
  ].filter(Boolean).join('\n\n') + '\n'
}

export const SAMPLE_LETTER: Letter = {
  name: 'Alex Rivera',
  contact: 'alex.rivera@example.com\n+1 555 010 4477\nAustin, TX',
  date: '',
  recipientName: '',
  salutation: '',
  recipientTitle: 'Engineering Manager',
  company: 'Brightwave',
  address: '120 Market Street\nAustin, TX 78701',
  role: 'Senior Software Engineer',
  source: 'your careers page',
  achievements: 'Led a team of 4 to rebuild checkout, lifting conversion by 18%\nCut API response time from 800 ms to 220 ms\nMentored 5 junior developers',
  why: 'your team ships products that people use every day and treats quality as a shared habit',
  closing: '',
  tone: 'professional',
  template: 'formal',
  paper: 'A4',
}
