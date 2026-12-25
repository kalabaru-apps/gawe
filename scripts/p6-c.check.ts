/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { punyEncode, punyDecode, hostToAscii, hostToUnicode } from '../src/lib/network/punycode.ts'
import { parseParts, lintUrl, queryRows, rowsToSearch, withSearch, safeDecode } from '../src/lib/network/urlcheck.ts'
import { escapeHtml, seoIssues, buildHead } from '../src/lib/network/seo.ts'
import { escapeXml, buildRobots, buildSitemap, validateRobots, validateSitemap } from '../src/lib/network/robots.ts'
import { validateWebServer, nginxConfig, caddyConfig, buildWebServer } from '../src/lib/dev/webserver.ts'
import { expandTabs, wrapLine, layoutRows, canvasSize, fitsCanvas, THEMES, CHAR_W } from '../src/lib/dev/codeimage.ts'
import { data, cheatsheets } from '../src/data/cheatsheets.ts'

// punycode: RFC 3492 and IDN examples
assert.equal(punyEncode('bücher'), 'bcher-kva')
assert.equal(punyDecode('bcher-kva'), 'bücher')
assert.equal(punyEncode('münchen'), 'mnchen-3ya')
assert.equal(punyEncode('日本語'), 'wgv71a119e')
assert.equal(punyEncode('пример'), 'e1afmkfd')
assert.equal(punyDecode('e1afmkfd'), 'пример')
assert.equal(punyEncode(''), '')
assert.equal(hostToAscii('bücher.de'), 'xn--bcher-kva.de')
assert.equal(hostToAscii('EXAMPLE.Com'), 'example.com')
assert.equal(hostToUnicode('xn--bcher-kva.de'), 'bücher.de')
assert.equal(hostToUnicode('xn--bcher-k'), 'xn--bcher-k') // truncated punycode: label unchanged
assert.throws(() => punyDecode('bcher-k'))

// urlcheck
assert.equal(parseParts('nope').ok, false)
assert.equal(parseParts('https://bücher.de/cari?q=1#x').parts.protocol, 'https:')
assert.ok(lintUrl('https://a.com/x y').some((i) => i.code === 'space'))
assert.ok(lintUrl('https://a.com/?q="x"').some((i) => i.code === 'unsafe-char'))
assert.ok(lintUrl('http://a.com', true).some((i) => i.code === 'mixed-content'))
assert.ok(lintUrl('https://a.com/a#b#c').some((i) => i.code === 'double-hash'))
assert.deepEqual(lintUrl('https://example.com/'), [])
assert.deepEqual(queryRows('?a=1&a=2&b=x%20y'), [{ key: 'a', value: '1' }, { key: 'a', value: '2' }, { key: 'b', value: 'x y' }])
assert.equal(rowsToSearch([{ key: 'q', value: 'kopi biji' }, { key: ' ', value: 'z' }]), '?q=kopi+biji')
assert.equal(withSearch('https://a.com/p?old=1#top', [{ key: 'q', value: '1' }]), 'https://a.com/p?q=1#top')
assert.equal(safeDecode('a%20b').value, 'a b')
assert.equal(safeDecode('%zz').ok, false)

// seo
assert.equal(escapeHtml('a & "b" <c>'), 'a &amp; &quot;b&quot; &lt;c&gt;')
assert.ok(seoIssues({ title: 'x'.repeat(61), description: 'd', canonical: '', image: '', siteName: '', locale: '' }).some((i) => i.level === 'warn'))
assert.ok(seoIssues({ title: '', description: '', canonical: 'rel/path', image: '', siteName: '', locale: '' }).some((i) => i.level === 'error'))
assert.equal(
  buildHead({ title: 'Kopi & Teh', description: 'Deskripsi "x"', canonical: 'https://e.com/a', image: '', siteName: '', locale: '' }),
  [
    '<title>Kopi &amp; Teh</title>',
    '<meta name="description" content="Deskripsi &quot;x&quot;" />',
    '<link rel="canonical" href="https://e.com/a" />',
    '<meta property="og:title" content="Kopi &amp; Teh" />',
    '<meta property="og:description" content="Deskripsi &quot;x&quot;" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:url" content="https://e.com/a" />',
    '<meta name="twitter:card" content="summary" />',
    '<meta name="twitter:title" content="Kopi &amp; Teh" />',
    '<meta name="twitter:description" content="Deskripsi &quot;x&quot;" />',
  ].join('\n'),
)

// robots and sitemap
assert.equal(escapeXml('a&b'), 'a&amp;b')
assert.equal(
  buildRobots([{ agent: '*', allow: ['/pub/'], disallow: ['/admin/'], crawlDelay: '10' }], ['https://e.com/sitemap.xml']),
  'User-agent: *\nAllow: /pub/\nDisallow: /admin/\nCrawl-delay: 10\n\nSitemap: https://e.com/sitemap.xml\n',
)
assert.equal(
  buildRobots([{ agent: 'Googlebot', allow: [], disallow: ['/tmp/'] }, { agent: '*', allow: [], disallow: [] }], []),
  'User-agent: Googlebot\nDisallow: /tmp/\n\nUser-agent: *\n',
)
assert.equal(
  buildSitemap([{ url: 'https://e.com/?a=1&b=2', lastmod: '2026-12-25', priority: '0.8' }]),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>https://e.com/?a=1&amp;b=2</loc>\n    <lastmod>2026-12-25</lastmod>\n    <priority>0.8</priority>\n  </url>\n</urlset>\n',
)
assert.ok(validateSitemap([{ url: 'https://e.com/', priority: '1.5' }]).some((i) => i.level === 'error'))
assert.ok(validateSitemap([{ url: 'https://e.com/', lastmod: '25/12/2026' }]).some((i) => i.level === 'error'))
assert.ok(validateSitemap([{ url: 'ftp://e.com/' }]).some((i) => i.level === 'error'))
assert.ok(validateRobots([{ agent: '*', allow: [], disallow: ['admin'] }], []).some((i) => i.level === 'error'))
assert.ok(validateRobots([{ agent: '*', allow: [], disallow: [], crawlDelay: 'abc' }], []).some((i) => i.level === 'error'))
assert.deepEqual(validateRobots([{ agent: '*', allow: [], disallow: ['/admin/'] }], []), [])

