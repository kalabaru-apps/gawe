/** Resume data model, plain-text export, JSON import validation and ATS checks. Pure: no React, no DOM. */

export type Look = 'classic' | 'modern' | 'compact'
export type Paper = 'A4' | 'Letter'

export interface Job { company: string; title: string; location: string; start: string; end: string; bullets: string }
export interface Edu { school: string; degree: string; start: string; end: string; notes: string }
export interface Project { name: string; link: string; bullets: string }
export interface Resume {
  contact: { name: string; headline: string; email: string; phone: string; location: string; links: string[] }
  summary: string
  experience: Job[]
  education: Edu[]
  skills: string
  projects: Project[]
  certifications: string
  look: Look
  paper: Paper
  fontSize: number
}

export const PAPERS: Record<Paper, { w: number; h: number }> = { A4: { w: 210, h: 297 }, Letter: { w: 215.9, h: 279.4 } }
export const MARGIN_MM = 15
export const LOOKS: { value: Look; label: string }[] = [
  { value: 'classic', label: 'Classic' },
  { value: 'modern', label: 'Modern' },
  { value: 'compact', label: 'Compact' },
]

export const EMPTY_RESUME: Resume = {
  contact: { name: '', headline: '', email: '', phone: '', location: '', links: [] },
  summary: '',
  experience: [],
  education: [],
  skills: '',
  projects: [],
  certifications: '',
  look: 'classic',
  paper: 'A4',
  fontSize: 10,
}

export const SAMPLE_RESUME: Resume = {
  contact: {
    name: 'Alex Rivera',
    headline: 'Full-Stack Software Engineer',
    email: 'alex.rivera@example.com',
    phone: '+1 555 010 4477',
    location: 'Austin, TX',
    links: ['linkedin.com/in/alexrivera', 'github.com/alexrivera'],
  },
  summary: 'Software engineer with 6 years of experience building web products used by hundreds of thousands of people. Strong in TypeScript, React and Node.js, with a habit of measuring results.',
  experience: [
    {
      company: 'Brightwave', title: 'Senior Software Engineer', location: 'Austin, TX', start: 'Mar 2021', end: 'Present',
      bullets: 'Led a team of 4 engineers to rebuild the checkout flow, lifting conversion by 18%\nCut API response time from 800 ms to 220 ms by adding caching and query indexes\nMentored 5 junior developers and ran weekly code reviews across 3 services\nIntroduced end-to-end tests that reduced production bugs by 35%',
    },
    {
      company: 'Northfield Labs', title: 'Software Engineer', location: 'Remote', start: 'Jun 2018', end: 'Feb 2021',
      bullets: 'Built a React dashboard used by 12,000 customers each month\nMigrated 40 services to Docker and Kubernetes, saving $30k per year in hosting\nWrote internal libraries adopted by 6 teams',
    },
  ],
  education: [{ school: 'University of Texas at Austin', degree: 'B.S. Computer Science', start: '2014', end: '2018', notes: 'Graduated with honors' }],
  skills: 'Languages: TypeScript, JavaScript, Python, SQL\nFrameworks: React, Next.js, Node.js, Express\nTools: Docker, Kubernetes, PostgreSQL, AWS, Git',
  projects: [{ name: 'Open-source form library', link: 'github.com/alexrivera/forms', bullets: 'Maintains a form validation library with 2,500 GitHub stars\nReduced bundle size by 40% in version 3' }],
  certifications: 'AWS Certified Developer - Associate (2022)',
  look: 'classic',
  paper: 'A4',
  fontSize: 10,
}

export const lines = (s: string) => s.split(/\r?\n/).map((l) => l.replace(/^\s*[-•*–▪]\s*/, '').trim()).filter(Boolean)

export function dateRange(start: string, end: string) {
  const s = start.trim(), e = end.trim()
  return s && e ? `${s} - ${e}` : s || e
}

export function resumeToText(r: Resume): string {
  const out: string[] = []
  const c = r.contact
  if (c.name.trim()) out.push(c.name.trim().toUpperCase())
  if (c.headline.trim()) out.push(c.headline.trim())
  const contact = [c.email, c.phone, c.location, ...c.links].map((x) => x.trim()).filter(Boolean)
  if (contact.length) out.push(contact.join(' | '))
  const block = (title: string, body: string[]) => { if (body.length) out.push('', title, ...body) }
  block('SUMMARY', r.summary.trim() ? [r.summary.trim()] : [])
  block('EXPERIENCE', r.experience.flatMap((j, i) => {
    const head = [j.title, j.company, j.location].map((x) => x.trim()).filter(Boolean).join(', ')
    const d = dateRange(j.start, j.end)
    return [...(i ? [''] : []), [head, d && `(${d})`].filter(Boolean).join(' '), ...lines(j.bullets).map((b) => `- ${b}`)]
  }))
  block('EDUCATION', r.education.flatMap((e, i) => {
    const head = [e.degree, e.school].map((x) => x.trim()).filter(Boolean).join(', ')
    const d = dateRange(e.start, e.end)
    return [...(i ? [''] : []), [head, d && `(${d})`].filter(Boolean).join(' '), ...(e.notes.trim() ? [e.notes.trim()] : [])]
  }))
  block('SKILLS', lines(r.skills))
  block('PROJECTS', r.projects.flatMap((p, i) => [
    ...(i ? [''] : []), [p.name.trim(), p.link.trim() && `(${p.link.trim()})`].filter(Boolean).join(' '), ...lines(p.bullets).map((b) => `- ${b}`),
  ]))
  block('CERTIFICATIONS', lines(r.certifications).map((l) => `- ${l}`))
  return out.join('\n') + '\n'
}

