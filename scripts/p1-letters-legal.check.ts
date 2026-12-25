/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { COMMON_FIELDS, render, toPlainText, validate } from '../src/lib/letters/engine.ts'
import { LEGAL_LETTERS } from '../src/lib/letters/templates/legal.ts'

// Article numbers we are sure of. Any other "Pasal N" in a source is treated as invented.
// Checked 2026-12-25 against pasal.id (unofficial KUHPerdata translation, page status "Belum diperiksa"):
// 1238 lalai by somasi, 1243 ganti rugi/bunga, 1320 four validity conditions, 1338 agreements bind as law,
// 1457 and 1458 jual beli, 1754 pinjam-meminjam, 1792 pemberian kuasa. Official text not reached.
const ALLOWED_PASAL = new Set(['1238', '1243', '1320', '1338', '1457', '1458', '1754', '1792'])
const EXPECTED_IDS = [
  'surat-kuasa-umum', 'surat-kuasa-khusus', 'surat-kuasa-ambil-dokumen', 'surat-kuasa-pajak', 'surat-kuasa-kendaraan',
  'surat-kuasa-khusus-litigasi', 'surat-pencabutan-kuasa', 'somasi-1', 'somasi-2', 'somasi-3', 'hak-jawab',
  'surat-pengakuan-utang', 'surat-jual-beli-sederhana', 'engagement-letter-id', 'engagement-letter-en',
]

// Sample values: required fields filled, optional fields left blank.
const sampleFor = (t, extra = {}) => {
  const v = {}
  for (const f of [...COMMON_FIELDS, ...t.fields]) {
    if (!f.required) continue
    v[f.key] = f.type === 'date' ? '2026-12-25' : f.type === 'money' ? '1000000' : `Sampel ${f.key}`
  }
  return { ...v, ...extra }
}
const byId = (id) => LEGAL_LETTERS.find((t) => t.id === id)

assert.equal(LEGAL_LETTERS.length, EXPECTED_IDS.length)
assert.deepEqual(LEGAL_LETTERS.map((t) => t.id), EXPECTED_IDS)

const seen = new Set()
for (const t of LEGAL_LETTERS) {
  assert.ok(!seen.has(t.id), `duplicate id ${t.id}`)
  seen.add(t.id)
  assert.match(t.id, /^[a-z0-9-]+$/)
  assert.ok(t.title.trim() && t.titleId.trim(), `${t.id}: missing title`)
  assert.ok(t.summary.trim() && t.summaryId.trim(), `${t.id}: missing summary`)
  assert.equal(t.audience, 'legal', `${t.id}: audience`)
  assert.ok(t.lang === 'id' || t.lang === 'en', `${t.id}: lang`)
  assert.equal(t.status, 'draft', `${t.id}: must stay draft`)
  assert.ok(t.body.length >= 2 && t.body.length <= 7, `${t.id}: paragraph count`)
  assert.ok(t.sources.length >= 1 && t.sources.every((s) => s.title), `${t.id}: sources`)
  for (const s of t.sources) {
    for (const m of s.title.matchAll(/Pasal (\d+)/g)) {
      assert.ok(ALLOWED_PASAL.has(m[1]), `${t.id}: unverified article Pasal ${m[1]}`)
    }
  }

  const keys = new Set([...COMMON_FIELDS, ...t.fields].map((f) => f.key))
  for (const line of [...t.body, ...(t.list ?? [])]) {
    assert.ok(line.trim(), `${t.id}: empty line`)
    const opt = /^\?(\w+)\s+/.exec(line)
    if (opt) assert.ok(keys.has(opt[1]), `${t.id}: optional key ${opt[1]} unknown`)
    for (const m of line.matchAll(/\{\{(\w+)\}\}/g)) {
      assert.ok(keys.has(m[1]), `${t.id}: placeholder {{${m[1]}}} has no field`)
    }
  }

  const values = sampleFor(t)
  assert.deepEqual(validate(t, values), [], `${t.id}: sample should validate`)
  const text = toPlainText(render(t, values))
  assert.ok(!text.includes('{{'), `${t.id}: placeholder left in output`)
  assert.ok(text.includes('Sampel'), `${t.id}: sample text missing`)
  assert.ok(!/\s\.(\s|$)/m.test(text), `${t.id}: empty value left before a period`)
  assert.ok(!/:\s*\.|dengan \.|:\s*$/m.test(text), `${t.id}: dangling label with blank optional field`)
}

// Textbook values: money is grouped and spelled out, date is Indonesian, optional line drops when blank.
const somasi1 = byId('somasi-1')
const withAmount = toPlainText(render(somasi1, sampleFor(somasi1, { jumlah: '1500000' })))
assert.ok(withAmount.includes('Rp 1.500.000 (satu juta lima ratus ribu rupiah)'))
assert.ok(withAmount.includes('paling lambat pada tanggal 25 Desember 2026'))
assert.ok(!toPlainText(render(somasi1, sampleFor(somasi1))).includes('Jumlah yang wajib dibayar'))

// Litigation template keeps the advocate-status checklist line.
const litigasi = byId('surat-kuasa-khusus-litigasi')
assert.ok(toPlainText(render(litigasi, sampleFor(litigasi))).includes('advokat terdaftar sesuai UU Advokat'))

// Engagement (English) renders in English.
const enEng = byId('engagement-letter-en')
assert.ok(toPlainText(render(enEng, sampleFor(enEng))).includes('Scope of work: Sampel scope.'))

console.log('OK')
