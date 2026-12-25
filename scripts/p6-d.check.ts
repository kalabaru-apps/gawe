/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { buildJsonLd, EXAMPLES } from '../src/lib/network/jsonld.ts'
import { buildPolicy, checkSource, auditPolicy, metaWarnings, policyForms, STRICT_PRESET } from '../src/lib/network/csp.ts'
import { parseHeaderText, gradeHeaders } from '../src/lib/network/headers.ts'
import { buildSpf, checkSpf, buildDmarc, checkDmarc, dkimTemplate } from '../src/lib/network/mailauth.ts'
import { parseRedirects, toNginx, toApache, toNetlify, toVercel, toCloudflare } from '../src/lib/network/redirects.ts'
import { parseRawHeaders, analyzeHeaders, addrDomain } from '../src/lib/network/emailheaders.ts'

const has = (list, text) => list.some((m) => (m.en ?? m.msg?.en ?? '').includes(text))

// ---- jsonld
{
  const ok = buildJsonLd('Organization', { name: 'Toko Kopi', url: 'https://example.com' })
  assert.equal(ok.ok, true)
  assert.equal(ok.object['@context'], 'https://schema.org')
  assert.equal(ok.object['@type'], 'Organization')
  assert.equal(JSON.parse(ok.json).name, 'Toko Kopi')
  assert.ok(ok.script.startsWith('<script type="application/ld+json">'))

  const missing = buildJsonLd('Organization', { url: 'https://example.com' })
  assert.equal(missing.ok, false)
  assert.ok(has(missing.errors, 'Missing required: Name'))

  assert.ok(has(buildJsonLd('Organization', { name: 'x', url: 'example.com' }).errors, 'full http or https URL'))
  assert.ok(has(buildJsonLd('Article', { headline: 'Judul' }).errors, 'Missing required: Author name'))

  const faq = buildJsonLd('FAQPage', { faq: 'Apakah ada ongkir? | Gratis di atas Rp150.000.\nBerapa lama? | Dua hari.' })
  assert.equal(faq.ok, true)
  assert.equal(faq.object.mainEntity[0]['@type'], 'Question')
  assert.equal(faq.object.mainEntity[0].acceptedAnswer.text, 'Gratis di atas Rp150.000.')
  assert.ok(has(buildJsonLd('FAQPage', { faq: 'tanpa pemisah' }).errors, 'line 1'))

  const crumbs = buildJsonLd('BreadcrumbList', { crumbs: 'Beranda | https://example.com\nProduk | https://example.com/produk' })
  assert.equal(crumbs.object.itemListElement[1].position, 2)
  assert.equal(crumbs.object.itemListElement[1].item, 'https://example.com/produk')

  assert.ok(has(buildJsonLd('Product', { name: 'Kopi', price: '150000' }).errors, 'currency'))
  const prod = buildJsonLd('Product', { name: 'Kopi', price: '150000', priceCurrency: 'IDR' })
  assert.deepEqual(prod.object.offers, { '@type': 'Offer', price: '150000', priceCurrency: 'IDR' })

  assert.ok(has(buildJsonLd('Event', { name: 'Acara', startDate: '2024-02-30' }).errors, 'yyyy-mm-dd'))
  assert.equal(buildJsonLd('Event', { name: 'Acara', startDate: '2024-02-29' }).ok, true)

  // "</script>" inside a value must not close the tag early
  const evil = buildJsonLd('Person', { name: '</script><b>x' })
  assert.equal(evil.script.split('</script>').length, 2)
  assert.deepEqual(JSON.parse(evil.json), evil.object)

  for (const [type, values] of Object.entries(EXAMPLES)) assert.equal(buildJsonLd(type, values).ok, true, type)
}