// ---- JSON import ----
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const arr = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)) : []

/** Validate untrusted JSON (file import or restored state). Missing optional fields get defaults. */
export function parseResume(raw: unknown): { ok: true; resume: Resume } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'This file is not a resume backup (expected a JSON object).' }
  const o = raw as Record<string, unknown>
  const c = o.contact
  if (!c || typeof c !== 'object' || Array.isArray(c)) return { ok: false, error: 'This file has no "contact" section, so it is not a resume backup from this tool.' }
  for (const k of ['experience', 'education', 'projects', 'contact'] as const) {
    if (k !== 'contact' && o[k] !== undefined && !Array.isArray(o[k])) return { ok: false, error: `"${k}" must be a list.` }
  }
  const cc = c as Record<string, unknown>
  const look = (['classic', 'modern', 'compact'] as const).find((l) => l === o.look) ?? 'classic'
  const paper = o.paper === 'Letter' ? 'Letter' : 'A4'
  const fs = Number(o.fontSize)
  return {
    ok: true,
    resume: {
      contact: {
        name: str(cc.name), headline: str(cc.headline), email: str(cc.email), phone: str(cc.phone), location: str(cc.location),
        links: Array.isArray(cc.links) ? cc.links.map(str).filter(Boolean).slice(0, 3) : [],
      },
      summary: str(o.summary),
      experience: arr(o.experience).map((j) => ({ company: str(j.company), title: str(j.title), location: str(j.location), start: str(j.start), end: str(j.end), bullets: str(j.bullets) })),
      education: arr(o.education).map((e) => ({ school: str(e.school), degree: str(e.degree), start: str(e.start), end: str(e.end), notes: str(e.notes) })),
      skills: str(o.skills),
      projects: arr(o.projects).map((p) => ({ name: str(p.name), link: str(p.link), bullets: str(p.bullets) })),
      certifications: str(o.certifications),
      look,
      paper,
      fontSize: Number.isFinite(fs) ? Math.min(12, Math.max(8, fs)) : 10,
    },
  }
}

// ---- ATS check ----
export interface AtsItem { id: string; ok: boolean; label: string; detail: string }

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?'
function dateFormat(d: string): string {
  const s = d.trim().toLowerCase()
  if (!s || /^(present|current|now|ongoing)$/.test(s)) return ''
  if (new RegExp(`^${MONTH}\\s+\\d{4}$`).test(s)) return 'Month YYYY'
  if (/^\d{1,2}\/\d{4}$/.test(s)) return 'MM/YYYY'
  if (/^\d{4}-\d{2}$/.test(s)) return 'YYYY-MM'
  if (/^\d{4}$/.test(s)) return 'YYYY'
  return 'other'
}

export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(e.trim())

export function atsCheck(r: Resume): AtsItem[] {
  const c = r.contact
  const missing = [!c.name.trim() && 'name', !c.email.trim() && 'email', !c.phone.trim() && 'phone'].filter(Boolean)
  const hasExp = r.experience.some((j) => j.company.trim() || j.title.trim())
  const hasEdu = r.education.some((e) => e.school.trim() || e.degree.trim())
  const all = [...r.experience.flatMap((j) => lines(j.bullets)), ...r.projects.flatMap((p) => lines(p.bullets))]
  const long = all.filter((b) => b.length > 220).length
  const latest = r.experience[0] ? lines(r.experience[0].bullets).length : 0
  const fmts = new Set<string>()
  for (const d of [...r.experience, ...r.education].flatMap((x) => [x.start, x.end])) { const f = dateFormat(d); if (f) fmts.add(f) }
  const dateOk = fmts.size <= 1 && !fmts.has('other')
  return [
    { id: 'contact', ok: !missing.length, label: 'Name, email and phone', detail: missing.length ? `Missing: ${missing.join(', ')}.` : 'All three are present.' },
    { id: 'email', ok: !c.email.trim() || isEmail(c.email), label: 'Email looks valid', detail: !c.email.trim() ? 'No email entered yet.' : isEmail(c.email) ? 'Looks fine.' : 'Check the spelling, for example name@example.com.' },
    { id: 'sections', ok: hasExp && hasEdu, label: 'Experience and Education sections', detail: hasExp && hasEdu ? 'Both are present.' : `Missing: ${[!hasExp && 'Experience', !hasEdu && 'Education'].filter(Boolean).join(' and ')}.` },
    { id: 'long', ok: long === 0, label: 'No bullet longer than about 220 characters', detail: long ? `${long} bullet${long > 1 ? 's are' : ' is'} too long. Split ${long > 1 ? 'them' : 'it'}.` : 'All bullets are short enough.' },
    { id: 'latest', ok: latest >= 3, label: 'At least 3 bullets in the latest job', detail: r.experience[0] ? `Latest job has ${latest} bullet${latest === 1 ? '' : 's'}.` : 'Add your latest job first in the list.' },
    { id: 'dates', ok: dateOk, label: 'Dates use one format', detail: dateOk ? (fmts.size ? `All dates use ${[...fmts][0]}.` : 'No dates entered.') : `Mixed formats found: ${[...fmts].join(', ')}. Pick one, such as "Mar 2021".` },
  ]
}
