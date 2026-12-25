/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { parseEml, decodeWords, decodeTransfer, parseParams, parseHeaderBlock, decodeText, SAMPLE_EML } from '../src/lib/documents/eml.ts'
import { minutesBlocks, minutesWarnings } from '../src/lib/documents/minutes.ts'
import { quoteTotals, quoteBlocks, quoteWarnings } from '../src/lib/documents/proposal.ts'
import { blocksToDocx, blocksToPdf } from '../src/lib/agreements/exporters.ts'
import { toText } from '../src/lib/agreements/engine.ts'

const bytes = (s) => new TextEncoder().encode(s)

// --- EML: transfer and header decoding ---
assert.equal(decodeText(decodeTransfer('caf=C3=A9', 'quoted-printable'), 'utf-8'), 'café')
assert.equal(decodeText(decodeTransfer('a=\r\nb', 'quoted-printable'), 'utf-8'), 'ab', 'QP soft line break')
assert.equal(decodeText(decodeTransfer('SGFsIGluaSBhZGFsYWggY2F0YXRhbi4=', 'base64'), 'utf-8'), 'Hal ini adalah catatan.', 'base64 body')
assert.equal(decodeWords('=?UTF-8?B?UmFwYXQgbWluZ2d1YW4=?='), 'Rapat mingguan', 'RFC 2047 B')
assert.equal(decodeWords('=?UTF-8?Q?Ani_L=C3=A9stari?='), 'Ani Léstari', 'RFC 2047 Q')
assert.equal(decodeWords('=?UTF-8?Q?Ani_Lestari?='), 'Ani Lestari', 'RFC 2047 Q underscore')
assert.equal(decodeWords('=?UTF-8?Q?a?=\r\n =?UTF-8?Q?b?='), 'ab', 'adjacent encoded words join')
assert.equal(decodeWords('=?ISO-8859-1?Q?caf=E9?='), 'café', 'latin-1 charset')

// header folding joins lines, keeps one name per header
const hdr = parseHeaderBlock('Subject: hello\r\n  world\r\nTo: a@x.test\r\n')
assert.deepEqual(hdr, [{ name: 'Subject', value: 'hello  world' }, { name: 'To', value: 'a@x.test' }])

// parameters, RFC 2231 filename
assert.deepEqual(parseParams('text/plain; charset="utf-8"').params, { charset: 'utf-8' })
const p2231 = parseParams("attachment; filename*=UTF-8''laporan%20Q4.pdf")
const top = parseEml(bytes("Content-Type: multipart/mixed; boundary=B\r\n\r\n--B\r\nContent-Type: application/pdf\r\nContent-Disposition: attachment; filename*=UTF-8''laporan%20Q4.pdf\r\nContent-Transfer-Encoding: base64\r\n\r\nJVBERg==\r\n--B--\r\n"))
assert.equal(top.attachments.length, 1)
assert.equal(top.attachments[0].name, 'laporan Q4.pdf')
assert.equal(top.attachments[0].size, 4)
assert.equal(p2231.value, 'attachment')

// --- EML: whole sample ---
const m = parseEml(bytes(SAMPLE_EML))
assert.equal(m.subject, 'Rapat mingguan')
assert.equal(m.from, 'Ani Lestari <ani@example.test>')
assert.equal(m.cc, 'legal@example.test, tim@example.test', 'Cc folded across lines')
assert.equal(m.receivedHops, 2)
assert.equal(m.messageId, '<sample-1@example.test>')
assert.ok(m.text.includes('café jam 10'), 'QP text part decoded')
assert.ok(m.html.includes('<p>Halo Budi'), 'html part kept')
assert.equal(m.attachments.length, 1)
assert.equal(m.attachments[0].name, 'catatan.txt')
assert.equal(decodeText(m.attachments[0].bytes), 'Hal ini adalah catatan.')
assert.ok(m.rawHeaders.includes('Received:'), 'raw headers kept')
// garbage input must not throw
const junk = parseEml(bytes('not an email'))
assert.equal(junk.text, '')
assert.equal(junk.attachments.length, 0)