// ---- csp
{
  assert.equal(
    buildPolicy(STRICT_PRESET),
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  )
  assert.equal(buildPolicy([{ name: 'script-src', sources: ["'self'"] }, { name: 'script-src', sources: ["'none'"] }]), "script-src 'self'")
  assert.equal(buildPolicy([{ name: 'img-src', sources: [] }]), '')
  const f = policyForms("default-src 'self' a.example \"x\"")
  assert.equal(f.header, "Content-Security-Policy: default-src 'self' a.example \"x\"")
  assert.ok(f.meta.startsWith('<meta http-equiv="Content-Security-Policy" content="'))
  assert.ok(f.meta.includes('&quot;x&quot;'))

  assert.ok(checkSource('self') && checkSource('self').en.includes('quoted'))
  assert.equal(checkSource("'self'"), null)
  assert.equal(checkSource('cdn.example.com'), null)
  assert.equal(checkSource('*.example.com'), null)
  assert.equal(checkSource("'nonce-abc123XYZ'"), null)
  assert.equal(checkSource("'sha256-abc123='"), null)
  assert.equal(checkSource('https://cdn.example.com/app.js'), null)
  assert.notEqual(checkSource('not a host!'), null)

  const bad = [
    { name: 'script-src', sources: ["'self'", "'unsafe-inline'", "'unsafe-eval'"] },
    { name: 'img-src', sources: ['*'] },
  ]
  const audit = auditPolicy(bad)
  assert.ok(has(audit.filter((x) => x.level === 'error'), "'unsafe-inline'"))
  assert.ok(has(audit.filter((x) => x.level === 'error'), "'unsafe-eval'"))
  assert.ok(has(audit.filter((x) => x.level === 'error'), 'Wildcard'))
  assert.ok(has(audit.filter((x) => x.level === 'warn'), 'default-src'))
  assert.ok(has(audit.filter((x) => x.level === 'warn'), 'object-src'))
  assert.deepEqual(auditPolicy(STRICT_PRESET), [])

  // unsafe-inline in default-src counts when script-src is absent
  assert.ok(has(auditPolicy([{ name: 'default-src', sources: ["'self'", "'unsafe-inline'"] }]), 'default-src (used by scripts)'))

  assert.equal(metaWarnings([{ name: 'frame-ancestors', sources: ["'none'"] }]).length, 1)
  assert.equal(metaWarnings(STRICT_PRESET).length, 1)
}

// ---- headers
{
  const parsed = parseHeaderText('HTTP/2 200\nX-Frame-Options: deny\n\nset-cookie: sid=1; Secure')
  assert.equal(parsed.ignored, 1)
  assert.equal(parsed.headers[0].name, 'x-frame-options')
  assert.equal(parsed.headers[0].value, 'deny')

  const good = parseHeaderText(`
strict-transport-security: max-age=31536000; includeSubDomains
content-security-policy: default-src 'self'; script-src 'self'
x-content-type-options: nosniff
x-frame-options: DENY
referrer-policy: strict-origin-when-cross-origin
permissions-policy: camera=()
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-origin
cross-origin-embedder-policy: require-corp
set-cookie: sid=1; Path=/; Secure; HttpOnly; SameSite=Strict`).headers
  const g = gradeHeaders(good)
  assert.equal(g.earned, 100)
  assert.equal(g.letter, 'A')
  assert.equal(g.checks.find((c) => c.key === 'cookies').status, 'pass')

  const none = gradeHeaders([])
  assert.equal(none.earned, 13) // only the warn-level extras earn half points
  assert.equal(none.letter, 'F')
  assert.equal(none.checks.some((c) => c.key === 'cookies'), false)

  const weakHsts = gradeHeaders([{ name: 'strict-transport-security', value: 'max-age=300' }])
  assert.equal(weakHsts.checks[0].status, 'warn')
  assert.equal(weakHsts.checks[0].points, 7)

  const noSecure = gradeHeaders([{ name: 'set-cookie', value: 'sid=1; HttpOnly; SameSite=Lax' }])
  assert.equal(noSecure.checks.find((c) => c.key === 'cookies').status, 'fail')

  const unsafeCsp = gradeHeaders([{ name: 'content-security-policy', value: "script-src 'unsafe-inline'" }])
  assert.equal(unsafeCsp.checks.find((c) => c.key === 'csp').status, 'warn')
}

