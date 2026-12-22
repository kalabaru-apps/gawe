/** Resume vs job description keyword matcher. Pure and local. A rough guide, not how any real ATS scores. */

export const SKILLS = [
  'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'go', 'golang', 'rust', 'ruby', 'php', 'swift', 'kotlin', 'scala', 'sql', 'nosql', 'bash', 'html', 'css', 'sass',
  'react', 'angular', 'vue', 'next.js', 'node.js', 'express', 'django', 'flask', 'spring', 'rails', 'laravel', 'asp.net', 'graphql', 'rest', 'api', 'apis', 'microservices',
  'aws', 'azure', 'gcp', 'docker', 'kubernetes', 'terraform', 'ansible', 'jenkins', 'ci/cd', 'devops', 'linux', 'git', 'github', 'gitlab', 'jira', 'agile', 'scrum', 'kanban',
  'postgresql', 'postgres', 'mysql', 'mongodb', 'redis', 'elasticsearch', 'kafka', 'rabbitmq', 'snowflake', 'bigquery', 'spark', 'hadoop', 'airflow', 'etl',
  'machine learning', 'deep learning', 'data science', 'data analysis', 'data analytics', 'statistics', 'tensorflow', 'pytorch', 'pandas', 'numpy', 'nlp', 'llm', 'tableau', 'power bi', 'excel',
  'figma', 'sketch', 'photoshop', 'illustrator', 'ux', 'ui', 'user research', 'wireframing', 'prototyping', 'accessibility', 'responsive design',
  'seo', 'sem', 'google analytics', 'content marketing', 'social media', 'email marketing', 'copywriting', 'crm', 'salesforce', 'hubspot', 'a/b testing',
  'project management', 'product management', 'stakeholder management', 'roadmap', 'budgeting', 'forecasting', 'financial analysis', 'accounting', 'auditing', 'compliance', 'risk management',
  'leadership', 'communication', 'collaboration', 'mentoring', 'problem solving', 'negotiation', 'customer service', 'customer success', 'sales', 'operations', 'supply chain', 'logistics',
  'testing', 'unit testing', 'jest', 'cypress', 'selenium', 'qa', 'security', 'cybersecurity', 'encryption', 'networking', 'tcp/ip', 'oauth', 'sso',
  'recruiting', 'onboarding', 'training', 'payroll', 'six sigma', 'lean', 'sap', 'erp',
]

const STOP = new Set(('a about above after again all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its just me more most my no nor not of off on once only or other our out over own same she should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your ' +
  'ability able across experience years year work working works team teams strong role roles job candidate candidates looking must required require requirements preferred responsibilities responsibility skills skill knowledge etc including include includes using use used good great excellent proven demonstrated plus well new best etc company position join ideal need needs seeking apply benefits equal opportunity employer day days based within related relevant familiarity understanding solid highly high').split(' '))

export interface Tok { raw: string; norm: string; start: number; end: number }

