/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { csvCell, parseCsv } from '../src/lib/marketing/csv.ts'
import { monthGrid, isValidIsoDate, nextDay, escapeIcs, foldLine, toIcs, toCsv } from '../src/lib/marketing/calendar.ts'
import { analyzeCaption, hashtags } from '../src/lib/marketing/captions.ts'
import { escapeHtml, safeUrl, buildLinkBioHtml } from '../src/lib/marketing/linkbio.ts'
import { analyzeSerp } from '../src/lib/marketing/serp.ts'
import { checkText, ordered, analyzeAd } from '../src/lib/marketing/adcopy.ts'
import { computeMetrics } from '../src/lib/marketing/metrics.ts'
import { checkSubject, checkHtmlSize } from '../src/lib/marketing/email.ts'
import { CODE_CHARSET, randomInt, makeCodes } from '../src/lib/marketing/promo.ts'
import { normalizeIdPhone, fillTemplate, waLink, readContacts, buildBroadcast, broadcastCsv } from '../src/lib/marketing/wa.ts'
import { qrModules } from '../src/lib/marketing/qr.ts'

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `expected ${b}, got ${a}`)

// CSV
assert.equal(csvCell('a,b'), '"a,b"')
assert.equal(csvCell('=1+1'), "'=1+1")
assert.equal(csvCell('say "hi"'), '"say ""hi"""')
assert.deepEqual(parseCsv('nama,hp\nBudi,0812\n'), [['nama', 'hp'], ['Budi', '0812']])
assert.deepEqual(parseCsv('a;b\n"x;y";2'), [['a', 'b'], ['x;y', '2']])