// ---- mailauth
{
  const spf = buildSpf([
    { mech: 'include', value: '_spf.google.com' },
    { mech: 'ip4', value: '192.0.2.0/24' },
    { mech: 'all', qualifier: '-' },
  ])
  assert.equal(spf.record, 'v=spf1 include:_spf.google.com ip4:192.0.2.0/24 -all')
  assert.equal(spf.ok, true)
  assert.equal(spf.lookups, 1)
  assert.equal(buildSpf([{ mech: 'all', qualifier: '~' }, { mech: 'include', value: 'example.net' }]).record, 'v=spf1 include:example.net ~all')
  assert.equal(buildSpf([{ mech: 'ip4', value: '300.1.1.1' }]).ok, false)
  assert.equal(buildSpf([{ mech: 'include', value: 'bad domain' }]).ok, false)

  const chk = checkSpf(spf.record)
  assert.equal(chk.lookups, 1)
  assert.equal(chk.issues.filter((i) => i.level === 'error').length, 0)

  const many = 'v=spf1 ' + Array.from({ length: 11 }, (_, i) => `include:s${i}.example.com`).join(' ') + ' -all'
  assert.equal(checkSpf(many).lookups, 11)
  assert.ok(has(checkSpf(many).issues.filter((i) => i.level === 'error'), 'limit is 10'))

  const nine = 'v=spf1 ' + Array.from({ length: 9 }, (_, i) => `include:s${i}.example.com`).join(' ') + ' -all'
  assert.ok(has(checkSpf(nine).issues.filter((i) => i.level === 'warn'), 'close to the limit'))

  assert.ok(has(checkSpf('v=spf1 +all').issues.filter((i) => i.level === 'error'), '+all'))
  assert.ok(has(checkSpf('spf1 -all').issues, 'v=spf1'))
  assert.ok(has(checkSpf('v=spf1 mx ptr -all').issues, 'ptr'))

  const dm = buildDmarc({ p: 'reject', rua: 'dmarc@example.com', pct: 50 })
  assert.equal(dm.record, 'v=DMARC1; p=reject; rua=mailto:dmarc@example.com; pct=50')
  assert.equal(dm.ok, true)
  assert.equal(buildDmarc({ p: 'none', rua: 'bad' }).ok, false)
  assert.equal(buildDmarc({ p: 'none', pct: 150 }).ok, false)

  const dc = checkDmarc('v=DMARC1; p=reject; rua=mailto:dmarc@example.com; pct=50')
  assert.equal(dc.tags.length, 4)
  assert.equal(dc.issues.length, 0)
  assert.ok(has(checkDmarc('p=reject').issues, 'v=DMARC1'))
  assert.ok(has(checkDmarc('v=DMARC1; p=none; rua=mailto:a@b.example').issues, 'only monitors'))
  assert.ok(has(checkDmarc('v=DMARC1; p=bogus').issues, 'Unknown policy'))

  const dk = dkimTemplate('selector1', 'example.com')
  assert.equal(dk.name, 'selector1._domainkey.example.com')
  assert.equal(dkimTemplate('bad_sel!', 'example.com').ok, false)
}

