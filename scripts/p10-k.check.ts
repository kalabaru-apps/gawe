/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import * as A from '../src/lib/education/algo.ts'
import * as P from '../src/lib/education/study-plan.ts'
import * as D from '../src/lib/finance/depreciation.ts'
import * as I from '../src/lib/marketing/influencer.ts'
import * as B from '../src/lib/marketing/brief.ts'
import * as H from '../src/lib/marketing/hashtags.ts'
import * as C from '../src/lib/marketing/cluster.ts'

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`)

// algo
for (const al of ['bubble', 'insertion', 'selection', 'merge', 'quick', 'heap']) {
  const s = A.sortSteps(al, [5, 2, 9, 1, 5, 6, 3])
  assert.deepEqual(s.at(-1).arr, [1, 2, 3, 5, 5, 6, 9], al)
  assert.ok(s.at(-1).cmp > 0, al)
  const big = A.makeArray('random', 40, 7)
  assert.deepEqual(A.sortSteps(al, big).at(-1).arr, [...big].sort((x, y) => x - y), al + ' big')
}
let t = A.sortSteps('bubble', [3, 2, 1]).at(-1)
assert.equal(t.cmp, 3); assert.equal(t.swp, 3)
assert.equal(A.sortSteps('insertion', [1, 2, 3, 4, 5]).at(-1).cmp, 4)
t = A.sortSteps('selection', [5, 4, 3, 2, 1]).at(-1)
assert.equal(t.cmp, 10); assert.equal(t.swp, 2)
t = A.searchSteps('binary', [1, 3, 5, 7, 9, 11], 7).at(-1)
assert.equal(t.cmp, 3); assert.equal(t.note, 'found@3')
t = A.searchSteps('linear', [4, 8, 15], 15).at(-1)
assert.equal(t.cmp, 3); assert.equal(t.note, 'found@2')
assert.equal(A.searchSteps('binary', [1, 2], 5).at(-1).note, 'not-found')
const E = A.parseEdges('A-B:4, A-C:1\nC-B:2; B-D:1\nC-D:5')
assert.equal(E.length, 5)
assert.deepEqual(A.graphSteps('dijkstra', E, 'A').at(-1).dist, { A: 0, B: 3, C: 1, D: 4 })
const E2 = A.parseEdges('A-B, A-C, B-D')
assert.deepEqual(A.graphSteps('bfs', E2, 'A').at(-1).visited, ['A', 'B', 'C', 'D'])
assert.deepEqual(A.graphSteps('dfs', E2, 'A').at(-1).visited, ['A', 'B', 'D', 'C'])
assert.deepEqual(A.makeArray('sorted', 5), [1, 2, 3, 4, 5])

// study plan (2026-01-01 is a Thursday, 2026-01-04 a Sunday)
const subj = [{ id: 'm', name: 'Math', exam: '2026-01-10', difficulty: 3, confidence: 3, topics: 4 }]
assert.equal(P.weekdayOf('2026-01-01'), 4)
let plan = P.buildPlan(subj, { today: '2026-01-01', hours: [2, 2, 2, 2, 2, 2, 2], restWeekday: 0 })
assert.equal(plan.days.length, 9)
assert.equal(plan.days[3].capacity, 0)
let learn = 0
for (const d of plan.days) {
  assert.ok(d.used <= d.capacity + 1e-9)
  for (const it of d.items) { assert.ok(d.date < '2026-01-10'); if (it.kind === 'learn') learn += it.hours }
}
near(learn, 6)
assert.deepEqual(plan.unplacedLearnHours, {})
plan = P.buildPlan([{ ...subj[0], topics: 10 }], { today: '2026-01-01', hours: [1, 1, 1, 1, 1, 1, 1], restWeekday: null })
assert.ok(plan.unplacedLearnHours.m > 0)
assert.ok(P.toIcs(plan, { m: 'Math' }).includes('BEGIN:VEVENT'))
assert.ok(P.toCsv(plan, { m: 'Math' }).startsWith('date,subject,item,hours'))

// depreciation
const base = { cost: 10000, salvage: 1000, life: 5 }
let r = D.schedule({ ...base, method: 'sl' }).rows
assert.equal(r.length, 5); near(r[0].expense, 1800); near(r[4].close, 1000)
r = D.schedule({ ...base, method: 'ddb' }).rows
near(r[0].expense, 4000); near(r[1].expense, 2400); near(r[4].expense, 296); near(r[4].close, 1000)
r = D.schedule({ ...base, method: 'syd' }).rows
assert.deepEqual(r.map((x) => Math.round(x.expense)), [3000, 2400, 1800, 1200, 600])
r = D.schedule({ ...base, method: 'sl', convention: 'half' }).rows
assert.equal(r.length, 6); near(r[0].expense, 900); near(r[5].expense, 900); near(r[5].close, 1000)
r = D.schedule({ ...base, method: 'sl', convention: 'month', startMonth: 10 }).rows
near(r[0].expense, 450); near(r[5].expense, 1350)
r = D.schedule({ ...base, method: 'db', rate: 0.25 }).rows
near(r[0].expense, 2500); near(r[1].expense, 1875)
r = D.schedule({ ...base, method: 'uop', totalUnits: 90000, units: [20000, 30000] }).rows
near(r[0].expense, 2000); near(r[1].expense, 3000); near(r[1].close, 5000)
assert.equal(D.schedule({ ...base, salvage: 10000, method: 'sl' }).error, 'salvage')
assert.equal(D.schedule({ ...base, life: 0, method: 'sl' }).error, 'life')
assert.ok(D.toCsv(D.schedule({ ...base, method: 'sl' }).rows, 2026).includes('2026,10000,1800,1800,8200'))

// influencer
const posts = I.parsePosts('80,10,5,5,1000,500\nbad line\n20,0,0,0,300')
assert.equal(posts.length, 2)
near(I.erByFollowers(posts, 1000), 6)
near(I.erByReach(posts), 20)
assert.equal(I.erByFollowers(posts, 0), 0)
assert.deepEqual([0.5, 2, 4, 6].map((x) => I.band(x)), ['low', 'average', 'good', 'excellent'])
const rc = I.rateCard(10000, 100, { cpm: 20, cpe: 500, flat: 1e6 })
near(rc.byCpm, 200); near(rc.byCpe, 50000)
const ro = I.roi({ reach: 10000, ctrPct: 2, convPct: 5, orderValue: 100000, fee: 500000 })
near(ro.clicks, 200); near(ro.orders, 10); near(ro.revenue, 1e6); near(ro.roiPct, 100)
{ const noReach = I.toCsv(I.compare([{ name: 'N', followers: 1000, fee: 0, posts: I.parsePosts('10,0,0,0,100') }])).split('\r\n')[1]
  assert.equal(noReach, '1,N,1,,10,') }
const cmpRows = I.compare([{ name: 'A', followers: 1000, fee: 100, posts }, { name: 'B', followers: 10000, fee: 100, posts }])
assert.equal(cmpRows[0].name, 'A'); assert.equal(cmpRows[0].rank, 1)
near(cmpRows[0].cpe, 100 / 120)

// brief
assert.equal(B.formatMoney(1250000, 'id'), 'Rp 1.250.000')
assert.equal(B.formatMoney(1250000, 'en'), '1,250,000')
const br = { ...B.preset('launch', 'id'), budget: 10000000 }
assert.equal(B.channelTotal(br), 100)
assert.deepEqual(B.validate(br), [])
assert.ok(B.toMarkdown(br, 'id').includes('| Instagram | 40% | Rp 4.000.000 |'))
assert.ok(B.toMarkdown(br, 'en').includes('## Target audience'))
assert.ok(B.toText(br, 'en').includes('Background\n----------'))
assert.deepEqual(B.validate({ ...br, channels: [{ channel: 'x', percent: 90 }], title: '' }).map((i) => i.code), ['title', 'percent'])
for (const id of B.PRESET_IDS) for (const l of ['en', 'id']) assert.equal(B.channelTotal(B.preset(id, l)), 100)

// hashtags
assert.equal(H.normalizeTag('#My new-tag', 'camel'), 'MyNewTag')
assert.equal(H.normalizeTag('#My New', 'lower'), 'mynew')
assert.deepEqual(H.dedupe(H.parseTags('#a #b, #A c#d')), ['a', 'b', 'c', 'd'])
assert.deepEqual(H.checkTag('hello world'), ['space'])
assert.deepEqual(H.checkTag('a!'), ['punct'])
assert.deepEqual(H.checkTag('2024'), ['digits'])
assert.deepEqual(H.checkTag('Foo', ['foo']), ['dup'])
assert.deepEqual(H.checkTag(''), ['empty'])
assert.deepEqual(H.union(['a', 'b'], ['B', 'c']), ['a', 'b', 'c'])
assert.deepEqual(H.subtract(['a', 'b', 'c'], ['B']), ['a', 'c'])
assert.deepEqual(H.intersect(['a', 'b'], ['B', 'c']), ['b'])
assert.equal(H.format(['ab', 'cd']), '#ab #cd')
assert.equal(H.format(['ab', 'cd'], 'newline'), '#ab\n#cd')
assert.equal(H.charCount(['ab', 'cd']), 7)
assert.deepEqual(H.move([1, 2, 3], 0, 1), [2, 1, 3])
assert.equal(H.sample(['a', 'b', 'c', 'd'], 2, A.makeRng(3)).length, 2)
assert.equal(H.parseSets('[{"name":"x","tags":["#a","a","b c"]}]')[0].tags.join(), 'a,bc')
assert.equal(H.parseSets('nope'), null)

// clusters
assert.equal(C.stemEn('running'), 'run'); assert.equal(C.stemEn('shoes'), 'shoe'); assert.equal(C.stemEn('business'), 'business')
assert.equal(C.stemId('makanan'), 'makan'); assert.equal(C.stemId('pembelian'), 'beli'); assert.equal(C.stemId('beli'), 'beli')
const kw = ['running shoes', 'best running shoes', 'running shoes men', 'buy running shoes', 'coffee machine', 'best coffee machine', 'coffee machine price', 'how to clean coffee machine', 'python tutorial', 'python tutorials', 'python tutorial for beginners', 'gym login']
const res = C.clusterKeywords(kw)
assert.equal(res.lang, 'en')
assert.deepEqual(res.clusters.map((c) => c.keywords.length), [4, 4, 3, 1])
assert.ok(res.clusters.some((c) => c.label === 'running shoes' && c.keywords.length === 4))
assert.equal(res.clusters.find((c) => c.label.startsWith('python')).keywords.length, 3)
assert.equal(C.intentOf('buy running shoes'), 'transactional')
assert.equal(C.intentOf('best coffee machine'), 'commercial')
assert.equal(C.intentOf('how to clean coffee machine'), 'informational')
assert.equal(C.intentOf('gym login'), 'navigational')
assert.equal(C.intentOf('harga laptop'), 'transactional')
assert.equal(C.intentOf('coffee machine'), 'unknown')
assert.equal(C.detectLang(['cara membuat kue', 'apa itu seo']), 'id')
assert.ok(C.toCsv(res.clusters).includes('gym login,gym login,navigational'))

console.log('OK')
