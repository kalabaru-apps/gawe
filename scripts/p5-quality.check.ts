/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { WCAG_CRITERIA, cleanResults, summarize, auditRows } from '../src/lib/uiux/wcag.ts'
import { HEURISTICS, scoreHeuristics, sortBySeverity, findingsCsv } from '../src/lib/uiux/heuristics.ts'
import { dist, calibrate, toValue, annotationLabel, specRows, specMarkdown, format, headPolys, prims } from '../src/lib/uiux/measure.ts'

// WCAG 2.2: 31 level A and 24 level AA criteria, unique ids
assert.equal(WCAG_CRITERIA.length, 55)
assert.equal(WCAG_CRITERIA.filter((c) => c.level === 'A').length, 31)
assert.equal(WCAG_CRITERIA.filter((c) => c.level === 'AA').length, 24)
assert.equal(new Set(WCAG_CRITERIA.map((c) => c.id)).size, 55)
for (const c of WCAG_CRITERIA) {
  assert.match(c.id, /^[1-4]\.\d+\.\d+$/)
  assert.ok(c.title.length > 0)
}

// summary counting
const s = summarize({
  '1.1.1': { status: 'fail' },
  '1.4.3': { status: 'pass' },
  '2.1.1': { status: 'na' },
  '2.4.7': { status: 'pass' },
})
assert.deepEqual(
  { total: s.total, tested: s.tested, pass: s.pass, fail: s.fail, na: s.na, untested: s.untested, failA: s.failA, failAA: s.failAA, percent: s.percent, passRate: s.passRate },
  { total: 55, tested: 4, pass: 2, fail: 1, na: 1, untested: 51, failA: 1, failAA: 0, percent: 7, passRate: 67 },
)
assert.equal(summarize({}).passRate, null)
assert.equal(auditRows({ '1.1.1': { status: 'fail', severity: 'critical', note: 'no alt' } })[0].severity, 'critical')
assert.equal(auditRows({})[0].status, 'Not tested')

// saved state: bad statuses dropped, bad severity defaults
const clean = cleanResults({ '1.1.1': { status: 'fail', severity: 'nope' }, '1.4.3': { status: 'bogus' }, '9.9.9': { status: 'pass' } })
assert.deepEqual(Object.keys(clean), ['1.1.1'])
assert.equal(clean['1.1.1'].severity, 'serious')
assert.deepEqual(cleanResults(null), {})

// heuristics: 10 entries
assert.equal(HEURISTICS.length, 10)
// evaluator E1 logs H1 sev 3 and 4, H5 sev 2; E2 logs H1 sev 1; unnamed evaluator logs nothing
const f = [
  { evaluator: 'E1', heuristic: 'H1', severity: 3, description: 'a' },
  { evaluator: ' E1 ', heuristic: 'H1', severity: 4, description: 'b' },
  { evaluator: 'E1', heuristic: 'H5', severity: 2, description: 'c' },
  { evaluator: 'E2', heuristic: 'H1', severity: 1, description: 'd' },
]
const sc = scoreHeuristics(f)
assert.equal(sc[0].average, 2.5) // H1: (4 + 1) / 2 evaluators
assert.equal(sc[4].average, 1) // H5: (2 + 0) / 2
assert.equal(sc[1].average, 0)
assert.equal(sc[0].count, 3)
assert.deepEqual(sortBySeverity(f).map((x) => x.severity), [4, 3, 2, 1])
assert.match(findingsCsv([{ evaluator: 'E1', heuristic: 'H1', severity: 2, description: 'Say "hi", twice' }]), /"Say ""hi"", twice"/)

// measure: distances and calibration
assert.equal(dist({ x: 0, y: 0 }, { x: 3, y: 4 }), 5)
const cal = calibrate({ x: 0, y: 0 }, { x: 100, y: 0 }, 16, 'mm')
assert.equal(cal.mmPerPx, 0.16)
assert.equal(toValue(200, cal, 'mm').value, 32) // 100 px = 16 mm, so 200 px = 32 mm
assert.equal(toValue(200, cal, 'cm').value, 3.2)
assert.equal(toValue(200, null, 'mm').unit, 'px')
const inch = calibrate({ x: 0, y: 0 }, { x: 100, y: 0 }, 1, 'in')
assert.equal(toValue(100, inch, 'cm').value, 2.54)
assert.ok('error' in calibrate({ x: 5, y: 5 }, { x: 5, y: 5 }, 10, 'mm'))
assert.ok('error' in calibrate({ x: 0, y: 0 }, { x: 10, y: 0 }, 0, 'mm'))
assert.ok('error' in calibrate({ x: 0, y: 0 }, { x: 10, y: 0 }, NaN, 'mm'))
assert.equal(format(31.999999), '32')
assert.equal(annotationLabel({ kind: 'box', a: { x: 0, y: 0 }, b: { x: 200, y: 50 }, colour: '#f00' }, cal, 'mm'), '32 x 8 mm')
assert.equal(annotationLabel({ kind: 'text', a: { x: 0, y: 0 }, text: 'padding 16', colour: '#f00' }, cal, 'mm'), 'padding 16')

// spec table escapes pipes in markdown
const rows = specRows([{ kind: 'arrow', a: { x: 0, y: 0 }, b: { x: 200, y: 0 }, text: 'x|y', colour: '#e11d48' }], cal, 'mm')
assert.equal(rows[1][2], '32 mm')
const md = specMarkdown([['A', 'B'], ['x|y', '1']])
assert.equal(md, '| A | B |\n| --- | --- |\n| x\\|y | 1 |\n')

// arrowheads: tip on the target point, base 0.9 * size behind it
const head = headPolys({ x: 10, y: 0 }, { x: 0, y: 0 }, 10)
assert.deepEqual(head[0], { x: 10, y: 0 })
assert.ok(Math.abs(head[1].x - 1) < 1e-9 && Math.abs(head[2].x - 1) < 1e-9)
assert.deepEqual(headPolys({ x: 5, y: 5 }, { x: 5, y: 5 }, 10), [])
// drawing primitives: arrow = line + 2 heads + label; box = rect + label
const p = prims([{ kind: 'arrow', a: { x: 0, y: 0 }, b: { x: 200, y: 0 }, colour: '#f00' }, { kind: 'box', a: { x: 0, y: 0 }, b: { x: 200, y: 50 }, colour: '#f00' }], cal, 'mm', 10)
assert.deepEqual(p.map((x) => x.t), ['line', 'poly', 'poly', 'text', 'rect', 'text'])
assert.equal(p[3].s, '32 mm')
assert.equal(p[5].s, '32 x 8 mm')

console.log('OK')
