/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { SAMPLE_RESUME, EMPTY_RESUME, resumeToText, parseResume, atsCheck, lines } from '../src/lib/docs/resume.ts'
import { analyze, extractKeywords, highlight, detectSections, isQuantified, bulletsOf, SAMPLE_RESUME_TEXT, SAMPLE_JD, tokenize } from '../src/lib/docs/resumematch.ts'
import { generateBody, greeting, formatDate, wordCount, readingMinutes, letterWarnings, letterToText, SAMPLE_LETTER, todayISO, wordHint } from '../src/lib/docs/coverletter.ts'

// ---- resume ----
const txt = resumeToText(SAMPLE_RESUME)
assert.ok(txt.startsWith('ALEX RIVERA\n'))
assert.ok(txt.includes('\nEXPERIENCE\nSenior Software Engineer, Brightwave, Austin, TX (Mar 2021 - Present)\n- Led a team'))
assert.ok(txt.includes('\nSKILLS\nLanguages: TypeScript'))
assert.ok(!txt.includes('PROJECTS\n\n'))
assert.equal(resumeToText(EMPTY_RESUME), '\n')
assert.deepEqual(lines('- a\n\n• b \n c'), ['a', 'b', 'c'])

const ats = Object.fromEntries(atsCheck(SAMPLE_RESUME).map((i) => [i.id, i.ok]))
assert.deepEqual(ats, { contact: true, email: true, sections: true, long: true, latest: true, dates: false })
const mixed = atsCheck(SAMPLE_RESUME).find((i) => i.id === 'dates')
assert.ok(mixed.detail.includes('Month YYYY') && mixed.detail.includes('YYYY'))
const fixed = { ...SAMPLE_RESUME, education: [{ ...SAMPLE_RESUME.education[0], start: 'Aug 2014', end: 'May 2018' }] }
assert.ok(atsCheck(fixed).find((i) => i.id === 'dates').ok)
const bad = { ...SAMPLE_RESUME, contact: { ...SAMPLE_RESUME.contact, email: 'nope', phone: '' }, experience: [{ ...SAMPLE_RESUME.experience[0], bullets: 'x'.repeat(230) }] }
const badIds = atsCheck(bad).filter((i) => !i.ok).map((i) => i.id).sort()
assert.ok(badIds.includes('contact') && badIds.includes('email') && badIds.includes('long') && badIds.includes('latest'))

const rt = parseResume(JSON.parse(JSON.stringify(SAMPLE_RESUME)))
assert.ok(rt.ok); assert.deepEqual(rt.resume, SAMPLE_RESUME)
assert.equal(parseResume(null).ok, false)
assert.equal(parseResume([]).ok, false)
assert.equal(parseResume({ experience: [] }).ok, false)
assert.equal(parseResume({ contact: {}, experience: 'x' }).ok, false)
const lenient = parseResume({ contact: { name: 5, links: ['a', 'b', 'c', 'd'] }, fontSize: 99, look: 'zzz' })
assert.ok(lenient.ok); assert.equal(lenient.resume.contact.name, ''); assert.equal(lenient.resume.contact.links.length, 3)
assert.equal(lenient.resume.fontSize, 12); assert.equal(lenient.resume.look, 'classic')

// ---- matcher ----
assert.deepEqual(tokenize('Node.js, C++ and C# (Python.)').map((t) => t.raw), ['Node.js', 'C++', 'and', 'C#', 'Python'])
const kws = extractKeywords(SAMPLE_JD)
const keys = kws.map((k) => k.display)
for (const k of ['react', 'typescript', 'node.js', 'aws', 'kubernetes', 'postgresql', 'graphql', 'terraform']) assert.ok(keys.includes(k), `missing keyword ${k}: ${keys}`)
assert.ok(!keys.includes('the') && !keys.includes('experience'))
const a = analyze(SAMPLE_RESUME_TEXT, SAMPLE_JD)
const m = a.matched.map((k) => k.display), miss = a.missing.map((k) => k.display)
assert.ok(m.includes('react') && m.includes('typescript') && m.includes('postgresql'))
assert.ok(miss.includes('graphql') && miss.includes('terraform'))
assert.ok(a.coverage > 0.3 && a.coverage < 1)
assert.ok(a.missing.every((k, i, l) => !i || l[i - 1].weight >= k.weight), 'missing ordered by weight')
assert.ok(a.score >= 0 && a.score <= 100)
assert.equal(Math.round(a.breakdown.reduce((s, b) => s + b.points, 0)), a.score)
assert.ok(a.sections.find((s) => s.id === 'contact').present)
assert.deepEqual(a.sections.filter((s) => !s.present).map((s) => s.id), ['projects'])
assert.equal(a.bullets.total, 5); assert.ok(a.bullets.quantified === 3)
assert.ok(a.extra.includes('git'))
assert.equal(analyze('', '').score, 0)
assert.equal(analyze('hello', '').coverage, 0)
// plurals and punctuation
assert.ok(analyze('I write APIs in Node.js.', 'Need Node.js and API experience. API design. Node.js').matched.length >= 2)

