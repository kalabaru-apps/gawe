/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { gregToJdn, jdnToGreg, weekday, parseIso } from '../src/lib/time/jdn.ts'
import { countWorkingDays, holidaysToIcs, holidaysInYear } from '../src/lib/time/holidays.ts'
import { prayerTimes, qiblaBearing, fmtMinutes, KEMENAG } from '../src/lib/time/prayer.ts'
import { hijriToJdn, jdnToHijri, hijriToGreg } from '../src/lib/time/hijri.ts'
import { wetonOf } from '../src/lib/time/weton.ts'
import { numberToWordsEn } from '../src/lib/time/words-en.ts'
import { terbilang, rupiahWords } from '../src/lib/letters/terbilang.ts'

// --- Julian day and weekdays ---
assert.equal(gregToJdn(1945, 8, 17), 2431685) // textbook JDN for 17 Aug 1945
assert.equal(weekday(gregToJdn(1945, 8, 17)), 5) // Friday
assert.equal(weekday(gregToJdn(2026, 8, 17)), 1) // Monday (Aug 17 2026)
assert.deepEqual(jdnToGreg(2431685), { y: 1945, m: 8, d: 17 })
assert.equal(parseIso('2026-02-30'), null)
assert.equal(parseIso('2026-02-28') !== null, true)

// --- Holidays and working days ---
const HOL26 = ['2026-08-17']
assert.deepEqual(countWorkingDays('2026-08-14', '2026-08-18', HOL26), { totalDays: 5, weekends: 2, holidays: 1, workingDays: 2 })
assert.equal(countWorkingDays('2026-08-10', '2026-08-21', HOL26).workingDays, 9)
assert.equal(countWorkingDays('2026-08-10', '2026-08-10', []).workingDays, 1)
assert.throws(() => countWorkingDays('2026-08-18', '2026-08-14', HOL26), RangeError)
assert.equal(holidaysInYear([{ date: '2026-08-17', name: 'x', nameId: 'y' }, { date: '2027-08-17', name: 'x', nameId: 'y' }], '2026').length, 1)
const ics = holidaysToIcs([{ date: '2026-08-17', name: 'Independence Day', nameId: 'Hari Kemerdekaan' }], '20260101T000000Z')
assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'))
assert.ok(ics.includes('DTSTART;VALUE=DATE:20260817\r\n'))
assert.ok(ics.includes('DTEND;VALUE=DATE:20260818\r\n'))
assert.ok(ics.includes('SUMMARY:Hari Kemerdekaan (Independence Day)\r\n'))
assert.ok(ics.endsWith('END:VCALENDAR\r\n'))

// --- Qibla: Jakarta 295.15 degrees (295 09'), cross-checked with the great-circle initial bearing.
// The brief's "about 294" is wrong; 294 would be a different city's bearing.
const qJkt = qiblaBearing(-6.2088, 106.8456)
assert.ok(Math.abs(qJkt - 295.15) < 0.05, `qibla Jakarta ${qJkt}`)

// --- Prayer times: Jakarta, fixed date ---
const jkt = { lat: -6.2088, lng: 106.8456, tz: 7, fajrAngle: KEMENAG.fajrAngle, ishaAngle: KEMENAG.ishaAngle, asrShadow: 1 }
const pt = prayerTimes(2026, 12, 25, jkt)
for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) assert.notEqual(pt[k], null, k)
assert.ok(pt.fajr < pt.dhuhr && pt.dhuhr < pt.asr && pt.asr < pt.maghrib && pt.maghrib < pt.isha, fmtMinutes(pt.fajr) + ' ' + fmtMinutes(pt.dhuhr))
assert.ok(pt.dhuhr >= 11 * 60 + 45 && pt.dhuhr <= 12 * 60 + 15, `dhuhr ${fmtMinutes(pt.dhuhr)}`) // Jakarta solar noon near 11:58 WIB
assert.ok(pt.sunrise < pt.dhuhr && pt.maghrib - pt.dhuhr > 5 * 60, 'sunrise before noon, maghrib well after noon')
assert.equal(fmtMinutes(pt.dhuhr).length, 5)
assert.equal(fmtMinutes(null), '—')
// High latitude: no Fajr/Isha angle reached at 60N in June with -18 degrees
const hl = prayerTimes(2026, 6, 21, { lat: 60, lng: 10, tz: 1, fajrAngle: 18, ishaAngle: 18, asrShadow: 1 })
assert.equal(hl.isha, null)

// --- Hijri ---
assert.equal(hijriToJdn(1, 1, 1), 1948440) // 1 Muharram 1 AH, Julian 16 Jul 622 (hand-computed)
assert.equal(hijriToJdn(1446, 1, 1), 2460500) // 1948440 + 512060 days (hand-computed)
assert.deepEqual(jdnToHijri(2460500), { y: 1446, m: 1, d: 1 })
assert.deepEqual(jdnToHijri(hijriToJdn(1364, 9, 1)), { y: 1364, m: 9, d: 1 }) // Ramadan 1364
for (const jd of [2431685, 2451545, 2460500, 2461000]) {
  const h = jdnToHijri(jd)
  assert.equal(hijriToJdn(h.y, h.m, h.d), jd)
}
// 1 Muharram 1446 tabular maps to 8 July 2024 (JDN 2460500, hand-computed). Official sighting dates can differ by a day.
assert.deepEqual(hijriToGreg({ y: 1446, m: 1, d: 1 }), { y: 2024, m: 7, d: 8 })

// --- Weton ---
assert.deepEqual(
  (({ day, pasaran, neptu }) => ({ day, pasaran, neptu }))(wetonOf(gregToJdn(1945, 8, 17))),
  { day: 'Jumat', pasaran: 'Legi', neptu: 11 },
)

// --- Terbilang and English words ---
assert.equal(terbilang(1500000), 'satu juta lima ratus ribu')
assert.equal(rupiahWords(1500000), 'satu juta lima ratus ribu rupiah')
assert.equal(numberToWordsEn(0), 'zero')
assert.equal(numberToWordsEn(21), 'twenty-one')
assert.equal(numberToWordsEn(1234), 'one thousand two hundred thirty-four')
assert.equal(numberToWordsEn(1000000), 'one million')
assert.equal(numberToWordsEn(1000001), 'one million one')
assert.equal(numberToWordsEn(2000000000), 'two billion')
assert.throws(() => numberToWordsEn(-1), RangeError)
assert.throws(() => numberToWordsEn(1e15), RangeError)

console.log('OK')
