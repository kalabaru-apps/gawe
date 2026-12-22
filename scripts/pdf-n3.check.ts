/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/pdf-n3.check.ts
import assert from 'node:assert/strict'
import { PDFDocument, degrees } from 'pdf-lib'
import * as O from '../src/lib/pdf/organize.ts'
import * as S from '../src/lib/pdf/stamp.ts'
import * as I from '../src/lib/pdf/impose.ts'

async function fixture(n, sizes = []) {
  const d = await PDFDocument.create()
  for (let i = 0; i < n; i++) {
    const [w, h] = sizes[i] ?? [595, 842]
    d.addPage([w, h]).drawText(`P${i + 1}`, { x: 50, y: 50, size: 20 })
  }
  return new Uint8Array(await d.save())
}
const srcs = (items) => items.map((i) => i.src)

// ---- organize
{
  const it = O.initialItems(6)
  const sel = (...ids) => new Set(ids)
  assert.deepEqual(srcs(O.move(it, sel(0, 1), 5)), [2, 3, 4, 0, 1, 5])
  assert.deepEqual(srcs(O.move(it, sel(5), 0)), [5, 0, 1, 2, 3, 4])
  assert.deepEqual(srcs(O.move(it, sel(0), 6)), [1, 2, 3, 4, 5, 0])
  assert.deepEqual(srcs(O.moveBy(it, sel(2, 3), -1)), [0, 2, 3, 1, 4, 5])
  assert.deepEqual(srcs(O.moveBy(it, sel(0), -1)), [0, 1, 2, 3, 4, 5])
  assert.deepEqual(srcs(O.moveBy(it, sel(4, 5), 1)), [0, 1, 2, 3, 4, 5])
  assert.deepEqual(srcs(O.moveBy(it, sel(1, 3), 1)), [0, 2, 1, 4, 3, 5])
  assert.deepEqual(O.rotate(it, sel(1), 90)[1].rot, 90)
  assert.equal(O.rotate(it, sel(1), -90)[1].rot, 270)
  assert.equal(O.rotate(O.rotate(it, sel(1), 180), sel(1), 180)[1].rot, 0)
  assert.deepEqual(srcs(O.remove(it, sel(0, 5))), [1, 2, 3, 4])
  const dup = O.duplicate(it, sel(1))
  assert.deepEqual(srcs(dup), [0, 1, 1, 2, 3, 4, 5])
  assert.ok(dup[2].copy && !dup[1].copy)
  assert.equal(new Set(dup.map((i) => i.id)).size, 7)
  assert.deepEqual(srcs(O.reverse(it)), [5, 4, 3, 2, 1, 0])
  assert.deepEqual([...O.selectOdd(it)], [0, 2, 4])
  assert.deepEqual([...O.selectEven(it)], [1, 3, 5])
  let h = O.newHistory(it)
  h = O.commit(h, O.reverse(h.present))
  h = O.commit(h, O.remove(h.present, sel(0)))
  assert.equal(h.present.length, 5)
  h = O.undo(h)
  assert.equal(h.present.length, 6)
  h = O.undo(h)
  assert.deepEqual(srcs(h.present), [0, 1, 2, 3, 4, 5])
  assert.equal(O.undo(h), h)
  h = O.redo(h)
  assert.deepEqual(srcs(h.present), [5, 4, 3, 2, 1, 0])
  h = O.commit(h, O.rotate(h.present, sel(0), 90))
  assert.equal(h.future.length, 0)

  // export
  const bytes = await fixture(4)
  let items = O.initialItems(4)
  items = O.duplicate(O.rotate(O.reverse(items), sel(3), 90), sel(3)) // src order 3,3(copy),2,1,0
  const out = await PDFDocument.load(await O.exportOrganized(bytes, items))
  assert.equal(out.getPageCount(), 5)
  assert.equal(out.getPage(0).getRotation().angle, 90)
  assert.equal(out.getPage(1).getRotation().angle, 90)
  assert.equal(out.getPage(4).getRotation().angle, 0)
}

