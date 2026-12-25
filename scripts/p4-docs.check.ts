/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { parseCsv, csvCell, toCsv } from '../src/lib/documents/csv.ts'
import { markdownToHtml, stripActive, safeHtml, printDocument } from '../src/lib/documents/markup.ts'
import { layoutOrg, orgSvg, hierarchyCsv } from '../src/lib/documents/orgchart.ts'
import { workMinutes, overtimeMinutes, summarize, parseRupiah, formatRupiah, expenseTotals, toMinutes, fmtHM } from '../src/lib/documents/timesheet.ts'
import { PRESETS, presetById, gridCells, parseAddresses, placement, sheetCount } from '../src/lib/documents/labels.ts'
import { makeBlock, addBlock, moveBlock, layoutForm, blockHeight, SAMPLE_FORMS } from '../src/lib/documents/formdesign.ts'

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `expected ${b}, got ${a}`)

// CSV
assert.deepEqual(parseCsv('nama;alamat\n"Budi; S";"Jl. A ""B"""'), [['nama', 'alamat'], ['Budi; S', 'Jl. A "B"']])
assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)")
assert.equal(csvCell('-5'), '-5')
assert.equal(toCsv([['a', 'b,c']]), 'a,"b,c"\r\n')

// Markdown: table renders, active content removed
const md = markdownToHtml('| Item | Qty |\n|---|---|\n| Kertas | 3 |\n')
assert.ok(md.includes('<table>') && md.includes('<th>Item</th>') && md.includes('<td>Kertas</td>'), md)
assert.ok(!stripActive('<p>hi</p><script>alert(1)</script>').includes('script'))
assert.ok(!stripActive('<img src=x onerror="alert(1)">').includes('onerror'))
assert.equal(stripActive('<a href="javascript:alert(1)">x</a>'), '<a href="#">x</a>')
assert.ok(!stripActive('<iframe src="https://e.x"></iframe>').includes('iframe'))
assert.equal(safeHtml('<b>ok</b><script>x</script>', (s) => s), '<b>ok</b>')
assert.ok(printDocument('<p>x</p>', { pageSize: 'A4', orientation: 'portrait', marginMm: 12, title: 'T<' }).includes('size:A4 portrait'))

// Labels: Avery L7160 = 3 x 7, 63.5 mm wide
const av = presetById('avery-l7160')
const cells = gridCells(av)
assert.equal(cells.length, 21)
assert.ok(cells.every((c) => c.w === 63.5))
near(cells[0].x, 7.75); near(cells[1].x, 7.75 + 63.5 + 2.5); near(cells[2].x, 7.75 + 2 * 66)
near(cells[3].x, 7.75); near(cells[3].y, 15.15 + 38.1)
assert.deepEqual(placement(0, 2, 21), { page: 0, cell: 2 })
assert.deepEqual(placement(21, 0, 21), { page: 1, cell: 0 })
assert.equal(sheetCount(22, 0, 21), 2)
assert.equal(sheetCount(1, 20, 21), 1)
assert.equal(sheetCount(0, 0, 21), 0)
assert.equal(gridCells(presetById('dl-envelope')).length, 1)
assert.equal(PRESETS.length, 3)
const parsed = parseAddresses('nama,alamat,kota\nBudi,Jl. Melati 1,Bandung\n')
assert.deepEqual(parsed.records, [{ name: 'Budi', address: 'Jl. Melati 1', city: 'Bandung' }])
assert.deepEqual(parseAddresses('Sari;Jl. Mawar 2;Medan').records[0], { name: 'Sari', address: 'Jl. Mawar 2', city: 'Medan' })

