/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/p5-research-b.check.ts
import assert from 'node:assert/strict'
import { parseSortCsv, sessionRows, similarity, singleLinkage, mergeOrderText, dendrogramText, matrixCsv } from '../src/lib/uiux/cardsort.ts'
import { coerce, autoMap, parseGrid, responsesFromGrid, summarize, susScore, susSummary, susQuestions, npsBreakdown, npsValues, summaryCsv, SAMPLE_QUESTIONS } from '../src/lib/uiux/survey.ts'
import { stamp, elapsed, startTimer, pauseTimer, IDLE, filterNotes, quoteBank, isParticipantCode, notesMarkdown, notesCsv } from '../src/lib/uiux/notes.ts'
import { groupBounds, outline, outlineMarkdown, nudge, wrapWith, NOTE_W, NOTE_H } from '../src/lib/uiux/affinity.ts'

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `expected ${b}, got ${a}`)

// ---- card sorting: 4 cards A B C D, 3 participants
const cards = ['A', 'B', 'C', 'D']
const csv = 'participant,card,group\nP1,A,x\nP1,B,x\nP1,C,y\nP1,D,y\nP2,A,x\nP2,B,x\nP2,C,y\nP2,D,y\nP3,A,x\nP3,C,x\nP3,B,y\nP3,D,y\nP4,A,x\nP4,Z,x\n,C,y\n'
const parsed = parseSortCsv(csv, cards)
assert.equal(parsed.rows.length, 13) // 12 sorted cards plus P4 A
assert.equal(parsed.errors.length, 2) // unknown card Z, row without participant
assert.ok(parsed.errors.some((e) => e.includes('unknown card "Z"')))
assert.deepEqual(sessionRows('S1', { x: ['A', 'B'], y: ['C'] }).map((r) => r.card), ['A', 'B', 'C'])

const sim = similarity(cards, parsed.rows)
near(sim[0][0], 1)
near(sim[0][1], 2 / 3) // A,B together for P1 P2; P3 split; P4 has no B
near(sim[2][3], 2 / 3)
near(sim[0][2], 1 / 3) // A,C together only for P3 among those who sorted both
near(sim[1][3], 1 / 3)
near(sim[0][3], 0)
near(sim[1][2], 0)
near(sim[3][0], sim[0][3]) // symmetric

const merges = singleLinkage(sim)
assert.equal(merges.length, 3)
assert.deepEqual(merges[0].left, [0]); assert.deepEqual(merges[0].right, [1]); near(merges[0].similarity, 2 / 3)
assert.deepEqual(merges[1].left, [2]); assert.deepEqual(merges[1].right, [3]); near(merges[1].similarity, 2 / 3)
assert.deepEqual(merges[2].left, [0, 1]); assert.deepEqual(merges[2].right, [2, 3]); near(merges[2].similarity, 1 / 3)
assert.deepEqual(merges.map((m) => m.id), [4, 5, 6])
assert.ok(mergeOrderText(cards, merges).split('\n')[2].endsWith('at 0.33'))
const tree = dendrogramText(cards, merges).split('\n')
assert.equal(tree[0], '+ merge at 0.33')
assert.equal(tree.filter((l) => l.trim().startsWith('- ')).length, 4)
assert.ok(matrixCsv(cards, sim).startsWith('card,A,B,C,D'))
assert.deepEqual(singleLinkage([[1]]), [])
assert.equal(dendrogramText(['solo'], []), '- solo')

// ---- survey: coercion
const qSingle = SAMPLE_QUESTIONS[0]
const qMulti = SAMPLE_QUESTIONS[1]
const qLikert = SAMPLE_QUESTIONS[2]
const qRating = SAMPLE_QUESTIONS[3]
const qNps = SAMPLE_QUESTIONS[4]
assert.deepEqual(coerce(qSingle, ''), { ok: true, value: null })
assert.deepEqual(coerce(qSingle, ' designer '), { ok: true, value: 'Designer' })
assert.equal(coerce(qSingle, 'Pilot').ok, false)
assert.deepEqual(coerce(qMulti, 'Figma; Miro').value, ['Figma', 'Miro'])
assert.equal(coerce(qMulti, 'Figma; Pen').ok, false)
assert.equal(coerce(qLikert, '6').ok, false)
assert.equal(coerce(qRating, '4.0').ok, false)
assert.deepEqual(coerce(qNps, '10'), { ok: true, value: 10 })

// ---- survey: 5 responses through the CSV path
const header = 'Which role describes you?,Which tools do you use every week?,The layout of this page is easy to follow,How would you rate the speed?,How likely are you to recommend this product?,What would you change first?'
const body = [
  'Designer,Figma; Miro,5,5,10,Bigger fonts',
  'Developer,Notion,4,4,9,',
  'Designer,Figma,4,,9,Faster search',
  'Other,Sketch,2,6,8,Cleaner nav',
  'Pilot,Miro,3,3,3,',
].join('\n')
const grid = parseGrid(`${header}\n${body}\n`)
const headers = grid[0]
const mapping = autoMap(headers, SAMPLE_QUESTIONS)
assert.deepEqual(Object.values(mapping), [0, 1, 2, 3, 4, 5])
const responses = responsesFromGrid(grid.slice(1), mapping)
assert.equal(responses.length, 5)
const sum = summarize(SAMPLE_QUESTIONS, responses)
assert.deepEqual([sum[0].answered, sum[0].invalid, sum[0].skipped], [4, 1, 0])
assert.deepEqual(sum[0].counts.map((c) => c.count), [2, 1, 0, 1])
assert.deepEqual([sum[1].answered, sum[1].invalid], [5, 0])
assert.deepEqual(sum[1].counts.map((c) => c.count), [2, 1, 2, 1])
assert.deepEqual(sum[1].counts.map((c) => c.label), ['Figma', 'Sketch', 'Miro', 'Notion'])
assert.deepEqual([sum[2].answered, sum[2].mean], [5, 3.6])
assert.deepEqual([sum[3].answered, sum[3].skipped, sum[3].invalid], [3, 1, 1])
near(sum[3].mean, 4)
assert.deepEqual([sum[4].answered], [5])
const nps = npsBreakdown(npsValues(qNps, responses))
assert.deepEqual([nps.promoters, nps.passives, nps.detractors], [3, 1, 1])
near(nps.nps, 40)
assert.deepEqual([sum[5].answered, sum[5].skipped, sum[5].texts.length], [3, 2, 3])
assert.ok(summaryCsv(sum, susSummary(SAMPLE_QUESTIONS, responses), [{ title: qNps.title, b: nps }]).includes('NPS'))

