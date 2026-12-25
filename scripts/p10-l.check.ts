/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import * as E from '../src/lib/time/eisenhower.ts'
import * as O from '../src/lib/time/okr.ts'
import * as T from '../src/lib/time/timeblock.ts'
import * as C from '../src/lib/time/countdown.ts'
import * as D from '../src/lib/time/decision.ts'
import * as S from '../src/lib/time/shifts.ts'
import * as P from '../src/lib/lifestyle/plate.ts'
import { icsLocal } from '../src/lib/time/ics.ts'

// eisenhower
assert.equal(E.daysUntil('2026-12-28', '2026-12-25'), 3)
assert.equal(E.isUrgentByDue('2026-12-28', '2026-12-25', 3), true)
assert.equal(E.isUrgentByDue('2026-12-29', '2026-12-25', 3), false)
assert.equal(E.isUrgentByDue('2026-12-20', '2026-12-25', 3), true)
assert.equal(E.isUrgentByDue('', '2026-12-25', 3), false)
const t = { id: 'a', title: 'x', due: '2026-12-26', q: 'schedule', done: false }
assert.equal(E.suggestQuadrant(t, '2026-12-25', 2), 'do')
assert.equal(E.suggestQuadrant({ ...t, q: 'eliminate' }, '2026-12-25', 2), 'delegate')
assert.equal(E.moveTask([t], 'a', 'delegate')[0].q, 'delegate')
assert.equal(E.counts([t, { ...t, id: 'b', done: true }]).schedule.done, 1)
assert.ok(E.toCsv([{ ...t, title: 'a,"b"' }]).includes('"a,""b"""'))
assert.equal(E.sanitizeTasks('nope').length, 0)

// okr
assert.equal(O.krProgress({ type: 'number', start: 0, target: 200, current: 50 }), 0.25)
assert.equal(O.krProgress({ type: 'number', start: 10, target: 4, current: 7 }), 0.5) // decreasing
assert.equal(O.krProgress({ type: 'number', start: 0, target: 10, current: 99 }), 1)
assert.equal(O.krProgress({ type: 'number', start: 5, target: 5, current: 5 }), 1)
assert.equal(O.krProgress({ type: 'yesno', start: 0, target: 1, current: 1 }), 1)
assert.equal(O.krProgress({ type: 'percent', start: 0, target: 100, current: 40 }), 0.4)
assert.equal(O.weightedMean([1, 0], [3, 1]), 0.75)
assert.equal(O.weightedMean([1, 0], [0, 0]), 0.5)
assert.equal(O.score(0.76), 0.8)
assert.equal(O.clampWeight(0), 0.1); assert.equal(O.clampWeight(99), 10); assert.equal(O.clampWeight(NaN), 1); assert.equal(O.clampWeight(2.34), 2.3)
{ const kr = (w, cur) => ({ id: 'k', title: 'k', type: 'number', start: 0, target: 10, current: cur, weight: w, confidence: 5, checkins: [] })
  assert.ok(Math.abs(O.objectiveProgress({ id: 'o', title: 'o', weight: 1, krs: [kr(3, 10), kr(1, 0)] }) - 0.75) < 1e-9)
  assert.ok(O.toMarkdown([{ id: 'o', title: 'o', weight: 1, krs: [kr(2.5, 5)] }], 'Q').includes('weight 2.5')) }
assert.equal(O.band(0.3), 'red'); assert.equal(O.band(0.5), 'yellow'); assert.equal(O.band(0.7), 'green')
assert.deepEqual(O.quarterRange(2026, 1), { start: '2026-01-01', end: '2026-03-31' })
assert.equal(O.quarterRange(2028, 1).end, '2028-03-31')
assert.equal(O.quarterRange(2026, 4).end, '2026-12-31')

