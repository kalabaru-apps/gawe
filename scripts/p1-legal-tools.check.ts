/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { parseIso, diffDays, weekday } from '../src/lib/legal/dates.ts'
import { computeDeadline, addMonthsIso } from '../src/lib/legal/deadline.ts'
import { parseNik, parseNpwp } from '../src/lib/legal/nik.ts'
import { meteraiCheck } from '../src/lib/legal/emeterai.ts'
import { sha256Hex, evidenceCsv } from '../src/lib/legal/evidence.ts'
import { csvCell } from '../src/lib/legal/csv.ts'
import { buildChronology } from '../src/lib/legal/chronology.ts'
import { computeInvoice, validHours } from '../src/lib/legal/billable.ts'
import { normalizeName, jaro, jaroWinkler, nameScore, checkConflict } from '../src/lib/legal/conflict.ts'
import { formatStatute } from '../src/lib/legal/statute.ts'
import { estimateProperty } from '../src/lib/legal/property.ts'
import { lateInterest } from '../src/lib/legal/late.ts'
import { buildPrivacyPolicy, PDP_LAW } from '../src/lib/legal/privacy.ts'

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `expected ${a} ~ ${b}`)

// dates
assert.equal(parseIso('2026-02-29'), null)
assert.ok(parseIso('2024-02-29'))
assert.equal(diffDays('2026-03-02', '2026-03-16'), 14)
assert.equal(weekday('2026-03-02'), 1) // Monday
assert.equal(weekday('2026-02-28'), 6) // Saturday

// deadline
const none = []
let d = computeDeadline({ start: '2026-03-02', amount: 14, unit: 'day', mode: 'working', holidays: none })
assert.deepEqual([d.end, d.calendarDays, d.skipped], ['2026-03-20', 18, 4])
d = computeDeadline({ start: '2026-03-02', amount: 14, unit: 'day', mode: 'calendar', holidays: none })
assert.deepEqual([d.end, d.shifted], ['2026-03-16', false])
d = computeDeadline({ start: '2026-08-10', amount: 7, unit: 'day', mode: 'calendar', holidays: ['2026-08-17'] })
assert.deepEqual([d.rawEnd, d.end, d.shifted], ['2026-08-17', '2026-08-18', true])
d = computeDeadline({ start: '2026-01-31', amount: 1, unit: 'month', mode: 'calendar', holidays: none })
assert.deepEqual([d.rawEnd, d.end, d.shifted], ['2026-02-28', '2026-03-02', true])
assert.equal(addMonthsIso('2024-01-31', 1), '2024-02-29')
assert.deepEqual(computeDeadline({ start: 'x', amount: 1, unit: 'day', mode: 'calendar', holidays: none }), { ok: false, error: 'bad-date' })
assert.deepEqual(computeDeadline({ start: '2026-03-02', amount: 0, unit: 'day', mode: 'calendar', holidays: none }), { ok: false, error: 'bad-amount' })

// NIK / NPWP (year pivot fixed at 2026)
let n = parseNik('3171020505900001', 2026)
assert.deepEqual([n.ok, n.regencyCode, n.districtCode, n.birthDate, n.gender, n.serial], [true, '3171', '317102', '1990-05-05', 'male', '0001'])
n = parseNik('3171024505900002', 2026)
assert.deepEqual([n.gender, n.birthDate], ['female', '1990-05-05'])
assert.deepEqual(parseNik('3171023205900001', 2026), { ok: false, error: 'day' })
assert.deepEqual(parseNik('3171020513900001', 2026), { ok: false, error: 'month' })
assert.deepEqual(parseNik('3171023002900001', 2026), { ok: false, error: 'date' })
assert.deepEqual(parseNik('3171020505900000', 2026), { ok: false, error: 'serial' })
assert.deepEqual(parseNik('123', 2026), { ok: false, error: 'length' })
assert.deepEqual(parseNpwp('12.345.678.9-012.345'), { ok: true, kind: 'npwp15', formatted: '12.345.678.9-012.345' })
assert.deepEqual(parseNpwp('1234567890123456').kind, 'nik16')
assert.deepEqual(parseNpwp('12345'), { ok: false, error: 'length' })

// e-Meterai (threshold 5,000,000, fee 10,000)
const rule = { threshold: 5000000, fee: 10000 }
assert.deepEqual(meteraiCheck(5000000, true, rule), { ok: true, needed: false, fee: 0, reason: 'at-or-below' })
assert.deepEqual(meteraiCheck(5000001, true, rule), { ok: true, needed: true, fee: 10000, reason: 'above' })
assert.equal(meteraiCheck(9e9, false, rule).needed, false)
assert.equal(meteraiCheck(-1, true, rule).ok, false)