// ---- redirects
{
  const csv = 'from,to,status\n/old,/new,301\n"/a,b",/c,302\n'
  const r = parseRedirects(csv)
  assert.equal(r.rows.length, 2)
  assert.equal(r.rows[1].from, '/a,b')
  assert.equal(r.rows[1].status, 302)
  assert.equal(r.issues.length, 0)

  assert.ok(has(parseRedirects('/x,/y,301\n/x/,/z,301').issues, 'Duplicate source'))
  assert.ok(has(parseRedirects('/a,/b,301\n/b,/a,301').issues, 'Loop'))
  assert.ok(has(parseRedirects('/a,/b,301\n/b,/c,301').issues.filter((i) => i.level === 'warn'), 'Chain'))
  assert.ok(has(parseRedirects('/a,/b,307').issues, 'must be 301 or 302'))
  assert.ok(has(parseRedirects('a,/b,301').issues, 'must start with'))

  const one = [{ from: '/old.html', to: '/new', status: 301, line: 1 }]
  assert.equal(toNginx(one), 'rewrite ^/old\\.html$ /new permanent;')
  assert.equal(toNginx([{ ...one[0], status: 302 }]), 'rewrite ^/old\\.html$ /new redirect;')
  assert.equal(toApache([{ from: '/a b', to: '/new', status: 301, line: 1 }]), 'Redirect 301 "/a b" /new')
  assert.equal(toNetlify(one), '/old.html /new 301')
  assert.deepEqual(JSON.parse(toVercel(one)).redirects[0], { source: '/old.html', destination: '/new', statusCode: 301 })

  assert.equal(toNetlify([{ from: '/a b', to: '/é', status: 302, line: 1 }]), '/a%20b /%C3%A9 302')
  assert.equal(toCloudflare(one, '').errors.length, 1)
  const cf = toCloudflare([...one, { from: '/a,b', to: '/c', status: 302, line: 2 }], 'https://example.com/')
  assert.equal(cf.csv, 'example.com/old.html,https://example.com/new,301\n"example.com/a,b",https://example.com/c,302')
  assert.equal(toCloudflare([{ from: '/q?x=1', to: '/c', status: 301, line: 1 }], 'https://example.com').errors.length, 1)
}

// ---- email headers
{
  const raw = `From: Toko <news@shop.example.com>
Return-Path: <bounce@mailer.example.net>
Received: from mx2.example.net ([198.51.100.20]) by mx.recipient.test with ESMTPS id x1; Tue, 1 Oct 2024 10:00:05 +0000
Received: from mail.shop.example.com (mail.shop.example.com [203.0.113.5]) by mx2.example.net with ESMTP id y1; Tue, 1 Oct 2024 10:00:02 +0000
Authentication-Results: mx.recipient.test; spf=pass smtp.mailfrom=bounce@mailer.example.net; dkim=pass header.d=shop.example.com; dmarc=pass header.from=shop.example.com
DKIM-Signature: v=1; a=rsa-sha256; d=shop.example.com; s=sel1; h=from; bh=x; b=y`
  const a = analyzeHeaders(parseRawHeaders(raw))
  assert.equal(a.hops.length, 2)
  assert.equal(a.hops[0].from, 'mail.shop.example.com')
  assert.deepEqual(a.hops[0].ips, ['203.0.113.5'])
  assert.equal(a.hops[0].time, Date.parse('Tue, 1 Oct 2024 10:00:02 +0000'))
  assert.equal(a.hops[0].delaySec, null)
  assert.equal(a.hops[1].delaySec, 3)
  assert.equal(a.transitSec, 3)
  assert.deepEqual(a.auth, { spf: 'pass', dkim: 'pass', dmarc: 'pass' })
  assert.equal(a.fromDomain, 'shop.example.com')
  assert.equal(a.returnPathDomain, 'mailer.example.net')
  assert.deepEqual(a.dkimDomains, ['shop.example.com'])
  assert.ok(a.findings.some((f) => f.level === 'info' && f.msg.en.includes('differ')))
  assert.equal(a.findings.filter((f) => f.level === 'fail').length, 0)

  const broken = analyzeHeaders(parseRawHeaders('From: a@x.example\nAuthentication-Results: m; spf=fail; dkim=none'))
  assert.equal(broken.auth.spf, 'fail')
  assert.equal(broken.auth.dkim, 'none')
  assert.equal(broken.auth.dmarc, null)
  assert.equal(broken.findings.filter((f) => f.level === 'fail').length, 1)
  assert.equal(addrDomain('"Toko" <News@Shop.Example.com>'), 'shop.example.com')
}

console.log('OK')