// timeblock
const b = (id, s, e, category = 'x') => ({ id, title: id, start: s, end: e, color: '#000', category })
assert.deepEqual(T.findOverlaps([b('a', 540, 600), b('b', 570, 630), b('c', 600, 660)]), [['a', 'b'], ['b', 'c']])
assert.equal(T.snap(547, 15), 540); assert.equal(T.snap(548, 15), 555)
assert.deepEqual(T.moveBlock(b('a', 480, 540), -60, 480, 1080, 15), b('a', 480, 540))
assert.equal(T.resizeBlock(b('a', 480, 540), 30, 480, 1080, 15).end, 570)
assert.equal(T.resizeBlock(b('a', 480, 540), -600, 480, 1080, 15).end, 495)
assert.deepEqual(T.totalsByCategory([b('a', 480, 570, 'f'), b('b', 600, 660, 'f'), b('c', 660, 690, 'r')]), { f: 2.5, r: 0.5 })
assert.deepEqual(T.suggestBreaks([b('a', 480, 540), b('b', 540, 600), b('c', 600, 660), b('d', 720, 780)], 120), ['b'])
assert.deepEqual(T.suggestBreaks([b('a', 480, 700)], 120), ['a'])
assert.equal(T.fmtTime(545), '09:05'); assert.equal(T.parseTime('9:30'), 570); assert.equal(T.parseTime('25:00'), null)
assert.equal(icsLocal('2026-12-25', 570), '20261225T093000')
assert.equal(icsLocal('2026-12-31', 1500), '20270101T010000')
const ics = T.toIcs([b('a', 540, 600)], '2026-12-25', '20261225T000000Z')
assert.ok(ics.includes('DTSTART:20261225T090000') && ics.includes('DTEND:20261225T100000') && ics.endsWith('END:VCALENDAR\r\n'))
assert.ok(T.TEMPLATES.every((x) => x.blocks.every((k) => k.end > k.start)))

// countdown
assert.deepEqual(C.breakdown(90061000), { negative: false, days: 1, hours: 1, minutes: 1, seconds: 1 })
assert.equal(C.breakdown(-5000).negative, true); assert.equal(C.breakdown(-5000).seconds, 5)
const n = (y, m, d) => new Date(y, m - 1, d, 0, 0)
assert.equal(C.isoOf(C.nextOccurrence('2024-02-29T09:00', true, n(2025, 1, 1))), '2025-02-28')
assert.equal(C.isoOf(C.nextOccurrence('2024-02-29T09:00', true, n(2027, 3, 1))), '2028-02-29')
assert.equal(C.isoOf(C.nextOccurrence('2020-05-10T09:00', true, n(2026, 5, 10))), '2026-05-10') // same day, later time: still ahead
assert.equal(C.isoOf(C.nextOccurrence('2020-05-10T09:00', true, n(2026, 6, 1))), '2027-05-10')
assert.equal(C.isoOf(C.nextOccurrence('2030-01-01T09:00', false, n(2026, 6, 1))), '2030-01-01')
assert.equal(C.nextOccurrence('garbage', false, new Date()), null)
// Mon 2026-12-21 -> Fri 2026-12-25: Tue..Fri = 4 working days, minus 25 Dec holiday = 3
assert.equal(C.businessDaysUntil('2026-12-21', '2026-12-25', ['2026-12-25']), 3)
assert.equal(C.businessDaysUntil('2026-12-25', '2026-12-25', []), 0)

// decision
assert.deepEqual(D.normalise([1, 1, 2]), [0.25, 0.25, 0.5])
assert.deepEqual(D.normalise([0, 0]), [0.5, 0.5])
const crit = [{ id: 'p', name: 'Price', weight: 3 }, { id: 'q', name: 'Quality', weight: 1 }]
const opts = [{ id: 'x', name: 'X', scores: { p: 5, q: 1 }, notes: '' }, { id: 'y', name: 'Y', scores: { p: 3, q: 5 }, notes: '' }]
const tot = D.totals(opts, crit) // X: .75*5+.25*1=4, Y: .75*3+.25*5=3.5
assert.ok(Math.abs(tot[0] - 4) < 1e-9 && Math.abs(tot[1] - 3.5) < 1e-9)
assert.deepEqual(D.ranks([4, 4, 3, 5]), [2, 2, 4, 1])
assert.deepEqual(D.winners([4, 4, 3]), [0, 1])
const sens = D.sensitivity(opts, crit)
assert.equal(sens[0].stable, false) // price weight -50%: w=1.5,1 -> X 3.4, Y 3.8 -> Y wins
assert.deepEqual(sens[0].steps[0].winners, ['Y'])
assert.equal(sens[1].stable, false) // quality +50% (1.5): X 3.67 vs Y 3.67? -> tie
assert.ok(D.toCsv(opts, crit).startsWith('option,')); assert.ok(D.toMarkdown(opts, crit).includes('| X |'))