// ---- stamp
{
  const o = S.defaultStampOptions()
  const now = new Date(2026, 0, 5)
  o.watermark = { ...o.watermark, on: false }
  o.headerFooter = { on: true, size: 10, margin: 30, top: ['{file}', '', '{date}'], bottom: ['', 'Page {page} of {pages}', ''] }
  let ops = S.computeStamps(600, 800, 1, 5, o, 'report.final.pdf', now)
  assert.equal(ops.length, 3)
  const byText = Object.fromEntries(ops.map((p) => [p.text, p]))
  assert.equal(byText['report.final'].align, 'left')
  assert.equal(byText['report.final'].x, 30)
  assert.equal(byText['report.final'].y, 800 - 30 - 10)
  assert.equal(byText['2026-01-05'].align, 'right')
  assert.equal(byText['2026-01-05'].x, 570)
  assert.equal(byText['Page 2 of 5'].align, 'center')
  assert.equal(byText['Page 2 of 5'].x, 300)
  assert.equal(byText['Page 2 of 5'].y, 30)

  // bates: zero padding, increment per stamped page, range + skipFirst
  o.headerFooter = { ...o.headerFooter, on: false }
  o.bates = { on: true, prefix: 'ABC', start: 9, digits: 4, pos: 'bl', size: 8 }
  assert.equal(S.computeStamps(600, 800, 0, 5, o, 'f.pdf', now)[0].text, 'ABC0009')
  assert.equal(S.computeStamps(600, 800, 3, 5, o, 'f.pdf', now)[0].text, 'ABC0012')
  assert.equal(S.computeStamps(600, 800, 0, 5, o, 'f.pdf', now)[0].align, 'left')
  assert.equal(S.computeStamps(600, 800, 0, 5, o, 'f.pdf', now)[0].y, 28)
  o.bates.pos = 'tr'
  assert.equal(S.computeStamps(600, 800, 0, 5, o, 'f.pdf', now)[0].align, 'right')
  o.skipFirst = true
  assert.deepEqual(S.computeStamps(600, 800, 0, 5, o, 'f.pdf', now), [])
  assert.equal(S.computeStamps(600, 800, 1, 5, o, 'f.pdf', now)[0].text, 'ABC0009')
  o.skipFirst = false
  o.pages = [1, 3]
  assert.deepEqual(S.computeStamps(600, 800, 2, 5, o, 'f.pdf', now), [])
  assert.equal(S.computeStamps(600, 800, 3, 5, o, 'f.pdf', now)[0].text, 'ABC0010')

  // watermark: centred, rotated, tiled
  o.bates.on = false
  o.pages = null
  o.watermark = { on: true, text: 'DRAFT {page}', size: 50, color: '#ff0000', opacity: 0.3, angle: 45, tile: false }
  ops = S.computeStamps(600, 800, 0, 2, o, 'f.pdf', now)
  assert.equal(ops.length, 1)
  assert.deepEqual([ops[0].x, ops[0].y, ops[0].rotateDeg, ops[0].opacity, ops[0].text], [300, 400, 45, 0.3, 'DRAFT 1'])
  o.watermark.tile = true
  const tiles = S.computeStamps(600, 800, 0, 2, o, 'f.pdf', now)
  assert.ok(tiles.length > 4 && tiles.length <= 200)
  // placeOp: unrotated centre-aligned text starts half a width left of the anchor
  const p = S.placeOp({ text: 'x', x: 100, y: 100, size: 10, rotateDeg: 0, opacity: 1, color: '#000', align: 'center' }, 40)
  assert.deepEqual([p.x, p.y], [80, 100])
  const q = S.placeOp({ text: 'x', x: 100, y: 100, size: 10, rotateDeg: 90, opacity: 1, color: '#000', align: 'left' }, 40)
  assert.ok(Math.abs(q.x - 100) < 1e-9 && Math.abs(q.y - 100) < 1e-9)
  const r = S.placeOp({ text: 'x', x: 100, y: 100, size: 10, rotateDeg: 90, opacity: 1, color: '#000', align: 'right' }, 40)
  assert.ok(Math.abs(r.x - 100) < 1e-9 && Math.abs(r.y - 60) < 1e-9)
  const base = { text: 't', size: 10, rotateDeg: 0, opacity: 1, color: '#000', align: 'left' }
  const u90 = S.toUserSpace({ ...base, x: 10, y: 20 }, 90, 600, 800)
  assert.deepEqual([u90.x, u90.y, u90.rotateDeg], [580, 10, 90])
  const u270 = S.toUserSpace({ ...base, x: 10, y: 20 }, 270, 600, 800)
  assert.deepEqual([u270.x, u270.y, u270.rotateDeg], [20, 790, -90])
  assert.deepEqual(S.hexToRgb('#ff8000').map((v) => Math.round(v * 255)), [255, 128, 0])

  // end to end
  const bytes = await fixture(3)
  const opts = S.defaultStampOptions()
  opts.headerFooter.on = true
  opts.bates.on = true
  const res = await S.applyStamps(bytes, opts, 'x.pdf', now, false)
  assert.equal(res.pages, 3)
  assert.equal(res.stamped, 3)
  assert.equal((await PDFDocument.load(res.bytes)).getPageCount(), 3)
  // unsupported characters
  const bad = S.defaultStampOptions()
  bad.watermark.text = 'Hello \u4e2d'
  const r1 = await S.applyStamps(bytes, bad, 'x.pdf', now, false)
  assert.deepEqual(r1.unsupported, ['\u4e2d'])
  assert.equal(r1.bytes.length, 0)
  const r2 = await S.applyStamps(bytes, bad, 'x.pdf', now, true)
  assert.ok(r2.bytes.length > 0)
  assert.equal((await PDFDocument.load(r2.bytes)).getPageCount(), 3)
  // only some pages
  const some = S.defaultStampOptions()
  some.pages = [1]
  assert.equal((await S.applyStamps(bytes, some, 'x.pdf', now, false)).stamped, 1)
}

