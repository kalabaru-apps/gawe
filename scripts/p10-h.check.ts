/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { PDFDocument, degrees } from 'pdf-lib'
import { PT, wrapText, toWinAnsi, layoutBody, fitBox, composePages } from '../src/lib/documents/letterhead.ts'
import { buildLetterheadPdf } from '../src/lib/documents/letterhead-pdf.ts'
import { TEMPLATES, fromTemplate, flatten, progress, toMarkdown, toText, fromJson, emptySop } from '../src/lib/documents/sop.ts'
import { buildSopPdf } from '../src/lib/documents/sop-pdf.ts'
import { toPt, fromPt, unrotateMargins, applyMargins, selectPages, inkBounds, boundsToMargins } from '../src/lib/pdf/crop.ts'
import { cropPdf } from '../src/lib/pdf/crop-pdf.ts'
import { luma, contrastLevel, grayLevel, toGrayscale, renderScale, defaultGray } from '../src/lib/pdf/gray.ts'
import { createImagePdf } from '../src/lib/pdf/gray-pdf.ts'
import { placement, targetSize, sheetsNeeded, rowLetter, tileGrid, bestSheet, PAPER_MM } from '../src/lib/pdf/poster.ts'
import { buildPoster, resizePdf, pdfPageSizeMm } from '../src/lib/pdf/poster-pdf.ts'

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `expected ${b}, got ${a}`)

// ---- letterhead
const w5 = (s) => s.length * 5
assert.deepEqual(wrapText('aaaa bbbb cccc', 50, w5), ['aaaa bbbb', 'cccc'])
assert.deepEqual(wrapText('abcdefghij', 20, w5), ['abcd', 'efgh', 'ij'])
assert.deepEqual(wrapText('a\n\nb', 50, w5), ['a', '', 'b'])
assert.deepEqual(toWinAnsi('\u201Chi\u201D \u2013 \u00E9 \u2603'), { text: '"hi" - \u00E9 ?', count: 1 })
near(fitBox(200, 100, 40, 10).w, 20); near(fitBox(200, 100, 40, 10).h, 10)
const m5 = (s) => (s.length * 5) / PT // width(s)=5mm per char
assert.deepEqual(layoutBody({ text: 'a\n\nb\nc', width: 50, fontSize: 10, lineMm: 1, first: 0, rest: 0, bottom: 3, measure: m5 }), [['a', '', 'b'], ['c']])
assert.deepEqual(layoutBody({ text: 'a\nb\n\nc', width: 50, fontSize: 10, lineMm: 1, first: 0, rest: 0, bottom: 2, measure: m5 }), [['a', 'b'], ['c']])
const lh = { name: 'PT Contoh Maju', tagline: 'Jasa', address: 'Jl. Mawar 1, Jakarta', phone: '021 555', email: 'a@b.co', website: 'b.co', npwp: '', accent: '#1f4e8c', layout: 'left', rule: 'line', footerLine: true, footerText: 'Footer', paper: 'a4', font: 'helvetica', logo: null, logoH: 18, contHeader: true, margin: 20 }
const meas = (t, s) => t.length * s * 0.5
const body = Array.from({ length: 120 }, (_, i) => `Baris ${i + 1}`).join('\n')
const c = composePages(lh, body, meas, (n) => `Hal ${n}`)
assert.ok(c.pages.length >= 2)
assert.ok(c.pages[0].some((o) => o.k === 'text' && o.text === 'PT Contoh Maju'))
assert.ok(c.pages[1].some((o) => o.k === 'text' && o.text === 'Hal 2'))
assert.ok(!c.pages[1].some((o) => o.k === 'text' && o.text === 'PT Contoh Maju' && o.size === 16))
const firstBody = c.pages[0].find((o) => o.k === 'text' && o.text === 'Baris 1')
assert.ok(firstBody.y > c.headerEnd)
const lp = await buildLetterheadPdf(lh, body, null, (n) => `Hal ${n}`)
assert.equal(String.fromCharCode(...lp.bytes.slice(0, 4)), '%PDF')
assert.equal((await PDFDocument.load(lp.bytes)).getPageCount(), lp.pages)
assert.ok(lp.pages >= 2)
assert.equal((await buildLetterheadPdf({ ...lh, name: 'Kafe \u2603' }, 'x', null, () => '')).replaced, 1)

