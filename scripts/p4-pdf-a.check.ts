/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/p4-pdf-a.check.ts
// pdf-lib is imported dynamically (not at top level) so the pure checks stay light.
import assert from 'node:assert/strict'
import { runsFromItems, clusterRows, columnBands, buildGrid, csvCell, toCsv } from '../src/lib/pdf/tables.ts'
import { parseDate, parseAmount, formatId, parseStatement, toBankCsv } from '../src/lib/pdf/bank.ts'
import { viewToUser, normRect, mapRect, inkWidth, hexToRgb, applyAnnotations } from '../src/lib/pdf/annotate.ts'
import { makeNode, addChild, updateNode, removeNode, moveNode, canMove, flatten, countNodes, pageError, fromRaw, writeOutline } from '../src/lib/pdf/outline.ts'

// ---- tables: a 2 x 3 grid of runs (y up, so row 1 has the larger y)
const run = (str, x, y, width = str.length * 5) => ({ str, x, y, width, height: 10 })
const grid = [
  run('Name', 50, 700), run('Qty', 200, 700), run('Price', 320, 700),
  run('Apel', 50, 680), run('3', 205, 680), run('12.000', 320, 680),
  run('Jeruk', 50, 660), run('10', 205, 660), run('8.500', 320, 660),
]
const items = grid.map((r) => ({ str: r.str, transform: [1, 0, 0, 1, r.x, r.y], width: r.width, height: 10 }))
assert.equal(runsFromItems([...items, { type: 'beginMarkedContent' }]).length, 9)
const rows = clusterRows(runsFromItems(items), 3)
assert.equal(rows.length, 3)
assert.deepEqual(rows[0].map((r) => r.str), ['Name', 'Qty', 'Price'])
assert.equal(columnBands(rows, 8).length, 3)
const built = buildGrid(runsFromItems(items), { rowTol: 3, colGap: 8 })
assert.equal(built.columns, 3)
assert.deepEqual(built.grid[2], ['Jeruk', '10', '8.500'])
// a two-word cell keeps its words joined by one space
const wordy = buildGrid([run('Tagihan', 50, 500), run('bulan', 88, 500, 25), run('Mei', 50, 480)], { rowTol: 3, colGap: 8 })
assert.deepEqual(wordy.grid[0], ['Tagihan bulan'])
// tolerance: a 6 pt baseline drift splits rows with a tight tolerance and joins them with a loose one
const drift = [run('A', 50, 700), run('B', 200, 694)]
assert.equal(clusterRows(drift, 3).length, 2)
assert.equal(clusterRows(drift, 8).length, 1)
assert.equal(csvCell('a,b'), '"a,b"')
assert.equal(csvCell('say "hi"'), '"say ""hi"""')
assert.equal(toCsv([['x', 'y,z'], ['1', '']]), 'x,"y,z"\r\n1,\r\n')

// ---- bank: dates
assert.equal(parseDate('05/03/2026'), '2026-03-05')
assert.equal(parseDate('5-3-2026'), '2026-03-05')
assert.equal(parseDate('05 Mar 2026'), '2026-03-05')
assert.equal(parseDate('5 Maret 2026'), '2026-03-05')
assert.equal(parseDate('17 Agustus 2026'), '2026-08-17')
assert.equal(parseDate('31/02/2026'), null)
assert.equal(parseDate('13/13/2026'), null)

// ---- bank: amounts, Indonesian format
assert.equal(parseAmount('1.250.000,00').cents, 125000000)
assert.equal(parseAmount('1.250.000').cents, 125000000)
assert.equal(parseAmount('500,5').cents, 50050)
assert.equal(parseAmount('-500,50').neg, true)
assert.equal(parseAmount('(2.000)').neg, true)
assert.equal(parseAmount('1,250,000.00'), null)
assert.equal(parseAmount('1.25'), null)
assert.equal(parseAmount('abc'), null)
assert.equal(formatId(125000000), '1.250.000,00')
assert.equal(formatId(-50050), '-500,50')

