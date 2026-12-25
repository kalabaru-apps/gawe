/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { formatDate, formatMoney, validate, fillLine, render, toPlainText, escapeHtml, groupDigits } from '../src/lib/letters/engine.ts'
import { letterDocxBytes } from '../src/lib/letters/docx.ts'
import { wrap, winAnsi } from '../src/lib/letters/pdf.ts'

assert.equal(formatDate('2026-12-25'), '25 Desember 2026')
assert.equal(formatDate('2026-12-25', 'en'), 'December 25, 2026')
assert.equal(formatDate('25/12/2026'), '')
assert.equal(groupDigits(1500000), '1.500.000')
assert.equal(formatMoney('1500000'), 'Rp 1.500.000 (satu juta lima ratus ribu rupiah)')
assert.equal(formatMoney('abc'), '')

// optional line rules
assert.equal(fillLine('?ket Dengan ini {{ket}}', { ket: '' }), null)
assert.equal(fillLine('?ket Dengan ini {{ket}}', { ket: 'benar' }), 'Dengan ini benar')
assert.equal(fillLine('Nama {{nama}}', { nama: 'Ana' }), 'Nama Ana')

const tpl = {
  id: 'test-letter', title: 'T', titleId: 'T', audience: 'public', lang: 'id', summary: '', summaryId: '',
  fields: [{ key: 'biaya', label: 'Fee', labelId: 'Biaya', type: 'money', required: true }, { key: 'catatan', label: 'Note', labelId: 'Catatan', type: 'longtext' }],
  body: ['Dengan hormat, biaya sebesar {{biaya}}.', '?catatan Catatan: {{catatan}}'],
  list: ['Poin {{perihal}}'],
  sources: [], status: 'draft',
}
const values = { kota: 'Jakarta', tanggal: '2026-12-25', perihal: 'Pemberitahuan', kepada: 'Yth. Ana\nBandung', nama_pengirim: 'Budi', biaya: '250000' }
assert.deepEqual(validate(tpl, { ...values, biaya: '' }), ['Biaya: wajib diisi'])
assert.deepEqual(validate(tpl, values), [])
assert.ok(validate(tpl, { ...values, tanggal: '25-12-2026' }).length === 1)
const r = render(tpl, values)
assert.equal(r.paragraphs.length, 1)
assert.ok(r.paragraphs[0].includes('Rp 250.000 (dua ratus lima puluh ribu rupiah)'))
assert.deepEqual(r.recipientLines, ['Yth. Ana', 'Bandung'])
const txt = toPlainText(r)
assert.ok(txt.includes('Perihal: Pemberitahuan') && txt.includes('Budi') && txt.includes('Hormat saya'))
assert.equal(escapeHtml('<a&"b">'), '&lt;a&amp;&quot;b&quot;&gt;')

const docx = letterDocxBytes(r)
assert.equal(String.fromCharCode(docx[0], docx[1]), 'PK')

// pdf helpers (no PDF library needed for these)
assert.equal(winAnsi('Ana → Budi'), 'Ana ? Budi')
assert.deepEqual(wrap('satu dua tiga empat', 10, (s) => s.length), ['satu dua', 'tiga empat'])
console.log('OK')