// Timesheet
assert.equal(toMinutes('08:30'), 510)
assert.equal(toMinutes('24:00'), null)
assert.equal(workMinutes('08:00', '17:30', 60), 510)
assert.equal(overtimeMinutes(510, 480), 30)
assert.equal(overtimeMinutes(420, 480), 0)
assert.equal(workMinutes('22:00', '06:00', 30), 450)
assert.equal(workMinutes('09:00', '09:30', 60), null)
assert.equal(fmtHM(510), '8:30')
const s = summarize([
  { id: '1', date: '2026-12-21', project: 'A', start: '08:00', end: '17:30', breakMin: 60 },
  { id: '2', date: '2026-12-22', project: 'B', start: '09:00', end: '13:00', breakMin: 0 },
  { id: '3', date: '2026-12-23', project: 'C', start: 'x', end: '13:00', breakMin: 0 },
], 8)
assert.equal(s.totalWorked, 510 + 240)
assert.equal(s.totalOvertime, 30)
assert.equal(s.invalid, 1)
assert.equal(parseRupiah('1.250.000'), 1250000)
assert.equal(parseRupiah('Rp 1.250.000,00'), 1250000)
assert.equal(parseRupiah('abc'), null)
assert.equal(formatRupiah(1250000), 'Rp 1.250.000')
assert.equal(expenseTotals([{ id: 'a', date: '', description: '', amount: 50000, category: 'meals' }, { id: 'b', date: '', description: '', amount: null, category: 'other' }]).total, 50000)

// Org chart: 3 levels, distinct x per leaf, parent centred over children
const people = [
  { id: 'r', name: 'Ketua', role: 'CEO', parentId: null },
  { id: 'a', name: 'Dina', role: 'Head Legal', parentId: 'r' },
  { id: 'b', name: 'Rudi', role: 'Head Marketing', parentId: 'r' },
  { id: 'a1', name: 'Ani', role: 'Lawyer', parentId: 'a' },
  { id: 'a2', name: 'Bayu', role: 'Paralegal', parentId: 'a' },
  { id: 'b1', name: 'Citra', role: 'Designer', parentId: 'b' },
]
const L = layoutOrg(people)
const at = (id) => L.nodes.find((n) => n.id === id)
const leafX = ['a1', 'a2', 'b1'].map((id) => at(id).x)
assert.equal(new Set(leafX).size, 3)
assert.ok(leafX[0] < leafX[1] && leafX[1] < leafX[2])
near(at('a').x, (at('a1').x + at('a2').x) / 2)
near(at('r').x, (at('a').x + at('b').x) / 2)
assert.equal(at('a1').depth, 2)
assert.equal(L.links.length, 5)
assert.deepEqual(L.warnings, [])
// cycle and missing parent become top level with warnings
const bad = layoutOrg([{ id: 'x', name: 'X', role: '', parentId: 'y' }, { id: 'y', name: 'Y', role: '', parentId: 'x' }, { id: 'z', name: 'Z', role: '', parentId: 'nope' }])
assert.equal(bad.nodes.filter((n) => n.depth === 0).length, 2)
assert.equal(bad.warnings.length, 2)
assert.ok(orgSvg(layoutOrg([{ id: 'q', name: '<img onerror=1>', role: '', parentId: null }])).includes('&lt;img onerror=1&gt;'))
assert.ok(hierarchyCsv(people).startsWith('name,role,reports_to\r\nKetua,CEO,\r\n'))

// Form layout
const blocks = [makeBlock('heading'), ...Array.from({ length: 12 }, () => makeBlock('box'))]
assert.ok(layoutForm(blocks).length >= 2)
assert.equal(blockHeight({ kind: 'box', lines: 4 }), 40)
assert.equal(blockHeight({ kind: 'checkbox', options: [1, 2, 3, 4] }), 22)
const first = addBlock([], 'text')
assert.equal(moveBlock([first[0], makeBlock('date')], first[0].id, 1)[1].id, first[0].id)
assert.ok(layoutForm(SAMPLE_FORMS.leave)[0].some((o) => o.t === 'text' && o.text === 'Leave request form'))

console.log('OK')