// ---- SOP
const on = fromTemplate('onboarding', 'en')
const flat = flatten(on.steps)
assert.deepEqual(flat.map((f) => f.no), ['1', '1.1', '1.2', '2', '2.1', '2.2', '2.3', '3', '3.1', '3.2', '4'])
assert.deepEqual(progress(flat, { [flat[0].step.id]: true, [flat[1].step.id]: true }), { done: 2, total: 11, pct: 18 })
const md = toMarkdown(on, 'en')
assert.ok(md.startsWith('# Employee onboarding'))
assert.ok(md.includes('- [ ] **1** Before day one'))
assert.ok(md.includes('  - [ ] **1.1** Send the welcome message'))
assert.ok(md.includes('Who: HR'))
assert.ok(toText(on, 'id').includes('[ ] 1.1'))
const back = fromJson(JSON.stringify(on))
assert.deepEqual(flatten(back.steps).map((f) => f.step.text), flat.map((f) => f.step.text))
assert.equal(fromJson('nope'), 'not-json'); assert.equal(fromJson('{"a":1}'), 'not-sop')
for (const t of TEMPLATES) for (const l of ['en', 'id']) {
  const d = fromTemplate(t.id, l)
  assert.ok(d.title && d.purpose && d.scope && d.steps.length >= 2, t.id)
  assert.ok(flatten(d.steps).every((f) => f.step.text.trim()), t.id)
}
assert.equal(TEMPLATES.length, 6)
const sp = await buildSopPdf(fromTemplate('incident', 'id'), 'id')
assert.equal((await PDFDocument.load(sp.bytes)).getPageCount(), sp.pages)
assert.ok((await buildSopPdf(emptySop(), 'en')).pages === 1)

// ---- crop
near(toPt(10, 'mm', 0), (10 * 72) / 25.4); near(toPt(10, 'percent', 500), 50); near(toPt(7, 'pt', 1), 7)
near(fromPt(toPt(12.5, 'mm', 0), 'mm', 0), 12.5); near(fromPt(50, 'percent', 500), 10)
assert.deepEqual(unrotateMargins({ t: 1, r: 2, b: 3, l: 4 }, 90), { top: 2, right: 3, bottom: 4, left: 1 })
assert.deepEqual(unrotateMargins({ t: 1, r: 2, b: 3, l: 4 }, 270), { top: 4, right: 1, bottom: 2, left: 3 })
assert.deepEqual(applyMargins({ x: 0, y: 0, w: 600, h: 800 }, { t: 10, r: 20, b: 30, l: 40 }, 0), { x: 40, y: 30, w: 540, h: 760 })
assert.deepEqual(applyMargins({ x: 0, y: 0, w: 600, h: 800 }, { t: 10, r: 20, b: 30, l: 40 }, 90), { x: 10, y: 40, w: 560, h: 740 })
assert.equal(applyMargins({ x: 0, y: 0, w: 600, h: 800 }, { t: 0, r: 0, b: 0, l: 600 }, 0), null)
assert.deepEqual(selectPages('odd', 5, '').pages, [0, 2, 4]); assert.deepEqual(selectPages('even', 5, '').pages, [1, 3])
assert.deepEqual(selectPages('range', 5, '2-3').pages, [1, 2]); assert.ok(selectPages('range', 5, 'x').error)
const px = new Uint8ClampedArray(10 * 8 * 4).fill(255)
for (const [x, y] of [[3, 2], [6, 5]]) { const i = (y * 10 + x) * 4; px[i] = px[i + 1] = px[i + 2] = 0 }
assert.deepEqual(inkBounds(px, 10, 8), { x0: 3, y0: 2, x1: 7, y1: 6 })
assert.equal(inkBounds(new Uint8ClampedArray(10 * 8 * 4).fill(255), 10, 8), null)
assert.deepEqual(boundsToMargins({ x0: 3, y0: 2, x1: 7, y1: 6 }, 10, 8, 100, 80, 0), { l: 30, t: 20, r: 30, b: 20 })
assert.deepEqual(boundsToMargins({ x0: 3, y0: 2, x1: 7, y1: 6 }, 10, 8, 100, 80, 5), { l: 25, t: 15, r: 25, b: 15 })
{
  const d = await PDFDocument.create(); d.addPage([600, 800]); const p2 = d.addPage([600, 800]); p2.setRotation(degrees(90))
  const r = await cropPdf(await d.save(), [{ index: 0, margins: { t: 10, r: 20, b: 30, l: 40 } }, { index: 1, margins: { t: 10, r: 20, b: 30, l: 40 } }], false)
  const o = await PDFDocument.load(r.bytes)
  const a = o.getPage(0).getCropBox(), b = o.getPage(1).getCropBox()
  assert.deepEqual([a.x, a.y, a.width, a.height], [40, 30, 540, 760])
  assert.deepEqual([b.x, b.y, b.width, b.height], [10, 40, 560, 740])
  assert.deepEqual(o.getPage(0).getMediaBox(), { x: 0, y: 0, width: 600, height: 800 })
  const h = await cropPdf(await d.save(), [{ index: 0, margins: { t: 10, r: 20, b: 30, l: 40 } }], true)
  assert.equal((await PDFDocument.load(h.bytes)).getPage(0).getMediaBox().width, 540)
}

