/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/pdf-n1.check.ts
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { findMatches, parseTerms, narrowRect, rectsOverlap, normalizeRect, moveRect, pointsToCanvas, canvasToPoints, burnScale } from '../src/lib/pdf/redact.ts'
import { pdfRectToScreen, screenPointToPdfRect, clampRect, isUniqueName, nextName, listFields, applyValues, hasXfa } from '../src/lib/pdf/forms.ts'

const all = { email: true, phone: true, id: true, card: true }
const none = { email: false, phone: false, id: false, card: false }
const text = (s, on, terms = []) => findMatches(s, terms, on).map((m) => s.slice(m.start, m.end))

assert.deepEqual(text('mail jo.doe+x@mail.example.com now', all), ['jo.doe+x@mail.example.com'])
assert.deepEqual(text('call +1 (555) 123-4567 today', all), ['+1 (555) 123-4567'])
assert.deepEqual(text('tel 0812-3456-7890', all), ['0812-3456-7890'])
assert.deepEqual(text('ssn 123-45-6789', all), ['123-45-6789'])
assert.deepEqual(text('card 4111 1111 1111 1111 ok', all), ['4111 1111 1111 1111'])
assert.deepEqual(text('card 4111111111111111', { ...none, card: true }), ['4111111111111111'])
assert.deepEqual(text('page 12 of 99', all), [])
assert.deepEqual(text('hello', none), [])
assert.deepEqual(text('Secret and secret', none, ['secret']), ['Secret', 'secret'])
assert.deepEqual(parseTerms('a, b\nc,,a'), ['a', 'b', 'c'])

const r = { x: 100, y: 50, w: 100, h: 10 }
assert.deepEqual(narrowRect(r, 10, 2, 5), { x: 120, y: 50, w: 30, h: 10 })
assert.ok(rectsOverlap(r, { x: 190, y: 55, w: 50, h: 50 }))
assert.ok(!rectsOverlap(r, { x: 200, y: 50, w: 10, h: 10 }))
assert.deepEqual(normalizeRect(50, 40, 10, 5, 30, 100), { x: 10, y: 5, w: 20, h: 35 })
assert.deepEqual(moveRect({ x: 0, y: 0, w: 10, h: 10 }, -5, 20, 100, 25), { x: 0, y: 15, w: 10, h: 10 })
assert.deepEqual(canvasToPoints(pointsToCanvas(r, 2.5), 2.5), r)
assert.equal(burnScale(600, 800), 2)
assert.ok(burnScale(3000, 4000) < 1)

// coordinates round trip
const pdfR = screenPointToPdfRect(120, 240, 1.2, 800, 100, 20)
assert.deepEqual(pdfR, { x: 100, y: 800 - 200 - 20, width: 100, height: 20 })
const s = pdfRectToScreen(pdfR, 800, 1.2)
assert.ok(Math.abs(s.left - 120) < 1e-9 && Math.abs(s.top - 240) < 1e-9 && Math.abs(s.width - 120) < 1e-9)
assert.deepEqual(clampRect({ x: 590, y: -5, width: 50, height: 10 }, 600, 800), { x: 550, y: 0, width: 50, height: 10 })
assert.ok(isUniqueName('a', ['b']) && !isUniqueName('a', ['a']) && isUniqueName('a', ['a'], 0) && !isUniqueName(' ', []))
assert.equal(nextName('Text', ['Text1', 'Text2']), 'Text3')

// fixture form
const src = await PDFDocument.create()
const page = src.addPage([400, 400])
const form = src.getForm()
const t = form.createTextField('name'); t.addToPage(page, { x: 20, y: 300, width: 150, height: 20 })
const c = form.createCheckBox('agree'); c.addToPage(page, { x: 20, y: 250, width: 15, height: 15 })
const d = form.createDropdown('color'); d.addOptions(['red', 'green']); d.addToPage(page, { x: 20, y: 200, width: 100, height: 20 })
const bytes = await src.save()

const doc = await PDFDocument.load(bytes)
assert.ok(!hasXfa(doc))
const fields = listFields(doc)
assert.deepEqual(fields.map((f) => [f.name, f.kind, f.page]), [['name', 'text', 0], ['agree', 'checkbox', 0], ['color', 'dropdown', 0]])
assert.deepEqual(fields[2].options, ['red', 'green'])
assert.ok(Math.abs(fields[0].widgets[0].rect.y - 300) < 1)
const errs = applyValues(doc, { name: 'Ada', agree: true, color: ['green'] })
assert.deepEqual(errs, [])
const filled = await PDFDocument.load(await doc.save())
const f2 = filled.getForm()
assert.equal(f2.getTextField('name').getText(), 'Ada')
assert.ok(f2.getCheckBox('agree').isChecked())
assert.deepEqual(f2.getDropdown('color').getSelected(), ['green'])
// unsupported characters are reported, not thrown
const bad = await PDFDocument.load(bytes)
assert.equal(applyValues(bad, { name: '\u4e2d\u6587' }).length, 1)
f2.flatten()
assert.equal(f2.getFields().length, 0)
assert.equal((await PDFDocument.load(await filled.save())).getForm().getFields().length, 0)

// add fields to a blank page
const blank = await PDFDocument.create()
const bp = blank.addPage([300, 300])
const rect = clampRect(screenPointToPdfRect(60, 60, 1, 300, 120, 22), 300, 300)
blank.getForm().createTextField('new1').addToPage(bp, rect)
assert.ok(Math.abs(listFields(await PDFDocument.load(await blank.save()))[0].widgets[0].rect.y - 218) < 1)

console.log('OK')
