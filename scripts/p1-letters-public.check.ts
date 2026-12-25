/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { PUBLIC_LETTERS } from '../src/lib/letters/templates/public.ts'
import { COMMON_FIELDS, render, validate } from '../src/lib/letters/engine.ts'

assert.equal(PUBLIC_LETTERS.length, 20, 'expected 20 public letter templates')

const ids = new Set()
for (const t of PUBLIC_LETTERS) {
  assert.ok(!ids.has(t.id), `duplicate id ${t.id}`)
  ids.add(t.id)
  assert.match(t.id, /^[a-z0-9-]+$/, `bad id ${t.id}`)
  assert.ok(t.title.trim() && t.titleId.trim(), `missing title ${t.id}`)
  assert.ok(t.summary.trim() && t.summaryId.trim(), `missing summary ${t.id}`)
  assert.ok(t.body.length >= 2 && t.body.length <= 7, `body paragraph count ${t.id}`)
  assert.equal(t.status, 'draft', `status must be draft ${t.id}`)
  assert.ok(t.sources.length >= 1, `sources ${t.id}`)
  assert.ok(['public', 'office', 'school', 'legal', 'english'].includes(t.audience), `audience ${t.id}`)
  assert.equal(t.lang, t.audience === 'english' ? 'en' : 'id', `lang vs audience ${t.id}`)

  const keys = new Set([...COMMON_FIELDS, ...t.fields].map((f) => f.key))
  const lines = [...t.body, ...(t.list ?? [])]
  for (const line of lines) {
    // optional marker only at line start, never mid-line
    assert.ok(!/\s\?\w+\s/.test(line), `inline ?key in ${t.id}: ${line}`)
    for (const m of line.matchAll(/\{\{(\w+)\}\}/g)) {
      assert.ok(keys.has(m[1]), `unknown placeholder {{${m[1]}}} in ${t.id}`)
    }
    const opt = /^\?(\w+)\s/.exec(line)
    if (opt) assert.ok(keys.has(opt[1]), `unknown optional key ${opt[1]} in ${t.id}`)
  }

  // sample values: every required field filled
  const sample = {}
  for (const f of [...COMMON_FIELDS, ...t.fields]) {
    if (f.type === 'date') sample[f.key] = '2026-12-25'
    else if (f.type === 'money') sample[f.key] = '1500000'
    else if (f.type === 'number') sample[f.key] = '3'
    else if (f.type === 'choice') sample[f.key] = f.options?.[0]?.value ?? ''
    else sample[f.key] = `Contoh ${f.key}`
  }
  sample.kota = 'Jakarta'
  sample.nomor = ''
  sample.kepada = 'Yth. Kepala Kantor\nJakarta'
  assert.deepEqual(validate(t, sample), [], `sample should validate ${t.id}`)
  const out = render(t, sample)
  const text = [out.subject, ...out.paragraphs, ...out.list].join('\n')
  assert.ok(!text.includes('{{'), `placeholder left in ${t.id}`)
  assert.ok(!/\?\w+ /.test(text), `optional marker left in ${t.id}`)
  assert.ok(out.paragraphs.length >= 2, `rendered paragraphs ${t.id}`)
}

// optional line dropped when empty
const lamaran = PUBLIC_LETTERS.find((t) => t.id === 'lamaran-kerja')
const base = { kota: 'Jakarta', tanggal: '2026-12-25', perihal: 'Lamaran', kepada: 'HRD', nama_pengirim: 'Ana', posisi: 'Analis', pengalaman: 'Dua tahun', pendidikan: 'S1' }
const withoutSumber = render(lamaran, { ...base, sumber: '' })
assert.ok(!withoutSumber.paragraphs.join(' ').includes('Informasi lowongan'))
const withSumber = render(lamaran, { ...base, sumber: 'LinkedIn' })
assert.ok(withSumber.paragraphs.join(' ').includes('Informasi lowongan ini saya peroleh dari LinkedIn'))

// money placeholder shows words
const pengaduan = PUBLIC_LETTERS.find((t) => t.id === 'pengaduan-konsumen')
const pr = render(pengaduan, { kota: 'Jakarta', tanggal: '2026-12-25', perihal: 'Keluhan', kepada: 'Toko', nama_pengirim: 'Ana', produk: 'Sepatu', masalah: 'Rusak', tuntutan: 'Ganti', nilai: '250000' })
assert.ok(pr.paragraphs.join(' ').includes('Rp 250.000 (dua ratus lima puluh ribu rupiah)'))

// English letters
const en = PUBLIC_LETTERS.filter((t) => t.lang === 'en')
assert.equal(en.length, 3)
const enRes = render(en.find((t) => t.id === 'en-resignation-letter'), { kota: 'London', tanggal: '2026-12-25', perihal: 'Resignation', kepada: 'Manager', nama_pengirim: 'Ana', last_day: '2027-01-31' })
assert.ok(enRes.paragraphs.join(' ').includes('January 31, 2027'))

console.log('OK')