const TOKEN = /[A-Za-z0-9][A-Za-z0-9+#.]*(?:[-'/][A-Za-z0-9+#.]+)*/g

function stem(w: string) {
  return w.length > 3 && !/[.+#/]/.test(w) && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') ? w.slice(0, -1) : w
}

export function tokenize(text: string): Tok[] {
  const out: Tok[] = []
  for (const m of text.matchAll(TOKEN)) {
    const raw = m[0].replace(/\.+$/, '')
    if (!raw) continue
    out.push({ raw, norm: stem(raw.toLowerCase()), start: m.index!, end: m.index! + raw.length })
  }
  return out
}

const keyOf = (phrase: string) => phrase.split(/\s+/).map((w) => stem(w.toLowerCase())).join(' ')
const SKILL_KEYS = new Set(SKILLS.map(keyOf))
const isStop = (t: Tok) => STOP.has(t.raw.toLowerCase())

export interface Keyword { key: string; display: string; weight: number; matched: boolean }

function sentenceStart(text: string, at: number) {
  const before = text.slice(0, at).replace(/[ \t]+$/, '')
  return !before || /[.!?\n•*:-]$/.test(before)
}

export function extractKeywords(jd: string, limit = 40): Omit<Keyword, 'matched'>[] {
  const toks = tokenize(jd)
  const map = new Map<string, { display: string; count: number; cap: boolean; n: number; first: number }>()
  for (let i = 0; i < toks.length; i++) {
    for (let n = 1; n <= 3 && i + n <= toks.length; n++) {
      const win = toks.slice(i, i + n)
      if (n > 1 && jd.slice(win[0].end, win[n - 1].start).replace(/[ \t]/g, '') !== '') continue
      if (win.some(isStop)) continue
      if (n === 1 && (win[0].raw.length < 2 || /^\d+$/.test(win[0].raw))) continue
      if (win.some((t) => /^\d+$/.test(t.raw))) continue
      const key = win.map((t) => t.norm).join(' ')
      const cap = n === 1 && /^[A-Z]/.test(win[0].raw) && !sentenceStart(jd, win[0].start)
      const e = map.get(key)
      if (e) { e.count++; e.cap ||= cap } else map.set(key, { display: win.map((t) => t.raw.toLowerCase()).join(' '), count: 1, cap, n, first: i })
    }
  }
  let kept = [...map.entries()]
    .map(([key, e]) => ({ key, ...e, skill: SKILL_KEYS.has(key) }))
    .filter((e) => e.skill || e.count >= 2 || (e.n === 1 && e.cap && e.display.length >= 3))
    .map((e) => ({ ...e, weight: e.count + (e.skill ? 3 : 0) + (e.cap ? 1 : 0) }))
  // a single word that only ever appears inside a kept phrase adds nothing
  const phrases = kept.filter((e) => e.n > 1)
  kept = kept.filter((e) => e.n > 1 || e.skill || !phrases.some((p) => (` ${p.key} `).includes(` ${e.key} `) && p.count >= e.count))
  kept.sort((a, b) => b.weight - a.weight || a.first - b.first)
  return kept.slice(0, limit).map((e) => ({ key: e.key, display: e.display, weight: e.weight }))
}

export const resumeKeySet = (resume: string) => ` ${tokenize(resume).map((t) => t.norm).join(' ')} `

// ---- sections ----
const HEADINGS: Record<string, string[]> = {
  summary: ['summary', 'professional summary', 'profile', 'objective', 'about', 'about me', 'career summary'],
  experience: ['experience', 'work experience', 'professional experience', 'employment', 'employment history', 'work history', 'career history'],
  education: ['education', 'academic background', 'education and training', 'academics'],
  skills: ['skills', 'technical skills', 'core competencies', 'key skills', 'skills and tools', 'competencies'],
  projects: ['projects', 'personal projects', 'selected projects', 'key projects'],
}
const LABEL: Record<string, string> = { summary: 'Summary', experience: 'Experience', education: 'Education', skills: 'Skills', projects: 'Projects', contact: 'Contact info' }
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@.]{2,}/
const PHONE = /\+?\d[\d\s().-]{7,}\d/

export function detectSections(resume: string) {
  const found = new Set<string>()
  for (const line of resume.split(/\r?\n/)) {
    const h = line.toLowerCase().replace(/&/g, 'and').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
    if (!h) continue
    for (const [id, names] of Object.entries(HEADINGS)) if (names.includes(h)) found.add(id)
  }
  if (EMAIL.test(resume) && PHONE.test(resume)) found.add('contact')
  return Object.keys(LABEL).map((id) => ({ id, label: LABEL[id], present: found.has(id) }))
}

// ---- bullets ----
const BULLET = /^\s*[-•*–▪·●◦]\s+/
const isHeading = (l: string) => Object.values(HEADINGS).some((n) => n.includes(l.toLowerCase().replace(/[^a-z ]/g, '').trim()))

export function bulletsOf(resume: string): string[] {
  const ls = resume.split(/\r?\n/)
  const marked = ls.filter((l) => BULLET.test(l)).map((l) => l.replace(BULLET, '').trim())
  if (marked.length) return marked
  return ls.map((l) => l.trim()).filter((l) => l.length >= 50 && !isHeading(l))
}

/** Numbers, percentages, currency. Plain years (1990-2099) do not count as impact. */
export function isQuantified(b: string) {
  const s = b.replace(/\b(19|20)\d{2}\b/g, ' ')
  return /\d/.test(s) || /[$€£%]/.test(s) || /\b(?:rp|idr|usd)\b/i.test(s)
}

// ---- analysis ----
export interface Analysis {
  keywords: Keyword[]
  matched: Keyword[]
  missing: Keyword[]
  extra: string[]
  coverage: number
  sections: { id: string; label: string; present: boolean }[]
  bullets: { total: number; quantified: number; unquantified: string[] }
  score: number
  breakdown: { id: string; label: string; points: number; max: number; note: string }[]
}

export function analyze(resume: string, jd: string): Analysis {
  const text = resumeKeySet(resume)
  const keywords = extractKeywords(jd).map((k) => ({ ...k, matched: text.includes(` ${k.key} `) }))
  const matched = keywords.filter((k) => k.matched)
  const missing = keywords.filter((k) => !k.matched)
  const total = keywords.reduce((s, k) => s + k.weight, 0)
  const coverage = total ? matched.reduce((s, k) => s + k.weight, 0) / total : 0
  const jdKeys = new Set(keywords.map((k) => k.key))
  const extra = SKILLS.filter((s) => { const k = keyOf(s); return text.includes(` ${k} `) && !jdKeys.has(k) }).slice(0, 20)

  const sections = detectSections(resume)
  const have = sections.filter((s) => s.present).length
  const bl = bulletsOf(resume)
  const quant = bl.filter(isQuantified)
  const ratio = bl.length ? quant.length / bl.length : 0

  const kw = coverage * 60, sec = (have / sections.length) * 20, imp = Math.min(1, ratio / 0.5) * 20
  const breakdown = [
    { id: 'keywords', label: 'Keywords (60%)', points: kw, max: 60, note: keywords.length ? `${matched.length} of ${keywords.length} job keywords found, weighted by importance.` : 'No keywords could be taken from the job description yet.' },
    { id: 'sections', label: 'Sections (20%)', points: sec, max: 20, note: `${have} of ${sections.length} standard sections found.` },
    { id: 'impact', label: 'Measurable results (20%)', points: imp, max: 20, note: bl.length ? `${quant.length} of ${bl.length} bullets show a number. Half or more earns full points.` : 'No bullet points found. Start lines with "-".' },
  ].map((b) => ({ ...b, points: Math.round(b.points * 10) / 10 }))
  return {
    keywords, matched, missing, extra, coverage, sections,
    bullets: { total: bl.length, quantified: quant.length, unquantified: bl.filter((b) => !isQuantified(b)) },
    score: Math.round(kw + sec + imp),
    breakdown,
  }
}

/** Split text into plain and highlighted parts for rendering (the caller escapes via React or esc()). */
export function highlight(text: string, keys: Set<string>): { text: string; hit: boolean }[] {
  const toks = tokenize(text)
  const marks: [number, number][] = []
  for (let i = 0; i < toks.length; ) {
    let len = 0
    for (let n = Math.min(3, toks.length - i); n >= 1; n--) {
      const win = toks.slice(i, i + n)
      if (n > 1 && text.slice(win[0].end, win[n - 1].start).replace(/[ \t]/g, '') !== '') continue
      if (keys.has(win.map((t) => t.norm).join(' '))) { len = n; break }
    }
    if (len) { marks.push([toks[i].start, toks[i + len - 1].end]); i += len } else i++
  }
  const out: { text: string; hit: boolean }[] = []
  let at = 0
  for (const [s, e] of marks) {
    if (s > at) out.push({ text: text.slice(at, s), hit: false })
    out.push({ text: text.slice(s, e), hit: true })
    at = e
  }
  if (at < text.length) out.push({ text: text.slice(at), hit: false })
  return out
}

export const SAMPLE_RESUME_TEXT = `Alex Rivera
alex.rivera@example.com | +1 555 010 4477 | Austin, TX

Summary
Software engineer with 6 years of experience building web products in TypeScript and React.

Experience
Senior Software Engineer, Brightwave (2021 - Present)
- Led a team of 4 engineers to rebuild the checkout flow, lifting conversion by 18%
- Cut API response time from 800 ms to 220 ms with caching and SQL indexes
- Mentored junior developers and ran weekly code reviews
Software Engineer, Northfield Labs (2018 - 2021)
- Built a React dashboard used by 12,000 customers
- Moved services to Docker and Kubernetes on AWS

Education
B.S. Computer Science, University of Texas at Austin

Skills
TypeScript, JavaScript, React, Node.js, PostgreSQL, Docker, Git
`

export const SAMPLE_JD = `Senior Full-Stack Engineer

We are looking for a Senior Full-Stack Engineer to build our customer platform. You will work with React, TypeScript and Node.js, design REST APIs, and own services running on AWS and Kubernetes.

Requirements:
- 5+ years building production web applications
- Strong experience with PostgreSQL and GraphQL
- Experience with CI/CD pipelines, Docker and Terraform
- Comfortable with unit testing and code reviews
- Clear communication and mentoring of other engineers
`