// Calendar: Monday-first, 2024-01-01 is a Monday, 2000-01-01 a Saturday
assert.equal(monthGrid(2024, 1)[0][0], '2024-01-01')
assert.equal(monthGrid(2000, 1)[0][5], '2000-01-01')
const feb24 = monthGrid(2024, 2)
assert.equal(feb24.flat().filter(Boolean).length, 29)
assert.equal(feb24.length, 5)
assert.equal(isValidIsoDate('2023-02-29'), false)
assert.equal(isValidIsoDate('2024-02-29'), true)
assert.equal(nextDay('2024-02-28'), '2024-02-29')
assert.equal(nextDay('2024-12-31'), '2025-01-01')
assert.equal(escapeIcs('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne')
const folded = foldLine('a'.repeat(100)).split('\r\n ')
assert.equal(folded[0].length, 75)
assert.equal(folded[1].length, 25)
const ics = toIcs([{ id: 'p1', date: '2024-01-05', platform: 'instagram', status: 'draft', caption: 'Promo, diskon 10%' }])
assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'))
assert.ok(ics.includes('DTSTART;VALUE=DATE:20240105'))
assert.ok(ics.includes('DTEND;VALUE=DATE:20240106'))
assert.ok(ics.includes('SUMMARY:[instagram] Promo\\, diskon 10%'))
assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
assert.equal(toIcs([{ id: 'p2', date: '2024-02-30', platform: 'x', status: 'idea', caption: 'x' }]).includes('BEGIN:VEVENT'), false)
assert.equal(toCsv([]).split('\r\n')[0], 'date,platform,status,caption')

// Captions
const cap = analyzeCaption('Halo #promo #diskon', 'x')
assert.equal(cap.tags, 2)
assert.equal(cap.chars, 19)
assert.equal(cap.over, false)
assert.equal(analyzeCaption('a'.repeat(281), 'x').over, true)
assert.equal(analyzeCaption('a'.repeat(281), 'x').left, -1)
assert.equal(analyzeCaption('😀😀😀', 'x').chars, 3)
const igLong = analyzeCaption('a'.repeat(130), 'instagram')
assert.equal(igLong.truncated, true)
assert.equal(igLong.visible.length, 125)
assert.equal(analyzeCaption(Array(31).fill('#a').join(' '), 'instagram').tagOver, true)
assert.equal(hashtags('C# dan #Gawe_2026').length, 1)

// Link-in-bio
assert.equal(escapeHtml(`<a href="x">&'`), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;')
assert.equal(safeUrl('javascript:alert(1)'), null)
assert.equal(safeUrl('example.com'), 'https://example.com/')
assert.equal(safeUrl('mailto:a@b.co'), 'mailto:a@b.co')
assert.equal(safeUrl('   '), null)
const bio = buildLinkBioHtml({ name: '<b>Budi</b>', bio: 'Halo\n<i>x</i>', links: [{ label: 'Web', url: 'example.com' }, { label: 'Bad', url: 'javascript:x' }] })
assert.ok(bio.includes('&lt;b&gt;Budi&lt;/b&gt;'))
assert.ok(bio.includes('href="https://example.com/"'))
assert.equal(bio.includes('javascript'), false)
assert.equal(/<script|<link|<img|src=/.test(bio), false)
assert.equal((bio.match(/<a class="btn"/g) ?? []).length, 1)

// SERP
const s1 = analyzeSerp('Gratis ongkir hari ini', 'Belanja mudah', 450)
assert.ok(s1.powerWords.includes('gratis') && s1.powerWords.includes('mudah'))
assert.equal(s1.titleOk, true)
assert.equal(s1.titlePxLeft, 150)
assert.equal(s1.descOk, true)
assert.equal(analyzeSerp('x', '', 650).titleOk, false)
assert.equal(analyzeSerp('x', '', 650).descOk, false)
assert.equal(analyzeSerp('Cara', 'a'.repeat(161), 100).descOk, false)
assert.equal(analyzeSerp('renewal', '', 100).powerWords.includes('new'), false)

// Ad copy
assert.equal(checkText('a'.repeat(31), 30).over, true)
assert.equal(checkText('a'.repeat(31), 30).left, -1)
assert.equal(ordered(15, 3), 2730)
assert.equal(ordered(4, 2), 12)
const ad = analyzeAd(['h1', 'h2', 'h3'], ['d1', 'd2'])
assert.equal(ad.orderings, 12)
assert.equal(ad.hCountOk, true)
assert.equal(ad.dCountOk, true)
assert.equal(analyzeAd(['h'], ['d']).hCountOk, false)
assert.equal(analyzeAd(['h'], ['d']).orderings, 1)

// Metrics (textbook: CTR 2%, CPC 5, CPM 100, CPA 50, ROAS 4, LTV 500, LTV:CAC 5)
const m = computeMetrics({ impressions: 10000, clicks: 200, cost: 1000, conversions: 20, revenue: 4000, newCustomers: 10, arpc: 100, grossMarginPct: 50, churnPct: 10, funnel: [1000, 200, 20] })
near(m.ctr, 2); near(m.cpc, 5); near(m.cpm, 100); near(m.cpa, 50); near(m.roas, 4)
near(m.cac, 100); near(m.ltv, 500); near(m.ltvCac, 5)
near(m.funnelSteps[0], 20); near(m.funnelSteps[1], 10); near(m.funnelOverall, 2)
near(computeMetrics({ impressions: 1, clicks: 1, cost: 1, conversions: 1, revenue: 1, newCustomers: 1, arpc: 1, grossMarginPct: 40, churnPct: 0, funnel: [] }).breakEvenRoas, 2.5)
assert.equal(computeMetrics({ impressions: 0, clicks: 5, cost: 1, conversions: 0, revenue: 1, newCustomers: 0, arpc: 1, grossMarginPct: 40, churnPct: 0, funnel: [] }).ctr, null)

// Email
assert.ok(checkSubject('Promo gratis hari ini').hits.includes('gratis'))
assert.equal(checkSubject('freelance designer').hits.includes('free'), false)
assert.equal(checkSubject('x'.repeat(41)).visibleOk, false)
assert.equal(checkSubject('x'.repeat(40)).visibleOk, true)
assert.equal(checkHtmlSize('a'.repeat(102 * 1024)).clipped, false)
assert.equal(checkHtmlSize('a'.repeat(102 * 1024 + 1)).clipped, true)

// Promo codes: rejection sampling, excluded look-alikes, uniqueness
assert.equal(CODE_CHARSET.length, 31) // not a power of two, so rejection sampling matters
assert.equal(/[01OIL]/.test(CODE_CHARSET), false)
const vals = [0xffffffff, 7]
assert.equal(randomInt(10, (a) => { a[0] = vals.shift() }), 7)
let k = 0
const det = makeCodes({ count: 5, prefix: 'sale', length: 8, fill: (a) => { a[0] = (k++ * 2654435761) % 4294967296 } })
assert.equal(det.complete, true)
assert.equal(new Set(det.codes).size, 5)
for (const c of det.codes) assert.match(c, /^SALE-[A-HJKM-NP-Z2-9]{8}$/)

// WhatsApp
assert.deepEqual(normalizeIdPhone('08123456789'), { ok: true, value: '628123456789' })
assert.deepEqual(normalizeIdPhone('+62 812-3456-789'), { ok: true, value: '628123456789' })
assert.deepEqual(normalizeIdPhone('812 3456 789'), { ok: true, value: '628123456789' })
assert.deepEqual(normalizeIdPhone('+60 12 345 6789'), { ok: false, error: 'prefix' })
assert.deepEqual(normalizeIdPhone('0812'), { ok: false, error: 'length' })
assert.deepEqual(normalizeIdPhone('  '), { ok: false, error: 'empty' })
assert.equal(fillTemplate('Halo {{nama}}!', 'Budi'), 'Halo Budi!')
assert.equal(waLink('628123456789', 'Halo Budi & teman'), 'https://wa.me/628123456789?text=Halo%20Budi%20%26%20teman')
const contacts = readContacts('Nama,HP\nBudi,0812 3456 789\n"Siti, A",08213\nRudi,12345\nAni,08213000000')
assert.deepEqual(contacts[0], { name: 'Budi', raw: '0812 3456 789' })
assert.deepEqual(contacts[1], { name: 'Siti, A', raw: '08213' })
const rows = buildBroadcast(contacts, 'Halo {{nama}}', new Set(['628213000000']))
assert.equal(rows[0].status, 'ok')
assert.equal(rows[1].status, 'invalid')
assert.equal(rows[2].status, 'invalid')
assert.equal(rows[3].status, 'optout')
assert.equal(broadcastCsv(rows).split('\r\n')[0], 'name,phone,status,link')

// QR: HELLO WORLD fits version 1 (21 modules) at level M
assert.equal(qrModules('HELLO WORLD').length, 21)

console.log('OK')
