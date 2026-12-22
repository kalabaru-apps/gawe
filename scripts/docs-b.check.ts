/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping)
// Run: node scripts/docs-b.check.ts
import assert from 'node:assert/strict'
import { computeTotals, toMinor, allocate, formatMoney, suggestNumber, addDays, linesToCsv, lineAmount } from '../src/lib/docs/invoice.ts'
import { detectDelimiter, parseTable, extractPlaceholders, unknownPlaceholders, mergeRow, missingReport, addressBlock } from '../src/lib/docs/mailmerge.ts'
import { parseRoster, resolveCert, MAX_ROWS } from '../src/lib/docs/certificate.ts'

const L = (desc, qty, price, tax = '') => ({ desc, qty, price, tax })
const base = { currency: 'USD', discount: { type: 'percent', value: '' }, taxRate: '', shipping: '', paid: '' }

// invoice: minor units and rounding
assert.equal(toMinor('0.10', 'USD'), 10)
assert.equal(toMinor('1,250.505', 'USD'), 125051)
assert.equal(toMinor('1000.5', 'JPY'), 1001)
assert.equal(toMinor('abc', 'USD'), null)
assert.equal(lineAmount(L('x', '3', '0.10'), 'USD'), 30)
assert.equal(computeTotals({ ...base, lines: [L('x', '3', '0.10')] }).total, 30)
assert.deepEqual(allocate(100, [1, 1, 1]), [34, 33, 33])
assert.equal(allocate(7, [3, 3, 1]).reduce((a, b) => a + b, 0), 7)

const two = [L('a', '1', '100'), L('b', '1', '50')]
let t = computeTotals({ ...base, lines: two, discount: { type: 'percent', value: '10' }, taxRate: '10' })
assert.deepEqual([t.subtotal, t.discount, t.tax, t.total], [15000, 1500, 1350, 14850])
t = computeTotals({ ...base, lines: two, discount: { type: 'fixed', value: '30' }, taxRate: '10' })
assert.deepEqual([t.discount, t.tax, t.total], [3000, 1200, 13200])
t = computeTotals({ ...base, lines: [L('a', '1', '100', '10'), L('b', '1', '50', '0')], taxRate: '20' })
assert.equal(t.tax, 1000)
t = computeTotals({ ...base, lines: [L('a', '1', '100'), L('b', '1', '50', '5')], taxRate: '20' })
assert.equal(t.tax, 2000 + 250)
t = computeTotals({ ...base, lines: two, discount: { type: 'fixed', value: '999' } })
assert.equal(t.discount, 15000, 'discount capped at subtotal')
t = computeTotals({ ...base, lines: two, discount: { type: 'percent', value: '10' }, taxRate: '10', shipping: '5', paid: '50' })
assert.deepEqual([t.total, t.balance], [15350, 10350])
t = computeTotals({ ...base, currency: 'JPY', lines: [L('a', '3', '1000')], taxRate: '10' })
assert.deepEqual([t.subtotal, t.tax, t.total], [3000, 300, 3300])
assert.equal(formatMoney(3300, 'JPY'), '¥3,300')
assert.equal(formatMoney(14850, 'USD'), '$148.50')
assert.equal(suggestNumber('2026-05-04', 1), 'INV-2026-001')
assert.equal(suggestNumber('2026-05-04', 12, true), 'REC-2026-012')
assert.equal(addDays('2026-01-30', 14), '2026-02-13')
assert.equal(addDays('bad', 1), '')
const csv = linesToCsv([L('=cmd, "x"', '2', '1.50')], 'USD')
assert.equal(csv.split('\r\n')[1], '"\'=cmd, ""x""",2,1.50,,3.00')

// mail merge
assert.equal(detectDelimiter('a;b;c\n1;2;3'), ';')
assert.equal(detectDelimiter('a\tb\n1\t2'), '\t')
assert.equal(detectDelimiter('"a,b",c\n1,2'), ',')
const tb = parseTable('Name,City\n"Lee, Ann",Oslo\n\nBo,\n')
assert.deepEqual(tb.fields, ['Name', 'City'])
assert.equal(tb.rows.length, 2)
assert.equal(tb.rows[0].Name, 'Lee, Ann')
assert.ok(parseTable('').rows.length === 0)
assert.deepEqual(extractPlaceholders('Hi {{ Name }} {{City|there}} {{Name}}'), [{ name: 'Name', fallback: null }, { name: 'City', fallback: 'there' }])
assert.deepEqual(unknownPlaceholders('{{Name}} {{Zip}}', ['Name']), ['Zip'])
assert.deepEqual(mergeRow('Hi {{Name}} from {{City|nowhere}}', { Name: 'Bo', City: '' }), { text: 'Hi Bo from nowhere', missing: [] })
assert.deepEqual(mergeRow('Hi {{Name}} {{City}}', { Name: 'Bo', City: '' }), { text: 'Hi Bo ', missing: ['City'] })
assert.equal(mergeRow('<b>{{Name}}</b>', { Name: '<i>&' }, true).text, '&lt;b&gt;&lt;i&gt;&amp;&lt;/b&gt;')
assert.equal(mergeRow('{{Zip}}', {}).text, '{{Zip}}')
assert.deepEqual(missingReport('{{Name}} {{City}}', tb.rows), [{ row: 2, fields: ['City'] }])
assert.deepEqual(addressBlock({ A: 'x', B: ' ', C: 'z' }, ['A', 'B', 'C']), ['x', 'z'])

// certificate roster
let r = parseRoster('Name , Reason,DATE\n Ann ,Top,2026-01-01\n\n,x,\nBo,,\n')
assert.deepEqual(r.rows, [{ name: 'Ann', reason: 'Top', date: '2026-01-01' }, { name: 'Bo' }])
assert.equal(r.total, 2)
assert.ok(parseRoster('foo\nbar').error)
r = parseRoster('name\n' + Array.from({ length: MAX_ROWS + 1 }, (_, i) => 'n' + i).join('\n'))
assert.ok(r.tooMany && r.rows.length === 0 && r.error)
r = parseRoster('name\n' + Array.from({ length: MAX_ROWS }, (_, i) => 'n' + i).join('\n'))
assert.ok(!r.tooMany && r.rows.length === MAX_ROWS)
assert.deepEqual(resolveCert({ reason: 'G', date: 'D' }, { name: 'A', reason: 'R' }), { recipient: 'A', reason: 'R', date: 'D' })
assert.deepEqual(resolveCert({ reason: 'G', date: 'D' }, undefined, 'Solo'), { recipient: 'Solo', reason: 'G', date: 'D' })

console.log('OK')
