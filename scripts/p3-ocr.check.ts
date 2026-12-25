/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { confidenceBucket, flattenWords, ocrPackStatus, LOW_CONFIDENCE } from '../src/lib/packs/ocr.ts'
import { pxToPt, pageSizePt, toWinAnsi, OCR_DPI } from '../src/lib/pdf/ocr-pdf.ts'

// Confidence bucketing: below 60 is low, 60 itself is ok, junk values are low.
assert.equal(LOW_CONFIDENCE, 60)
assert.equal(confidenceBucket(59.9), 'low')
assert.equal(confidenceBucket(60), 'ok')
assert.equal(confidenceBucket(95), 'ok')
assert.equal(confidenceBucket(0), 'low')
assert.equal(confidenceBucket(-1), 'low')
assert.equal(confidenceBucket(NaN), 'low')

// Flatten blocks > paragraphs > lines > words, keep reading order, drop blank words.
const w = (text, confidence) => ({ text, confidence, bbox: { x0: 0, y0: 0, x1: 10, y1: 10 } })
const flat = flattenWords([
  { paragraphs: [{ lines: [{ words: [w('Faktur', 91), w('  ', 50)] }, { words: [w('total', 42)] }] }] },
  { paragraphs: [{ lines: [{ words: [w('Rp', 77)] }] }] },
])
assert.deepEqual(flat.map((x) => x.text), ['Faktur', 'total', 'Rp'])
assert.equal(flat[1].confidence, 42)
assert.deepEqual(flattenWords(null), [])

// Pack status before any run: nothing cached, sizes approximate (eng about 10 MB, ind about 20 MB).
assert.equal(ocrPackStatus('eng').cached, false)
assert.equal(ocrPackStatus('eng').approxMb, 10)
assert.equal(ocrPackStatus('ind').approxMb, 20)
assert.equal(ocrPackStatus('eng+ind').approxMb, 30)
assert.equal(ocrPackStatus('eng+ind').label, 'about 30 MB')

// Pixels at 200 dpi to points (1/72 inch).
assert.equal(OCR_DPI, 200)
assert.equal(pxToPt(2200, 200), 792)
assert.equal(pxToPt(1700, 200), 612)
assert.equal(pxToPt(200, 200), 72)
assert.deepEqual(pageSizePt(1700, 2200, 200), { w: 612, h: 792 })

// Helvetica (WinAnsi) can only encode these characters; others become "?" and keep the position.
assert.equal(toWinAnsi('café ñ 漢 ok'), 'café ñ ? ok')

console.log('OK')