// ---- bank: statement with DB/CR markers and balance chain
const sample = [
  'PT CONTOH BANK STATEMENT', // header, skipped
  '01/03/2026 SETORAN TUNAI 500.000,00 CR 1.500.000,00',
  '02/03/2026 PEMBAYARAN LISTRIK 125.000,00 DB 1.375.000,00',
  '03/03/2026 BIAYA ADMIN', // date with no amount
  '   KETERANGAN LANJUTAN', // continuation of the admin row
  '04/03/2026 TRANSFER MASUK 200.000,00 1.575.000,00',
  '05/03/2026 BIAYA 10.000,00 DB 1.300.000,00', // balance does not follow: flagged
].join('\n')
const st = parseStatement(sample, 100000000)
assert.equal(st.skipped, 1)
assert.equal(st.rows.length, 5)
assert.equal(st.rows[0].credit, 50000000)
assert.equal(st.rows[0].balance, 150000000)
assert.equal(st.rows[1].debit, 12500000)
assert.equal(st.rows[2].flags.includes('no amount'), true)
assert.equal(st.rows[2].description, 'BIAYA ADMIN KETERANGAN LANJUTAN')
// 04/03: no marker and the chain was broken by the balance-less admin row, so direction is unknown
assert.equal(st.rows[3].flags.includes('direction'), true)
assert.equal(st.rows[4].flags.includes('balance mismatch'), true)
assert.equal(st.mismatches, 1)
assert.equal(st.rows[4].debit, 1000000)

// direction from balance chain, no markers
const plain = parseStatement('01/03/2026 SETOR 500.000,00 1.500.000,00\n02/03/2026 TARIK 200.000,00 1.300.000,00', 100000000)
assert.equal(plain.rows[0].credit, 50000000)
assert.equal(plain.rows[1].debit, 20000000)
assert.equal(plain.mismatches, 0)
assert.equal(plain.rows[1].flags.length, 0)

// three amount columns: debit, credit, balance
const three = parseStatement('07/03/2026 TOKO 25.000,00 0,00 9.975.000,00', 1000000000)
assert.equal(three.rows[0].debit, 2500000)
assert.equal(three.rows[0].credit, 0)
assert.equal(three.mismatches, 0)

// date-only lines that are not dates do not start rows
const junk = parseStatement('31/02/2026 BAD 5.000,00 DB 10.000,00')
assert.equal(junk.rows.length, 0)
assert.equal(junk.skipped, 1)

const csv = toBankCsv(plain.rows)
assert.equal(csv.charCodeAt(0), 0xfeff)
assert.ok(csv.includes('date,description,debit,credit,balance\r\n2026-03-01,SETOR,,500000.00,1500000.00'))
assert.ok(csv.includes('2026-03-02,TARIK,200000.00,,1300000.00'))

// ---- annotate: coordinates
// viewport scale 2, page height 800 pt: pixel (100, 50) is user (50, 775)
assert.deepEqual(viewToUser(100, 50, 2, 800), { x: 50, y: 775 })
assert.deepEqual(normRect({ x: 10, y: 20 }, { x: 4, y: 2 }), { x: 4, y: 2, w: 6, h: 18 })
const flip = (x, y) => [x, 800 - y] // stand-in for pdfjs convertToPdfPoint on an unrotated page
assert.deepEqual(mapRect({ x: 0, y: 0 }, { x: 100, y: 40 }, flip), { x: 0, y: 760, w: 100, h: 40 })
assert.equal(inkWidth(2, 0, false), 2)
assert.equal(inkWidth(2, 0.5, true), 2)
assert.equal(inkWidth(2, 1, true), 3)
assert.deepEqual(hexToRgb('#ff0000'), [1, 0, 0])
assert.throws(() => hexToRgb('red'))

// ---- outline: tree edits are immutable and keep order
let tree = []
tree = addChild(tree, null, makeNode('Bab 1', 1, () => 'a'))
tree = addChild(tree, null, makeNode('Bab 2', 3, () => 'b'))
tree = addChild(tree, 'a', makeNode('Pasal 1', 2, () => 'c'))
assert.deepEqual(flatten(tree).map((n) => `${n.depth}:${n.title}`), ['0:Bab 1', '1:Pasal 1', '0:Bab 2'])
assert.equal(countNodes(tree), 3)
tree = updateNode(tree, 'c', { title: 'Pasal 1A', page: 2 })
assert.equal(flatten(tree)[1].title, 'Pasal 1A')
tree = moveNode(tree, 'b', -1)
assert.deepEqual(tree.map((n) => n.id), ['b', 'a'])
assert.equal(moveNode(tree, 'b', -1), tree) // already first: unchanged
assert.equal(canMove(tree, 'b', -1), false)
assert.equal(canMove(tree, 'b', 1), true)
tree = removeNode(tree, 'a')
assert.equal(countNodes(tree), 1)
assert.equal(pageError(0, 5), 'Page must be between 1 and 5.')
assert.equal(pageError(5, 5), null)
assert.equal(pageError(1.5, 5), 'Page must be a whole number.')
const from = fromRaw([{ title: '  ', page: null, items: [{ title: 'Lampiran', page: 4 }] }], () => 'z')
assert.equal(from[0].title, 'Untitled')
assert.equal(from[0].page, 1)
assert.equal(from[0].children[0].page, 4)

