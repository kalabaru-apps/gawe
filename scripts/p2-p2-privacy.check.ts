/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { luhn, ibanValid, detect, maskValue, pseudonym, scrub, phoneKind } from '../src/lib/privacy/pii.ts'
import { sha256Hex } from '../src/lib/privacy/hash.ts'
import { sizeGroups, hashGroups, toCsv, csvCell, reclaimable } from '../src/lib/privacy/dupes.ts'
import { penWidth, trimBounds, stampSvg, escapeXml } from '../src/lib/image/signature.ts'
import { mmToPt, mmToPx, layoutSheet, sheetPdf, coverCrop, effectiveDpi } from '../src/lib/image/idsheet.ts'
import { parseNik } from '../src/lib/legal/nik.ts'

const YEAR = 2026
const near = (a, b, eps = 0.05) => assert.ok(Math.abs(a - b) <= eps, `expected ${b}, got ${a}`)

async function main() {
  // Luhn and IBAN
  assert.equal(luhn('4539148803436467'), true)
  assert.equal(luhn('4539148803436468'), false)
  assert.equal(ibanValid('GB82WEST12345698765432'), true)
  assert.equal(ibanValid('GB82WEST12345698765433'), false)

  // NIK structure: 31 71 01 | 01 01 01 | 0001 => province 31, regency 3171, district 317101, male, born 2001-01-01
  const nik = parseNik('3171010101010001', YEAR)
  assert.equal(nik.ok, true)
  assert.equal(nik.provinceCode, '31')
  assert.equal(nik.regencyCode, '3171')
  assert.equal(nik.districtCode, '317101')
  assert.equal(nik.birthDate, '2001-01-01')
  assert.equal(nik.gender, 'male')
  // Female: day field 41 => day 1. Invalid day 99 is not detected as NIK.
  assert.equal(parseNik('3171016101010001', YEAR).gender, 'female')
  // Over-redacting is the safe side: a Luhn-valid 16-digit string is reported as card, never as NIK.
  assert.ok(!detect('NIK 3171019913010001 ok', YEAR).some((h) => h.kind === 'nik'))

  // Detection kinds
  assert.deepEqual(detect('NIK 3171010101010001', YEAR).map((h) => h.kind), ['nik'])
  assert.deepEqual(detect('kartu 4539 1488 0343 6467 ok', YEAR).map((h) => h.kind), ['card'])
  assert.deepEqual(detect('ip 192.168.1.10 ok', YEAR).map((h) => h.kind), ['ipv4'])
  assert.deepEqual(detect('GB82 WEST 1234 5698 7654 32 end', YEAR).map((h) => h.kind), ['iban'])
  assert.deepEqual(detect('NPWP 01.234.567.8-901.000 kantor', YEAR).map((h) => h.kind), ['npwp'])
  // 15-digit runs are IMEI candidates, not CARD, even when Luhn valid (490154203237518 is Luhn valid).
  assert.equal(luhn('490154203237518'), true)
  assert.deepEqual(detect('imei 490154203237518 saja', YEAR), [])
  // Card length bounds with Luhn-valid numbers: 13 and 19 digits are CARD, 12 and 20 are not.
  assert.deepEqual(detect('kartu 4222222222222 ok', YEAR).map((h) => h.kind), ['card'])
  assert.deepEqual(detect('kartu 4539000000000000003 ok', YEAR).map((h) => h.kind), ['card'])
  assert.deepEqual(detect('kartu 453900000002 ok', YEAR), [])
  assert.deepEqual(detect('kartu 45390000000000000002 ok', YEAR), [])
  // A Luhn-valid 16-digit NIK is NIK, never CARD. 3171010101010003 is a valid NIK and Luhn valid.
  assert.equal(luhn('3171010101010003'), true)
  assert.deepEqual(detect('NIK 3171010101010003 ok', YEAR).map((h) => h.kind), ['nik'])
  // Luhn-valid 16-digit card that is not a valid NIK stays CARD.
  assert.deepEqual(detect('kartu 4539148803436467 ok', YEAR).map((h) => h.kind), ['card'])
  assert.equal(phoneKind('6281234567890', true), 'phone-id')
  assert.equal(phoneKind('08123456789', false), 'phone-id')
  assert.equal(phoneKind('14155550123', true), 'phone-intl')
  assert.equal(phoneKind('14155550123', false), null)
  const ph = detect('+62 812-3456-7890', YEAR)
  assert.equal(ph[0].kind, 'phone-id')
  assert.equal(ph[0].original.replace(/\D/g, ''), '6281234567890')

  // Overlap: email with digits is one email, not email + phone
  assert.deepEqual(detect('mail 0812345678901@x.co.id', YEAR).map((h) => h.kind), ['email'])

  // Redact
  const r = await scrub('Hubungi budi@contoh.co.id atau 0812-3456-7890.', { mode: 'redact', salt: 's', todayYear: YEAR })
  assert.equal(r.out, 'Hubungi [EMAIL] atau [PHONE].')
  assert.deepEqual(r.counts, { email: 1, 'phone-id': 1 })

  // Mask keeps last 4 digits
  assert.equal(maskValue('card', '4539 1488 0343 6467'), '**** **** **** 6467')
  assert.equal(maskValue('email', 'budi@contoh.co.id'), 'b***@contoh.co.id')

  // Pseudonym: stable for same salt, changes with salt, same token for same value in one text
  const p1 = await pseudonym('email', 'budi@contoh.co.id', 'salt-A')
  assert.equal(p1, await pseudonym('email', 'budi@contoh.co.id', 'salt-A'))
  assert.notEqual(p1, await pseudonym('email', 'budi@contoh.co.id', 'salt-B'))
  const ps = await scrub('a@b.co dan a@b.co', { mode: 'pseudonymize', salt: 'salt-A', todayYear: YEAR })
  assert.equal(ps.hits[0].replacement, ps.hits[1].replacement)
  assert.match(ps.out, /^EMAIL-[0-9A-F]{8} dan EMAIL-[0-9A-F]{8}$/)

  // SHA-256 textbook value
  assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')

  // Duplicates
  const files = [
    { name: 'a.pdf', size: 10, hash: 'h1' }, { name: 'b.pdf', size: 10, hash: 'h1' },
    { name: 'c.pdf', size: 10, hash: 'h2' }, { name: 'd.pdf', size: 7, hash: 'h3' },
  ]
  assert.equal(sizeGroups(files).length, 1)
  assert.equal(sizeGroups(files)[0].length, 3)
  assert.deepEqual(hashGroups(files.slice(0, 3)).map((g) => g.map((f) => f.name)), [['a.pdf', 'b.pdf']])
  assert.equal(reclaimable([{ size: 10, count: 3 }]), 20)
  assert.equal(csvCell('a,"b"'), '"a,""b"""')
  assert.equal(toCsv([['x', 1]]), 'x,1\r\n')

  // Signature helpers
  assert.equal(penWidth(4, 0.5, 'pen'), 4)
  assert.equal(penWidth(4, 1, 'pen'), 6)
  assert.equal(penWidth(4, 0.9, 'mouse'), 4)
  const data = new Uint8ClampedArray(4 * 4 * 3)
  data[(2 * 4 + 1) * 4 + 3] = 255
  assert.deepEqual(trimBounds(data, 4, 3, 0), { x: 1, y: 2, w: 1, h: 1 })
  // pad 1 around (1,2) in a 4x3 canvas: x 0..2, y 1..2 (clamped at bottom row)
  assert.deepEqual(trimBounds(data, 4, 3, 1), { x: 0, y: 1, w: 3, h: 2 })
  assert.equal(trimBounds(new Uint8ClampedArray(48), 4, 3), null)
  assert.equal(escapeXml('A & <B>'), 'A &amp; &lt;B&gt;')
  const svg = stampSvg({ company: 'PT <Maju> & Co', date: '2026-12-25', color: 'red' })
  assert.ok(svg.includes('PT &lt;Maju&gt; &amp; Co'))
  assert.ok(svg.includes('#1d3b8b'), 'bad colour falls back to default ink')

  // ID sheet: 85.6 mm = 242.6 pt, 300 dpi px
  near(mmToPt(85.6), 242.6)
  near(mmToPt(210), 595.28, 0.01)
  assert.equal(mmToPx(85.6, 300), 1011)
  const card = { w: 85.6, h: 54 }
  const four = layoutSheet([card, card, card, card])
  assert.equal(four.placed.length, 4)
  assert.equal(four.overflow, 0)
  assert.deepEqual([four.placed[0].x, four.placed[0].y], [10, 10])
  assert.deepEqual([four.placed[2].x, four.placed[2].y], [10, 70])
  const ten = layoutSheet(Array(10).fill(card))
  assert.equal(ten.placed.length, 8)
  assert.equal(ten.overflow, 2)
  // Cover crop into a card (85.6:54): wide 2:1 photo crops width, keeps full height
  const wide = coverCrop(400, 200, 85.6, 54)
  near(wide.sw, 200 * 85.6 / 54, 1e-9)
  near(wide.sx, (400 - wide.sw) / 2, 1e-9)
  assert.deepEqual([wide.sy, wide.sh], [0, 200])
  // 1.5:1 photo is narrower than the card ratio: crops height, keeps full width
  const tall = coverCrop(300, 200, 85.6, 54)
  assert.deepEqual([tall.sx, tall.sw], [0, 300])
  near(tall.sh, 300 * 54 / 85.6, 1e-9)
  near(effectiveDpi(1011, 85.6), 300, 0.5)
  const pngOnePx = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))
  const pdfBytes = await sheetPdf(pngOnePx, 'check')
  assert.equal(new TextDecoder().decode(pdfBytes.slice(0, 4)), '%PDF')
  const doc = await PDFDocument.load(pdfBytes)
  near(doc.getPage(0).getWidth(), 595.28, 0.01)
  near(doc.getPage(0).getHeight(), 841.89, 0.01)
}

main().then(() => console.log('OK'), (e) => { console.error(e); process.exit(1) })
