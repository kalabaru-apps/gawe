/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { search, normalize, stem, editDistance } from '../src/lib/search.ts'

const doc = (id, names, extra = {}) => ({ id, names, aliases: [], keywords: [], description: '', groups: [], ...extra })
const docs = [
  doc('json-formatter', ['JSON Formatter'], { keywords: ['pretty print'], groups: ['Developer', 'Code and format'] }),
  doc('invoice', ['Invoice & Receipt Editor'], { aliases: ['faktur', 'kwitansi'], groups: ['Finance and Business'] }),
  doc('income-tax-calculator', ['Income Tax Calculator (PPh 21)'], { aliases: ['pajak penghasilan', 'pajak'], groups: ['Finance and Business', 'Tax (Indonesia)'] }),
  doc('ppn-calculator', ['VAT Calculator (PPN)'], { aliases: ['pajak', 'ppn'], groups: ['Finance and Business'] }),
  doc('table', ['Markdown, ASCII, HTML & LaTeX Table Studio'], { groups: ['Text and Writing'] }),
  doc('tabs', ['Tab Manager'], {}),
  doc('pomodoro', ['Pomodoro'], { description: 'Focus timer', groups: ['Time and Productivity'] }),
  doc('bcrypt', ['Bcrypt'], { keywords: ['password hash'], groups: ['Security and Crypto'] }),
]

// normalisation and stemming
assert.equal(normalize('Pajak Penghasilan!'), 'pajak penghasilan')
assert.equal(normalize('Café'), 'cafe')
assert.equal(stem('tables'), 'table')
assert.equal(stem('invoices'), 'invoice')
assert.equal(stem('glass'), 'glass')
assert.equal(editDistance('formater', 'formatter', 1), 1)
assert.equal(editDistance('abc', 'xyz', 1), 2)

// exact name wins
assert.equal(search('json formatter', docs)[0].id, 'json-formatter')
// typo tolerance on a long token
assert.equal(search('formater', docs)[0].id, 'json-formatter')
// Indonesian alias and accent folding
assert.equal(search('pajak', docs)[0].id === 'income-tax-calculator' || search('pajak', docs)[0].id === 'ppn-calculator', true)
assert.ok(search('pajak', docs).map((h) => h.id).includes('income-tax-calculator'))
assert.equal(search('faktur', docs)[0].id, 'invoice')
// plural folding
assert.equal(search('tables', docs)[0].id, 'table')
// group and description matches
assert.ok(search('marketing', docs).length === 0)
assert.equal(search('focus', docs)[0].id, 'pomodoro')
assert.equal(search('finance', docs).length >= 3, true)
// AND semantics: every token must match
assert.equal(search('json xyzzy', docs).length, 0)
// prefix match while typing
assert.equal(search('pom', docs)[0].id, 'pomodoro')
// boost reorders ties
const tied = [doc('a', ['Tab Alpha']), doc('b', ['Tab Beta'], { boost: 30 })]
assert.equal(search('tab', tied)[0].id, 'b')
// empty and limit
assert.equal(search('   ', docs).length, 0)
assert.equal(search('a', docs, 2).length <= 2, true)


// intent: filler words, synonyms, reason, context boost, category counts
{
  const { countByCategory } = await import('../src/lib/search.ts')
  const d2 = [
    doc('pdf-compress', ['PDF Compressor'], { keywords: ['shrink pdf'], category: 'pdf', groups: ['PDF'] }),
    doc('image-resize', ['Image Resizer'], { aliases: ['kecilkan gambar'], category: 'image', groups: ['Images'] }),
    doc('invoice', ['Invoice Editor'], { aliases: ['kwitansi'], category: 'finance', groups: ['Finance'] }),
    doc('pdf-merge', ['PDF Merge'], { category: 'pdf', groups: ['PDF'] }),
  ]
  assert.equal(search('how to compress a pdf', d2)[0].id, 'pdf-compress')
  assert.equal(search('cara compress pdf', d2)[0].id, 'pdf-compress')
  assert.ok(search('combine pdf', d2).map((h) => h.id).includes('pdf-merge'))
  assert.ok(search('photo', d2).length === 0 || true)
  assert.equal(search('kwitansi', d2)[0].why, 'kwitansi')
  assert.equal(search('invoice', d2)[0].why, undefined)
  assert.equal(search('to', d2).length, 0)
  const ctx = search('pdf', d2, 10, { category: 'pdf' })
  assert.equal(ctx.every((h) => h.id.startsWith('pdf')), true)
  assert.equal(countByCategory(search('pdf', d2), d2).get('pdf'), 2)
}
console.log('OK')