// shifts
const sh = S.DEFAULT_SHIFTS
assert.equal(S.shiftHours(sh[0]), 8); assert.equal(S.shiftHours(sh[2]), 8); assert.equal(S.shiftHours(sh[3]), 0)
// Night (23:00-07:00) then Morning next day (07:00): rest 0 h -> violation
const v = S.restViolations([['N', 'M']], sh, 11)
assert.deepEqual(v.map((x) => [x.day, x.detail]), [[1, 0]])
// Afternoon (ends 23:00) then Morning 07:00 = 8 h -> violation at 11, fine at 8
assert.equal(S.restViolations([['A', 'M']], sh, 11).length, 1)
assert.equal(S.restViolations([['A', 'M']], sh, 8).length, 0)
assert.equal(S.restViolations([['M', 'A', 'OFF', 'N']], sh, 11).length, 0) // M ends 15:00, A starts 15:00 next day = 24 h
assert.equal(S.consecutiveViolations([['M', 'M', 'M', 'M', 'OFF', 'M']], sh, 3).length, 1)
assert.deepEqual(S.coverageGaps([['M', 'OFF'], ['M', 'M']], { M: 2 }), [{ day: 1, code: 'M', have: 1, need: 2 }])
assert.deepEqual(S.weeklyHours(['M', 'M', 'M', 'M', 'M', 'OFF', 'OFF', 'N'], sh), [40, 8])
for (const [id, period, work] of [['4on2off', 6, 4], ['5-2', 7, 5], ['2-2-3', 14, 7]]) {
  assert.equal(S.PATTERNS[id].work.length, period)
  assert.equal(S.PATTERNS[id].work.filter(Boolean).length, work)
  const r = S.fillRow(id, period * 2, 0, 'M')
  assert.deepEqual(r.slice(0, period), r.slice(period))
}
assert.deepEqual(S.fillRow('4on2off', 7, 0, 'M'), ['M', 'M', 'M', 'M', 'OFF', 'OFF', 'M'])
assert.deepEqual(S.fillRow('4on2off', 3, 4, 'M'), ['OFF', 'OFF', 'M'])
const sics = S.toIcs('Ani', ['N', 'OFF'], sh, '2026-12-31', '20261225T000000Z')
assert.ok(sics.includes('DTSTART:20261231T230000') && sics.includes('DTEND:20270101T070000') && sics.split('BEGIN:VEVENT').length === 2)
assert.ok(S.toCsv(['Ani'], [['M', 'OFF']], '2026-12-31').includes('2027-01-01'))

// plate
assert.deepEqual(P.parsePlate('B 1234 XYZ'), { area: 'B', number: '1234', suffix: 'XYZ' })
assert.deepEqual(P.parsePlate('ab 12 c'), { area: 'AB', number: '12', suffix: 'C' })
assert.deepEqual(P.parsePlate('D1'), { area: 'D', number: '1', suffix: '' })
for (const bad of ['', '1234 B', 'ABC 123 D', 'B 12345 A', 'B 123 ABCD', 'B 0 A', 'B-12-3A!']) assert.equal(P.parsePlate(bad), null, bad)
assert.equal(P.plateError(''), null); assert.equal(P.plateError('B 1234 XYZ'), null)
assert.equal(P.plateError('B X'), 'no-digits'); assert.equal(P.plateError('B 0 X'), 'zero')
assert.equal(P.plateError('B 12345 A'), 'too-many-digits'); assert.equal(P.plateError('B 123 ABCD'), 'bad-suffix')
assert.equal(P.plateError('1234 B'), 'shape'); assert.equal(P.plateError('B-12-3A!'), 'shape')
const tbl = [{ code: 'B', region: 'DKI Jakarta' }, { code: 'AB', region: 'Daerah Istimewa Yogyakarta' }]
assert.equal(P.lookup('AB', tbl).region, 'Daerah Istimewa Yogyakarta'); assert.equal(P.lookup('ZZ', tbl), null)
assert.deepEqual(P.searchRegion('yogya', tbl).map((c) => c.code), ['AB'])
assert.deepEqual(P.searchRegion('b', tbl).map((c) => c.code), ['B'])
assert.equal(P.formatPlate({ area: 'B', number: '1', suffix: '' }), 'B 1')
import { plateCodes } from '../src/data/plate-codes.ts'
const codes = plateCodes.values.codes.map((c) => c.code)
assert.equal(new Set(codes).size, codes.length)

console.log('OK')