// ---- gray
assert.equal(luma(255, 0, 0), 76); assert.equal(luma(0, 255, 0), 150); assert.equal(luma(0, 0, 255), 29); assert.equal(luma(255, 255, 255), 255)
assert.equal(contrastLevel(200, 0), 200); assert.equal(contrastLevel(128, 60), 128); assert.equal(contrastLevel(200, 100), 255); assert.equal(contrastLevel(100, 100), 0)
assert.equal(grayLevel(0, { ...defaultGray(), lighten: 0.5 }), 128)
assert.equal(grayLevel(240, { ...defaultGray(), whiten: 230 }), 255); assert.equal(grayLevel(200, { ...defaultGray(), whiten: 230 }), 200)
assert.equal(grayLevel(127, { ...defaultGray(), threshold: 128 }), 0); assert.equal(grayLevel(128, { ...defaultGray(), threshold: 128 }), 255)
{ const d = new Uint8ClampedArray([255, 0, 0, 255, 10, 20, 30, 0]); toGrayscale(d, defaultGray()); assert.deepEqual([...d], [76, 76, 76, 255, 255, 255, 255, 255]) }
near(renderScale(595, 842, 150), 150 / 72); near(renderScale(10000, 10000, 300, 1e6), 0.1)
{ const g = await createImagePdf(); assert.equal(g.pages, 0) }

// ---- poster
const A4 = PAPER_MM.A4
let g = tileGrid(420, 594, 210, 297, 10, 0)
assert.equal(g.cols, 3); assert.equal(g.rows, 3); assert.equal(g.tiles.length, 9)
const t = g.tiles.find((x) => x.label === 'B3'); assert.deepEqual([t.x, t.y], [400, 287])
g = tileGrid(420, 594, 210, 297, 0, 0); assert.deepEqual([g.cols, g.rows], [2, 2])
g = tileGrid(420, 594, 210, 297, 10, 10); assert.deepEqual([g.cols, g.rows], [3, 3])
g = tileGrid(594, 841, 210, 297, 0, 0); assert.deepEqual([g.cols, g.rows], [3, 3])
assert.equal(tileGrid(420, 594, 210, 297, 250, 0).error, 'overlap'); assert.equal(sheetsNeeded(210, 210, 10), 1)
assert.deepEqual([rowLetter(0), rowLetter(25), rowLetter(26), rowLetter(27)], ['A', 'Z', 'AA', 'AB'])
assert.deepEqual(placement(200, 100, 100, 100, 'fit'), { w: 100, h: 50, x: 0, y: 25 })
assert.deepEqual(placement(200, 100, 100, 100, 'fill'), { w: 200, h: 100, x: -50, y: 0 })
assert.deepEqual(placement(200, 100, 100, 100, 'stretch'), { w: 100, h: 100, x: 0, y: 0 })
assert.deepEqual(targetSize(200, 100, A4, 'auto'), { w: 297, h: 210 }); assert.deepEqual(targetSize(200, 100, A4, 'portrait'), { w: 210, h: 297 })
assert.deepEqual(bestSheet(594, 420, A4, 0, 0), { w: 297, h: 210 })
{
  const d = await PDFDocument.create(); d.addPage([595.28, 841.89]).drawRectangle({ x: 10, y: 10, width: 50, height: 50 }); d.addPage([841.89, 595.28]).drawRectangle({ x: 10, y: 10, width: 50, height: 50 })
  const src = await d.save()
  const sz = await pdfPageSizeMm(src, 0); near(sz.w, 210, 0.01); near(sz.h, 297, 0.01)
  const p = await buildPoster({ source: { kind: 'pdf', bytes: src, page: 0 }, posterW: 420, posterH: 594, sheetW: 210, sheetH: 297, overlap: 10, margin: 0, marks: true, labels: true })
  assert.equal(p.sheets, 9); assert.equal((await PDFDocument.load(p.bytes)).getPageCount(), 9)
  const r = await resizePdf({ bytes: src, paper: PAPER_MM.A5, orient: 'auto', mode: 'fit' })
  assert.equal(r.pages, 2); assert.equal(r.rotatedPages, 0)
  const o = await PDFDocument.load(r.bytes)
  near(o.getPage(0).getWidth(), (148 * 72) / 25.4, 0.01); near(o.getPage(1).getWidth(), (210 * 72) / 25.4, 0.01)
}
console.log('OK')