// ---- SUS
assert.equal(susScore(new Array(10).fill(3)), 50)
assert.equal(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100)
assert.equal(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5]), 0)
assert.equal(susScore([4, 2, 4, 2, 4, 2, 4, 2, 4, 2]), 75)
assert.equal(susScore([1, 2, 3]), null)
const sq = susQuestions()
const full = Object.fromEntries(sq.map((q) => [q.id, '3']))
const partial = Object.fromEntries(sq.map((q, i) => [q.id, i === 4 ? '' : '3']))
const ss = susSummary(sq, [full, partial])
assert.deepEqual([ss.items, ss.n], [10, 1])
near(ss.mean, 50)
assert.equal(susSummary(SAMPLE_QUESTIONS, responses).mean, null)

// ---- NPS bands
assert.deepEqual(npsBreakdown([9, 10, 7, 6, 0]).nps, 0)
assert.equal(npsBreakdown([]).nps, null)

// ---- notes: timer and stamp
assert.equal(stamp(0), '00:00')
assert.equal(stamp(65000), '01:05')
assert.equal(stamp(59999), '00:59')
assert.equal(stamp(3723000), '1:02:03')
let t = startTimer(IDLE, 1000)
t = pauseTimer(t, 4000)
assert.equal(elapsed(t, 9000), 3000)
t = startTimer(t, 10000)
assert.equal(elapsed(t, 12000), 5000)
t = pauseTimer(t, 12000)
assert.equal(t.banked, 5000)
assert.equal(pauseTimer(IDLE, 5).startedAt, null)

// ---- notes: filter, code check, exports
const notes = [
  { id: '1', at: 9000, tag: 'quote', text: 'I expected a Save button here' },
  { id: '2', at: 3000, tag: 'struggle', text: 'Could not find the filter' },
  { id: '3', at: 65000, tag: 'quote', text: 'This is clear now' },
]
assert.deepEqual(filterNotes(notes).map((n) => n.id), ['2', '1', '3'])
assert.deepEqual(filterNotes(notes, 'quote').map((n) => n.id), ['1', '3'])
assert.deepEqual(filterNotes(notes, 'all', 'FILTER').map((n) => n.id), ['2'])
assert.deepEqual(quoteBank(notes).length, 2)
assert.equal(isParticipantCode('P01'), true)
assert.equal(isParticipantCode('Budi Santoso'), false)
assert.equal(isParticipantCode(''), false)
assert.ok(notesMarkdown('P01', notes).includes('- [00:09] **quote:** "I expected a Save button here"'))
assert.ok(notesCsv('P01', notes).startsWith('participant,time,tag,note'))

// ---- affinity
const wall = [
  { id: 'a', text: 'Slow checkout', x: 300, y: 100, tag: 'pain', groupId: 'g1' },
  { id: 'b', text: 'Guest mode', x: 100, y: 100, tag: 'idea', groupId: 'g1' },
  { id: 'c', text: 'Users love the map', x: 50, y: 400, tag: 'quote', groupId: null },
]
const groups = [{ id: 'g1', label: 'Checkout' }, { id: 'g2', label: 'Empty' }]
const gb = groupBounds(wall, groups)
assert.equal(gb.length, 1)
assert.deepEqual([gb[0].x, gb[0].y, gb[0].w, gb[0].h, gb[0].count], [88, 88, 384, 144, 2])
const o = outline(wall, groups)
assert.deepEqual(o.sections[0].notes.map((n) => n.id), ['b', 'a'])
assert.deepEqual(o.ungrouped.map((n) => n.id), ['c'])
const md = outlineMarkdown(o)
assert.ok(md.includes('## Checkout (2)') && md.includes('## Ungrouped') && md.includes('- Guest mode (idea)'))
assert.deepEqual(nudge(0, 0, 'ArrowLeft', false, 800, 600), { x: 0, y: 0 })
assert.deepEqual(nudge(100, 100, 'ArrowRight', true, 800, 600), { x: 140, y: 100 })
assert.deepEqual(nudge(600, 400, 'ArrowDown', false, 800, 600), { x: 600, y: 408 })
assert.deepEqual(nudge(630, 470, 'ArrowRight', true, 800, 600), { x: 640, y: 470 })
assert.deepEqual(nudge(600, 470, 'ArrowDown', true, 800, 600), { x: 600, y: 480 })
assert.equal(nudge(1, 1, 'a', false, 800, 600), null)
assert.deepEqual(wrapWith('the quick brown fox jumps', (s) => s.length <= 10), ['the quick', 'brown fox', 'jumps'])
assert.deepEqual(wrapWith('supercalifragilistic', (s) => s.length <= 10), ['supercalif', 'ragilistic'])
assert.equal(NOTE_W > 0 && NOTE_H > 0, true)

console.log('OK')