// ---- impose
{
  assert.deepEqual(I.bookletOrder(4), [[4, 1], [2, 3]])
  assert.deepEqual(I.bookletOrder(8), [[8, 1], [2, 7], [6, 3], [4, 5]])
  assert.deepEqual(I.bookletOrder(6), [[null, 1], [2, null], [6, 3], [4, 5]])
  assert.equal(I.bookletOrder(9).length, 6)
  assert.deepEqual(I.gridFor(4, 'portrait'), { rows: 2, cols: 2 })
  assert.deepEqual(I.gridFor(2, 'landscape'), { rows: 1, cols: 2 })
  assert.deepEqual(I.gridFor(6, 'landscape'), { rows: 2, cols: 3 })
  assert.deepEqual(I.gridFor(6, 'portrait'), { rows: 3, cols: 2 })
  assert.deepEqual(I.gridFor(9, 'landscape'), { rows: 3, cols: 3 })

  const cells = I.cellRects(600, 800, 2, 2, 20, 10)
  assert.equal(cells.length, 4)
  assert.equal(cells[0].w, 275)
  assert.equal(cells[0].h, 375)
  assert.deepEqual([cells[0].x, cells[0].y], [20, 405]) // top-left
  assert.deepEqual([cells[1].x, cells[1].y], [305, 405]) // top-right is second
  assert.deepEqual([cells[2].x, cells[2].y], [20, 20]) // bottom-left is third

  const f = I.fitInto(100, 200, { x: 0, y: 0, w: 100, h: 100 })
  assert.deepEqual([f.w, f.h, f.x, f.y, f.scale], [50, 100, 25, 0, 0.5])

  const bytes = await fixture(6, [[595, 842], [842, 595], [300, 300]])
  const base = { paper: 'a4', orientation: 'auto', marginMm: 10, gutterMm: 5, borders: true }
  let r = await I.buildImposed(bytes, { ...base, mode: 'nup', perSheet: 4 })
  assert.deepEqual([r.sides, r.sheets, r.srcPages], [2, 2, 6])
  let d = await PDFDocument.load(r.bytes)
  assert.equal(d.getPageCount(), 2)
  assert.deepEqual(d.getPage(0).getSize().width.toFixed(0), '595')
  r = await I.buildImposed(bytes, { ...base, mode: 'nup', perSheet: 2 })
  d = await PDFDocument.load(r.bytes)
  assert.equal(d.getPage(0).getSize().width.toFixed(0), '842') // auto landscape
  r = await I.buildImposed(bytes, { ...base, mode: 'booklet', perSheet: 2 })
  assert.deepEqual([r.sides, r.sheets], [4, 2])
  assert.equal((await PDFDocument.load(r.bytes)).getPageCount(), 4)
  assert.deepEqual(I.summarize(12, { mode: 'nup', perSheet: 4 }), { sides: 3, sheets: 3 })
  assert.deepEqual(I.summarize(12, { mode: 'booklet', perSheet: 2 }), { sides: 6, sheets: 3 })

  // rotated source page still imposes
  const rd = await PDFDocument.create()
  rd.addPage([300, 500]).setRotation(degrees(90))
  const rr = await I.buildImposed(new Uint8Array(await rd.save()), { ...base, mode: 'nup', perSheet: 2 })
  assert.equal(rr.sides, 1)
}

console.log('pdf-n3 OK')