// CSV escaping and SHA-256 (FIPS 180 vector for "abc")
assert.equal(csvCell('a,b'), '"a,b"')
assert.equal(csvCell('say "hi"'), '"say ""hi"""')
assert.equal(csvCell('=1+2'), "'=1+2")
assert.equal(await sha256Hex(new TextEncoder().encode('abc').buffer), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
assert.ok(evidenceCsv([{ no: 1, fileName: 'a.pdf', size: 3, sha256: 'x', description: 'd', source: 's', date: '2026-01-01', custodian: 'c', note: '' }]).startsWith('no,file,size_bytes'))

// chronology
const c = buildChronology([
  { id: 'b', date: '2026-03-05', title: 'B', source: '', note: '' },
  { id: 'a', date: '2026-01-10', title: 'A', source: '', note: '' },
  { id: 'c', date: 'bad', title: 'C', source: '', note: '' },
])
assert.deepEqual(c.rows.map((r) => [r.title, r.gap]), [['A', null], ['B', 54]])
assert.equal(c.invalid.length, 1)

// billable hours: 1.5 h + 2 h at 1,000,000/h, PPN 11%
assert.equal(validHours(0.1), true)
assert.equal(validHours(0.25), false)
assert.equal(validHours(24.1), false)
const inv = computeInvoice([{ date: '2026-12-01', description: 'x', hours: 1.5 }, { date: '2026-12-02', description: 'y', hours: 2 }], 1000000, true, 11)
assert.deepEqual([inv.hours, inv.subtotal, inv.ppn, inv.total], [3.5, 3500000, 385000, 3885000])
assert.equal(computeInvoice([{ date: '2026-12-01', description: 'x', hours: 0.25 }], 1, false, 11).error, 'hours')
assert.equal(computeInvoice([], 1, false, 11).error, 'empty')
assert.equal(computeInvoice([{ date: '2026-12-01', description: 'x', hours: 1 }], -1, false, 11).error, 'rate')

// conflict: textbook Jaro and Jaro-Winkler values
near(jaro('martha', 'marhta'), 0.9444, 1e-4)
near(jaroWinkler('martha', 'marhta'), 0.9611, 1e-4)
near(jaro('dwayne', 'duane'), 0.8222, 1e-4)
near(jaroWinkler('dwayne', 'duane'), 0.84, 1e-3)
assert.equal(normalizeName('PT Maju Jaya Abadi'), 'maju jaya abadi')
assert.equal(normalizeName('CV. Sinar-Mentari, Tbk'), 'sinar mentari')
assert.equal(nameScore('PT Sinar Mentari', 'CV Sinar Mentari'), 1)
const hits = checkConflict('Budi Santosa', ['Siti Rahayu', 'Budi Santoso', 'Koperasi Tani Makmur'])
assert.equal(hits[0].name, 'Budi Santoso')
assert.ok(hits[0].score > 0.9 && hits[0].flagged)
assert.equal(hits[hits.length - 1].flagged, false)

// statute citation
const s = formatStatute({ type: 'UU', number: '27', year: '2022', title: 'Pelindungan Data Pribadi', pasal: '5', ayat: '2', huruf: 'a' })
assert.equal(s.full, 'Pasal 5 ayat (2) huruf a Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi')
assert.equal(s.short, 'Pasal 5 ayat (2) huruf a UU No. 27 Tahun 2022')
assert.equal(formatStatute({ type: '', number: '1', year: '2020', title: 'x', pasal: '', ayat: '', huruf: '' }).error, 'type')

// property: price 1 bn, NJOP 600 m, NPOPTKP 80 m, BPHTB 5%, PPh 2.5%
const p = estimateProperty({ price: 1e9, njop: 6e8, npoptkp: 8e7, bphtbPct: 5, pphPct: 2.5, notary: 0 })
assert.deepEqual([p.basis, p.bphtb, p.pph], [1e9, 46000000, 25000000])
assert.equal(estimateProperty({ price: 1e9, njop: 0, npoptkp: 0, bphtbPct: 6, pphPct: 2.5, notary: 0 }).error, 'pct')

// late payment
assert.equal(lateInterest({ principal: 1e6, due: '2025-01-01', paid: '2027-01-01', ratePct: 12, mode: 'compound', basis: 365 }).interest, 254400)
const l = lateInterest({ principal: 1e7, due: '2026-01-31', paid: '2026-03-15', ratePct: 12, mode: 'simple', basis: 365 })
assert.deepEqual([l.days, l.interest], [43, 141370])
assert.equal(lateInterest({ principal: 1e6, due: '2026-01-01', paid: '2026-01-31', ratePct: 12, mode: 'simple', basis: 360 }).interest, 10000)
assert.equal(lateInterest({ principal: 1e6, due: '2026-02-01', paid: '2026-01-01', ratePct: 12, mode: 'simple', basis: 365 }).late, false)
assert.equal(lateInterest({ principal: 1e6, due: '2026-01-01', paid: '2026-02-01', ratePct: NaN, mode: 'simple', basis: 365 }).error, 'rate')

// privacy draft
const pol = buildPrivacyPolicy({ company: 'PT Contoh', contact: 'a@b.id', address: 'Jakarta', dataTypes: ['Email'], specific: false, purposes: ['Layanan'], retention: '5 tahun', processors: 'Hosting', jurisdiction: 'Jakarta' })
assert.ok(pol.includes(PDP_LAW))
assert.ok(!pol.includes('{{'))

console.log('OK')