// --- Minutes ---
const mins = {
  title: '', date: '2026-12-22', place: 'Ruang rapat 2', chair: 'Budi Santoso',
  attendees: 'Ani\n\nBudi\n', agenda: 'Target Q1', decisions: 'Setuju anggaran',
  actions: [
    { id: 'a', task: 'Kirim draf', owner: 'Ani', due: '2027-01-05', status: 'open' },
    { id: 'b', task: 'Riset vendor', owner: '', due: '', status: 'done' },
    { id: 'c', task: '', owner: 'x', due: '', status: 'open' },
  ],
}
const idBlocks = minutesBlocks(mins, 'id')
assert.equal(idBlocks[0].text, 'Notulen Rapat')
assert.ok(idBlocks.some((b) => b.kind === 'p' && b.text === 'Tanggal: 22 Desember 2026'), 'id date')
const tbl = idBlocks.find((b) => b.kind === 'table')
assert.equal(tbl.rows.length, 2, 'empty task row dropped')
assert.deepEqual(tbl.rows[0], ['1', 'Kirim draf', 'Ani', '5 Januari 2027', 'Belum'])
assert.deepEqual(tbl.rows[1], ['2', 'Riset vendor', '-', '-', 'Selesai'])
assert.ok(idBlocks.find((b) => b.kind === 'p' && b.text.startsWith('1. Ani')), 'numbered attendees, blank lines skipped')
const enBlocks = minutesBlocks({ ...mins, title: 'Weekly' }, 'en')
assert.equal(enBlocks[0].text, 'Weekly')
assert.ok(enBlocks.some((b) => b.kind === 'p' && b.text === 'Date: December 22, 2026'), 'en date')
assert.equal(minutesWarnings(mins, 'en').length, 2, 'owner and due warnings for row b')
assert.equal(minutesWarnings({ ...mins, date: '' }, 'id')[0], 'Tanggal rapat kosong.')
assert.ok(minutesWarnings(mins, 'id').some((w) => w.includes('tidak') || w.includes('belum')))

// --- Proposal: textbook totals ---
// 3 x 1.000.000 + 1 x 500.000 = 3.500.000; discount 10% = 350.000; base 3.150.000; PPN 11% = 346.500; total 3.496.500
const q = {
  lang: 'id', number: 'PNW/001', date: '2026-12-25', validTo: '2027-01-25', from: 'PT Contoh', client: 'Klien Fiktif', project: 'Website',
  items: [{ desc: 'Desain', qty: 3, unit: 1000000 }, { desc: 'Hosting', qty: 1, unit: 500000 }],
  discountMode: 'pct', discount: 10, ppnOn: true, ppnPct: 11, terms: '',
}
const t = quoteTotals(q)
assert.deepEqual(t, { lines: [3000000, 500000], subtotal: 3500000, discount: 350000, base: 3150000, ppn: 346500, total: 3496500 })
assert.equal(quoteTotals({ ...q, discountMode: 'amt', discount: 350000 }).total, 3496500, 'amount discount same result')
assert.equal(quoteTotals({ ...q, ppnOn: false }).total, 3150000, 'PPN off')
assert.equal(quoteTotals({ ...q, discountMode: 'amt', discount: 9e9 }).base, 0, 'discount clamped to subtotal')
const qb = quoteBlocks(q, t)
assert.ok(qb.some((b) => b.kind === 'p' && b.text.startsWith('Terbilang: tiga juta empat ratus sembilan puluh enam ribu lima ratus rupiah')), 'terbilang line')
const sumTbl = qb.filter((b) => b.kind === 'table')[1]
assert.deepEqual(sumTbl.totals, ['Total', 'Rp 3.496.500'])
assert.ok(sumTbl.rows.some((r) => r[0] === 'PPN (11%)' && r[1] === 'Rp 346.500'))
assert.deepEqual(quoteWarnings({ ...q, items: [] }), ['Belum ada item penawaran.'])
assert.ok(quoteWarnings({ ...q, discount: 150 }).length === 1)

// --- Export: DOCX is a zip, PDF starts with %PDF ---
const docx = blocksToDocx(idBlocks)
assert.equal(String.fromCharCode(docx[0], docx[1]), 'PK')
const pdf = await blocksToPdf(qb)
assert.equal(String.fromCharCode(...pdf.slice(0, 4)), '%PDF')
assert.ok(toText(idBlocks).includes('Kirim draf'))

console.log('OK')
