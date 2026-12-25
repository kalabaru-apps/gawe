/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { render, validate, defaultSelection, clauseNumbers, toText, tableBlock, partyFields } from '../src/lib/agreements/engine.ts'

const tpl = {
  id: 't', title: { en: 'Test agreement', id: 'Perjanjian uji' }, summary: { en: '', id: '' }, category: 'services',
  partyLabels: [{ en: 'First Party', id: 'Pihak Pertama' }, { en: 'Second Party', id: 'Pihak Kedua' }],
  fields: [
    { key: 'harga', label: { en: 'Price', id: 'Harga' }, type: 'money', required: true },
    { key: 'items', label: { en: 'Items', id: 'Barang' }, type: 'table', required: true, total: true,
      columns: [{ key: 'nama', label: { en: 'Item', id: 'Barang' }, type: 'text' }, { key: 'jumlah', label: { en: 'Amount', id: 'Jumlah' }, type: 'money' }] },
  ],
  preamble: [{ en: 'Parties agree.', id: 'Para pihak sepakat.' }],
  clauses: [
    { id: 'objek', title: { en: 'Subject', id: 'Objek' }, variants: [
      { id: 'a', label: { en: 'A', id: 'A' }, text: { en: '', id: 'Objek: {{table:items}}' } },
      { id: 'b', label: { en: 'B', id: 'B' }, text: { en: '', id: 'Objek kedua.' } }] },
    { id: 'bayar', title: { en: 'Payment', id: 'Pembayaran' }, optional: true, variants: [
      { id: 'a', label: { en: 'A', id: 'A' }, text: { en: '', id: 'Harga {{harga}}. Lihat {{ref:objek}}.' } }] },
    { id: 'lain', title: { en: 'Other', id: 'Lain-lain' }, variants: [
      { id: 'a', label: { en: 'A', id: 'A' }, text: { en: '', id: '?catatan Catatan: {{catatan}}\nLihat {{ref:bayar}}.' } }] },
  ],
  sources: [], status: 'draft',
}
const values = { kota: 'Jakarta', tanggal: '2026-12-25', nama1: 'Ana', alamat1: 'Jl. A', nama2: 'Budi', alamat2: 'Jl. B',
  harga: '1000000', items: JSON.stringify([{ nama: 'Kursi', jumlah: '600000' }, { nama: 'Meja', jumlah: '400000' }]) }
const sel = defaultSelection(tpl)

assert.deepEqual(clauseNumbers(tpl, sel), { objek: 1, bayar: 2, lain: 3 })
// switching off an optional clause renumbers the rest
const off = { clauses: { ...sel.clauses, bayar: { on: false, variant: 'a' } } }
assert.deepEqual(clauseNumbers(tpl, off), { objek: 1, lain: 2 })
// a reference to a disabled clause is an error
assert.ok(validate(tpl, values, off).some((e) => e.includes('bayar')))
// required fields and table rows
assert.ok(validate(tpl, { ...values, harga: '' }, sel).some((e) => e.includes('Harga')))
assert.ok(validate(tpl, { ...values, items: '[]' }, sel).some((e) => e.includes('minimal satu baris')))
assert.deepEqual(validate(tpl, values, sel), [])
// optional line dropped when empty; cross-reference resolves; table total is summed
const blocks = render(tpl, values, sel, 'id')
const text = toText(blocks)
assert.ok(text.includes('Pasal 1') && text.includes('Pasal 2'))
assert.ok(text.includes('Rp 1.000.000 (satu juta rupiah)'))
assert.ok(text.includes('Lihat Pasal 1.'))
assert.ok(!text.includes('Catatan'))
const table = blocks.find((b) => b.kind === 'table')
assert.deepEqual(table.totals, ['Jumlah', 'Rp 1.000.000'])
assert.equal(table.rows[0][1], 'Rp 600.000')
// disabled clause is omitted from output
assert.ok(!toText(render(tpl, values, off, 'id')).includes('Pembayaran'))
// party fields are generated per party
assert.ok(partyFields(2, tpl.partyLabels).some((f) => f.key === 'nama2'))
console.log('OK')
// exporters: DOCX is a zip with the document part, PDF starts with %PDF
import { blocksToDocx, blocksToPdf } from '../src/lib/agreements/exporters.ts'
const bl = render(tpl, values, sel, 'id')
const docx = blocksToDocx(bl)
assert.equal(String.fromCharCode(docx[0], docx[1]), 'PK')
const pdfBytes = await blocksToPdf(bl)
assert.equal(String.fromCharCode(pdfBytes[0], pdfBytes[1], pdfBytes[2], pdfBytes[3]), '%PDF')
console.log('exporters OK')