assert.equal(isQuantified('Worked in 2019'), false)
assert.equal(isQuantified('Raised sales 12%'), true)
assert.equal(isQuantified('Saved $5k'), true)
assert.equal(isQuantified('Managed team'), false)
assert.deepEqual(bulletsOf('- one\n* two\nplain'), ['one', 'two'])
assert.ok(detectSections('Work Experience:\nEducation\nTECHNICAL SKILLS').filter((s) => s.present).map((s) => s.id).join() === 'experience,education,skills')

const hl = highlight('Used React & Node.js daily', new Set(['react', 'node.js']))
assert.deepEqual(hl.map((s) => [s.text, s.hit]), [['Used ', false], ['React', true], [' & ', false], ['Node.js', true], [' daily', false]])
assert.equal(hl.map((s) => s.text).join(''), 'Used React & Node.js daily')
assert.ok(highlight('machine learning rocks', new Set(['machine learning']))[0].hit)

// ---- cover letter ----
assert.equal(formatDate('2026-12-22'), '22 December 2026')
assert.equal(formatDate('2026-01-05'), '5 January 2026')
assert.equal(formatDate('soon'), 'soon')
assert.equal(formatDate('2026-13-01'), '2026-13-01')
assert.equal(todayISO(new Date(2026, 0, 9)), '2026-01-09')
assert.equal(greeting({ recipientName: '', salutation: 'Ms.' }), 'Dear Hiring Manager,')
assert.equal(greeting({ recipientName: 'Jane Smith', salutation: 'Ms.' }), 'Dear Ms. Smith,')
assert.equal(greeting({ recipientName: 'Jane Smith', salutation: '' }), 'Dear Jane Smith,')
for (const tone of ['professional', 'warm', 'concise']) {
  const f = { ...SAMPLE_LETTER, tone, recipientName: 'Jane Smith', salutation: 'Ms.' }
  const b = generateBody(f)
  assert.ok(b.startsWith('Dear Ms. Smith,\n\n'), tone)
  for (const s of ['Senior Software Engineer', 'Brightwave', 'your careers page', 'conversion by 18%', 'shared habit.']) assert.ok(b.includes(s), `${tone}: ${s}`)
  assert.equal(b.split('\n\n').length, 5, tone)
}
const prof = generateBody({ ...SAMPLE_LETTER, tone: 'professional' }), conc = generateBody({ ...SAMPLE_LETTER, tone: 'concise' })
assert.notEqual(prof, conc); assert.ok(wordCount(conc) < wordCount(prof))
assert.ok(generateBody({ ...SAMPLE_LETTER, why: 'because we care', tone: 'warm' }).includes('excited about Brightwave because we care.'))
const empty = generateBody({ ...SAMPLE_LETTER, role: '', company: '', achievements: '', why: '', source: '' })
assert.ok(empty.includes('the open position') && empty.includes('your company'))
assert.equal(wordCount('Well-known, it\'s 3 words? No: 5.'), 6)
assert.equal(wordCount(''), 0)
assert.equal(readingMinutes(0), 1); assert.equal(readingMinutes(400), 2)
assert.ok(wordHint(300).includes('Within')); assert.ok(wordHint(100).includes('short')); assert.ok(wordHint(500).includes('long'))
const warn = letterWarnings({ ...SAMPLE_LETTER, name: '', company: '', achievements: 'one' }, '')
assert.ok(warn.length >= 5 && warn.some((w) => w.includes('name')) && warn.some((w) => w.includes('company')))
assert.deepEqual(letterWarnings({ ...SAMPLE_LETTER, recipientName: 'J' }, 'x'), [])
const lt = letterToText({ ...SAMPLE_LETTER, date: '2026-12-22' }, 'Dear Hiring Manager,\n\nHi.')
assert.ok(lt.startsWith('Alex Rivera\nalex.rivera@example.com') && lt.includes('22 December 2026') && lt.includes('Engineering Manager\nBrightwave\n120 Market Street') && lt.endsWith('Sincerely,\nAlex Rivera\n'))

console.log('OK')
