/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { OFFICE_LETTERS } from '../src/lib/letters/templates/office.ts'
import { render, validate, COMMON_FIELDS } from '../src/lib/letters/engine.ts'

const EXPECTED = [
  'surat-tugas', 'surat-edaran', 'pemberitahuan', 'penawaran', 'pemesanan', 'surat-pengantar',
  'surat-keterangan-kerja', 'surat-peringatan-1', 'surat-peringatan-2', 'surat-peringatan-3',
  'pemutusan-hubungan-kerja', 'berita-acara-rapat', 'berita-acara-serah-terima', 'surat-persetujuan', 'surat-penolakan',
]

assert.deepEqual(OFFICE_LETTERS.map((t) => t.id), EXPECTED)
assert.equal(new Set(OFFICE_LETTERS.map((t) => t.id)).size, OFFICE_LETTERS.length)

const commonKeys = new Set(COMMON_FIELDS.map((f) => f.key))
const COMMON_SAMPLE = { kota: 'Jakarta', tanggal: '2026-12-25', nomor: ' 001/HR/XII/2026', perihal: 'Perihal contoh', kepada: 'Yth. Ana\nBandung', nama_pengirim: 'Budi Santoso', jabatan_pengirim: 'HRD' }

for (const t of OFFICE_LETTERS) {
  assert.match(t.id, /^[a-z0-9-]+$/)
  assert.ok(t.title && t.titleId, t.id + ' title')
  assert.ok(t.body.length >= 2 && t.body.length <= 7, t.id + ' paragraph count')
  assert.equal(t.status, 'draft')
  assert.equal(t.audience, 'office')
  assert.equal(t.lang, 'id')

  const keys = new Set(t.fields.map((f) => f.key))
  const allLines = [...t.body, ...(t.list ?? [])]
  for (const line of allLines) {
    for (const m of line.matchAll(/\{\{(\w+)\}\}/g)) {
      assert.ok(keys.has(m[1]) || commonKeys.has(m[1]), `${t.id}: unknown placeholder ${m[1]}`)
    }
    const opt = /^\?(\w+)\s+/.exec(line)
    if (opt) assert.ok(keys.has(opt[1]) || commonKeys.has(opt[1]), `${t.id}: unknown optional key ${opt[1]}`)
  }

  // sample: every field filled
  const values = { ...COMMON_SAMPLE }
  for (const f of t.fields) {
    if (f.type === 'date') values[f.key] = '2026-12-25'
    else if (f.type === 'money') values[f.key] = '1500000'
    else if (f.type === 'number') values[f.key] = '3'
    else if (f.type === 'choice') values[f.key] = f.options[0].value
    else values[f.key] = `Contoh ${f.key}`
  }
  assert.deepEqual(validate(t, values), [], t.id + ' validate sample')
  const r = render(t, values)
  assert.ok(r.paragraphs.length >= 2, t.id + ' paragraphs rendered')
  const text = JSON.stringify(r)
  assert.ok(!text.includes('{{'), t.id + ' placeholder left')

  // blank optionals: still no placeholder left, and required fields still flagged
  const blank = { ...COMMON_SAMPLE }
  const errs = validate(t, { ...blank, kota: '' })
  assert.ok(errs.length >= 1, t.id + ' required check')
  const r2 = render(t, { ...values, ...Object.fromEntries(t.fields.filter((f) => !f.required).map((f) => [f.key, ''])) })
  assert.ok(!JSON.stringify(r2).includes('{{'), t.id + ' blank optional placeholder')
}

// textbook-style spot checks
const sp1 = OFFICE_LETTERS.find((t) => t.id === 'surat-peringatan-1')
const sp1r = render(sp1, { ...COMMON_SAMPLE, nama_karyawan: 'Ana', posisi: 'Staf', tanggal_kejadian: '2026-12-25', pelanggaran: 'Terlambat', aturan: 'Tata tertib X', masa_berlaku: '6 bulan', batas_perbaikan: '2027-01-31' })
assert.ok(sp1r.paragraphs[0].includes('pada 25 Desember 2026 Saudara/i Ana (Staf)'))
assert.ok(sp1r.paragraphs[3].includes('berlaku selama 6 bulan'))
assert.ok(sp1r.paragraphs[3].includes('31 Januari 2027'))

const pen = OFFICE_LETTERS.find((t) => t.id === 'penawaran')
const penr = render(pen, { ...COMMON_SAMPLE, produk: 'Jasa desain', harga: '2500000', pajak: 'sudah', berlaku_sampai: '2027-01-15' })
assert.ok(penr.paragraphs.some((p) => p === 'Harga penawaran: Rp 2.500.000 (dua juta lima ratus ribu rupiah).'))
assert.ok(penr.paragraphs.some((p) => p === 'Keterangan pajak: Sudah termasuk PPN.'))
assert.ok(!penr.paragraphs.some((p) => p.startsWith('Syarat pembayaran')))

console.log('OK')