// ---- writers: pdf-lib, dynamic import
const pl = await import('pdf-lib')

const makePdf = async (pages) => {
  const d = await pl.PDFDocument.create()
  for (let i = 0; i < pages; i++) d.addPage([595, 842])
  return d.save()
}

// annotations: highlight + ink on page 1, output reloads with 1 page and the ExtGState
const base = await makePdf(2)
const annotated = await applyAnnotations(base, [
  { page: 1, kind: 'hl', color: hexToRgb('#ffe44d'), rect: { x: 50, y: 700, w: 200, h: 14 }, opacity: 0.4 },
  { page: 2, kind: 'ink', color: [0, 0, 0], width: 2, points: [{ x: 10, y: 10 }, { x: 60, y: 40 }, { x: 90, y: 20 }] },
])
const back = await pl.PDFDocument.load(annotated)
assert.equal(back.getPageCount(), 2)
const raw = Buffer.from(annotated).toString('latin1')
assert.ok(raw.includes('/ca 0.4') || raw.includes('/CA 0.4'), 'highlight opacity missing')
assert.ok(/ 0 0 m\b|\bm\b/.test(raw), 'ink path missing')
await assert.rejects(() => applyAnnotations(base, [{ page: 9, kind: 'hl', color: [0, 0, 0], rect: { x: 0, y: 0, w: 1, h: 1 }, opacity: 1 }]))

// outline writer: build a 3-level-ish tree, reload, walk /First /Next and check titles, pages and counts
const withOutline = await writeOutline(await makePdf(4), [
  makeNode('Bab I Ketentuan Umum', 1, () => 'x1'),
  { ...makeNode('Bab II Isi', 2, () => 'x2'), children: [makeNode('Pasal 2 Sub', 3, () => 'x3')] },
  makeNode('Lampiran', 4, () => 'x4'),
])
const od = await pl.PDFDocument.load(withOutline)
const ctx = od.context
const outlines = ctx.lookup(od.catalog.get(pl.PDFName.of('Outlines')))
assert.equal(outlines.get(pl.PDFName.of('Count')).asNumber(), 4)
const walk = (dictRef) => {
  const out = []
  let ref = dictRef
  while (ref) {
    const d = ctx.lookup(ref)
    const dest = ctx.lookup(d.get(pl.PDFName.of('Dest')))
    const pageRef = dest.get(0)
    const pageIndex = od.getPages().findIndex((p) => p.ref.objectNumber === pageRef.objectNumber)
    const kids = d.get(pl.PDFName.of('First')) ? walk(d.get(pl.PDFName.of('First'))) : []
    out.push({ title: d.get(pl.PDFName.of('Title')).decodeText(), page: pageIndex + 1, children: kids })
    ref = d.get(pl.PDFName.of('Next'))
  }
  return out
}
const got = walk(outlines.get(pl.PDFName.of('First')))
assert.deepEqual(got.map((n) => n.title), ['Bab I Ketentuan Umum', 'Bab II Isi', 'Lampiran'])
assert.deepEqual(got.map((n) => n.page), [1, 2, 4])
assert.deepEqual(got[1].children, [{ title: 'Pasal 2 Sub', page: 3, children: [] }])
assert.equal(od.catalog.get(pl.PDFName.of('PageMode')).toString(), '/UseOutlines')

// empty tree removes the outline
const none = await writeOutline(withOutline, [])
assert.equal((await pl.PDFDocument.load(none)).catalog.has(pl.PDFName.of('Outlines')), false)

console.log('p4-pdf-a OK')