// web server configs
const good = { domain: 'example.com', upstream: 'http://127.0.0.1:3000', root: '', certFile: '/etc/ssl/certs/e.crt', keyFile: '/etc/ssl/private/e.key', redirect: true, securityHeaders: true }
assert.deepEqual(validateWebServer(good), [])
assert.ok(validateWebServer({ ...good, domain: '' }).length > 0)
assert.ok(validateWebServer({ ...good, domain: 'https://example.com/x' }).length > 0)
assert.ok(validateWebServer({ ...good, upstream: '', root: '' }).length > 0)
assert.ok(validateWebServer({ ...good, upstream: 'http://a.com; evil' }).length > 0)
assert.ok(validateWebServer({ ...good, keyFile: '' }).length > 0)
assert.equal(buildWebServer({ ...good, domain: '' }).ok, false)
const ng = nginxConfig(good)
assert.ok(ng.includes('return 301 https://$host$request_uri;'))
assert.ok(ng.includes('proxy_pass http://127.0.0.1:3000;'))
assert.ok(ng.includes('ssl_certificate /etc/ssl/certs/e.crt;'))
assert.ok(ng.includes('add_header Content-Security-Policy'))
assert.ok(!nginxConfig({ ...good, redirect: false, securityHeaders: false }).includes('return 301'))
const mixed = nginxConfig({ ...good, root: '/srv/site' })
assert.ok(mixed.includes('try_files $uri $uri/ @app;'))
assert.ok(mixed.includes('location @app {'))
assert.equal(ng.split('{').length, ng.split('}').length)
assert.equal(mixed.split('{').length, mixed.split('}').length)
const cy = caddyConfig(good)
assert.ok(cy.includes('reverse_proxy http://127.0.0.1:3000'))
assert.ok(cy.includes('tls /etc/ssl/certs/e.crt /etc/ssl/private/e.key'))
assert.ok(cy.includes('redir https://example.com{uri} permanent'))
assert.equal(cy.split('{').length, cy.split('}').length)
assert.equal(caddyConfig({ ...good, root: '/srv/site' }).split('{').length, caddyConfig({ ...good, root: '/srv/site' }).split('}').length)

// code image layout
assert.equal(expandTabs('a\tb'), 'a   b')
assert.equal(expandTabs('ab\tc'), 'ab  c')
assert.deepEqual(wrapLine('abcdefg', 3), ['abc', 'def', 'g'])
assert.deepEqual(wrapLine('', 3), [''])
assert.deepEqual(layoutRows('abcdef\nz', 3), [
  { no: 1, text: 'abc' },
  { no: null, text: 'def' },
  { no: 2, text: 'z' },
])
const two = layoutRows('ab\ncd')
assert.equal(canvasSize(two, { padding: 10, lineNumbers: false, chrome: false }).height, 62)
assert.equal(canvasSize(two, { padding: 10, lineNumbers: false, chrome: false }).width, 37)
assert.equal(canvasSize(two, { padding: 10, lineNumbers: true, chrome: true }).height, 98)
assert.ok(canvasSize(two, { padding: 10, lineNumbers: true, chrome: false }).gutter > 0)
assert.ok(CHAR_W > 0)
assert.equal(fitsCanvas(1000, 1000, 2), true)
assert.equal(fitsCanvas(10000, 10000, 2), false)
assert.equal(fitsCanvas(8000, 8000, 2), true)
assert.equal(THEMES.length, 6)
assert.equal(new Set(THEMES.map((t) => t.id)).size, 6)

// cheat sheet data
assert.equal(data.status, 'draft')
assert.equal(data.values, cheatsheets)
assert.equal(new Set(cheatsheets.map((s) => s.id)).size, cheatsheets.length)
assert.ok(cheatsheets.length >= 6)
for (const s of cheatsheets) {
  assert.ok(s.items.length > 0, s.id)
  for (const it of s.items) assert.ok(it.code && it.en, s.id)
}

// cheat sheet search
import { searchSheets } from '../src/lib/dev/cheatsheets.ts'
const lb = searchSheets(cheatsheets, 'lookbehind')
assert.equal(lb.length, 1)
assert.equal(lb[0].sheet.id, 'regex')
assert.equal(lb[0].items.length, 1)
assert.ok(lb[0].items[0].code.includes('(?<='))
const jk = searchSheets(cheatsheets, 'sumif')
assert.deepEqual(jk.map((h) => [h.sheet.id, h.items.length]), [['excel', 1]])
assert.equal(searchSheets(cheatsheets, '').reduce((n, h) => n + h.items.length, 0), cheatsheets.reduce((n, s) => n + s.items.length, 0))
assert.deepEqual(searchSheets(cheatsheets, 'zzqqxx'), [])
assert.equal(searchSheets(cheatsheets, '404', 'git').length, 0)
assert.equal(searchSheets(cheatsheets, '404', 'http-status')[0].items.length, 1)

console.log('OK')
