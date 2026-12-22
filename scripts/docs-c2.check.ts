/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/docs-c2.check.ts
// Covers: identifier detection, ISBN check digits, Crossref/CSL, Open Library, Google Books, arXiv and web-page mapping, merge.
import assert from 'node:assert/strict'
import { looksSpammy, openLibrarySearchToRef, looksLikeOrg, detectIdentifiers, isbnKind, cleanDoi, plain, displayToLine, cslToRef, openLibraryToRef, googleBooksToRef, arxivToRef, pageMetaToRef, fillEmpty, missingFields } from '../src/lib/docs/lookup.ts'
import { isPrivateIp } from '../src/lib/docs/netguard.ts'
import { blankRef, formatRef, parseBibtex, bibliography, toHtml } from '../src/lib/docs/citations.ts'

// ---- ISBN ----
assert.equal(isbnKind('9780132350884'), 'isbn13')      // Clean Code
assert.equal(isbnKind('978-0-13-235088-4'), 'isbn13')
assert.equal(isbnKind('0132350882'), 'isbn10')
assert.equal(isbnKind('080442957X'), 'isbn10')          // X check digit
assert.equal(isbnKind('9780132350885'), null)           // wrong check digit
assert.equal(isbnKind('123'), null)

// ---- detection ----
{
  const r = detectIdentifiers([
    '10.1038/nature14539',
    'https://doi.org/10.1145/3292500.3330701.',
    'doi: 10.1000/xyz123',
    'ISBN 978-0-13-235088-4',
    '0132350882',
    'arXiv:1706.03762v5',
    'https://arxiv.org/abs/1706.03762',
    'https://arxiv.org/pdf/2101.00001.pdf',
    'hep-th/9901001',
    'https://example.com/post?id=1',
    'www.example.org/page',
    'https://link.springer.com/article/10.1007/s11192-020-03558-1',
    '- 10.5555/abc',
    '9780132350885',
    'hello world',
    '',
  ].join('\n'))
  const k = r.items.map((i) => `${i.kind}:${i.value}`)
  assert.deepEqual(k, [
    'doi:10.1038/nature14539',
    'doi:10.1145/3292500.3330701',
    'doi:10.1000/xyz123',
    'isbn:9780132350884',
    'isbn:0132350882',
    'arxiv:1706.03762v5',
    'arxiv:1706.03762',
    'arxiv:2101.00001',
    'arxiv:hep-th/9901001',
    'url:https://example.com/post?id=1',
    'url:https://www.example.org/page',
    'doi:10.1007/s11192-020-03558-1',
    'doi:10.5555/abc',
  ])
  assert.equal(r.unknown.length, 2)
  assert.ok(r.unknown[0].reason.includes('check digit'))
  assert.equal(cleanDoi('10.1000/abc).'), '10.1000/abc')
  assert.equal(cleanDoi('10.1002/(SICI)1097-4571(199806)49:8<693::AID-ASI4>3.0.CO;2-O'), '10.1002/(SICI)1097-4571(199806)49:8<693::AID-ASI4>3.0.CO;2-O')
}

// ---- text cleaning and names ----
assert.equal(plain('<i>Deep</i> learning &amp; AI&#8217;s &quot;rise&quot;'), 'Deep learning & AI’s "rise"')
assert.equal(displayToLine('Robert C. Martin'), 'Martin, Robert C.')
assert.equal(displayToLine('Ludwig van Beethoven'), 'van Beethoven, Ludwig')
assert.equal(displayToLine('Martin Luther King Jr.'), 'King Jr., Martin Luther')
assert.equal(displayToLine('Doe, Jane'), 'Doe, Jane')
assert.equal(displayToLine('Plato'), 'Plato')
assert.equal(displayToLine('Contributors to Wikimedia projects'), '{Contributors to Wikimedia projects}')
assert.equal(displayToLine('World Health Organization'), '{World Health Organization}')
assert.equal(displayToLine('{ACM}'), '{ACM}')
assert.equal(looksLikeOrg('Mira Santoso'), false)
assert.equal(looksLikeOrg('Robert C. Martin'), false)

// ---- Crossref (journal article) ----
const crossref = {
  type: 'journal-article', DOI: '10.1038/nature14539', publisher: 'Springer Science and Business Media LLC',
  title: ['Deep learning'], 'container-title': ['Nature'], volume: '521', issue: '7553', page: '436-444',
  issued: { 'date-parts': [[2015, 5, 27]] },
  author: [{ given: 'Yann', family: 'LeCun', sequence: 'first' }, { given: 'Yoshua', family: 'Bengio' }, { given: 'Geoffrey', family: 'Hinton' }],
  URL: 'http://dx.doi.org/10.1038/nature14539',
}
{
  const r = cslToRef(crossref)
  assert.equal(r.type, 'article')
  assert.equal(r.authors, 'LeCun, Yann\nBengio, Yoshua\nHinton, Geoffrey')
  assert.equal(r.title, 'Deep learning'); assert.equal(r.container, 'Nature')
  assert.equal(r.year, '2015'); assert.equal(r.month, 'May'); assert.equal(r.day, '27')
  assert.equal(r.volume, '521'); assert.equal(r.issue, '7553'); assert.equal(r.pages, '436-444')
  assert.equal(r.doi, '10.1038/nature14539'); assert.equal(r.url, '')
  // the mapped ref must format correctly end to end
  const full = { ...blankRef('article'), ...r }
  assert.equal(formatRef(full, 'apa'), 'LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. \u0001Nature\u0002, \u0001521\u0002(7553), 436–444. https://doi.org/10.1038/nature14539')
}
// organisation author, editors fallback, subtitle, html in title
{
  const r = cslToRef({ type: 'book', title: ['Data <i>Science</i>'], subtitle: ['A Guide'], author: [{ name: 'World Health Organization' }], publisher: 'WHO Press', 'publisher-location': 'Geneva', issued: { 'date-parts': [[2020]] }, ISBN: ['978-92-4-000000-0'] })
  assert.equal(r.type, 'book'); assert.equal(r.authors, '{World Health Organization}'); assert.equal(r.title, 'Data Science: A Guide')
  assert.equal(r.place, 'Geneva'); assert.equal(r.container, ''); assert.equal(r.month, '')
  const e = cslToRef({ type: 'edited-book', title: 'Handbook', editor: [{ family: 'Roe', given: 'Rick' }], issued: { 'date-parts': [[2019]] } })
  assert.equal(e.authors, 'Roe, Rick')
  assert.equal(cslToRef({ type: 'book-chapter', title: ['Ch'], 'container-title': ['The Big Book'] }).type, 'chapter')
  assert.equal(cslToRef({ type: 'proceedings-article', title: ['P'], 'container-title': ['Proc. X'] }).type, 'conference')
  assert.equal(cslToRef({ type: 'posted-content', title: ['Pre'], publisher: 'bioRxiv' }).container, 'bioRxiv')
  assert.equal(cslToRef({ type: 'something-new', title: ['T'] }).type, 'book')
  assert.equal(cslToRef({ type: 'something-new', title: ['T'], 'container-title': ['J'] }).type, 'article')
}

// ---- Open Library and Google Books ----
{
  const ol = openLibraryToRef({ title: 'Clean Code', subtitle: 'A Handbook of Agile Software Craftsmanship', authors: [{ name: 'Robert C. Martin' }], publishers: [{ name: 'Prentice Hall' }], publish_places: [{ name: 'Upper Saddle River, NJ' }], publish_date: 'August 11, 2008' }, '9780132350884')
  assert.equal(ol.authors, 'Martin, Robert C.'); assert.equal(ol.title, 'Clean Code: A Handbook of Agile Software Craftsmanship')
  assert.equal(ol.year, '2008'); assert.equal(ol.publisher, 'Prentice Hall'); assert.equal(ol.isbn, '9780132350884')
  const gb = googleBooksToRef({ items: [{ volumeInfo: { title: 'Clean Code', authors: ['Robert C. Martin', 'Ludwig van Beethoven'], publisher: 'Pearson', publishedDate: '2008-08-01' } }] }, '9780132350884')
  assert.equal(gb.authors, 'Martin, Robert C.\nvan Beethoven, Ludwig'); assert.equal(gb.year, '2008')
  assert.equal(googleBooksToRef({ totalItems: 0 }, 'x'), null)
}

// ---- junk records are rejected, real ones are not ----
{
  const spam = openLibraryToRef({ title: 'Earn2Trade Discount Code "BONUS99" – Get 60% Off Plus Double Funding in 2026', publishers: [{ name: 'Earn2Trade Discount Code' }], publish_date: '2026' }, '9780132350884')
  assert.equal(looksSpammy(spam), true)
  assert.equal(looksSpammy(openLibraryToRef({ title: 'Clean Code', authors: [{ name: 'Robert C. Martin' }], publishers: [{ name: 'Prentice Hall' }], publish_date: '2008' }, 'x')), false)
  assert.equal(looksSpammy({ title: 'Fear and Loathing in Las Vegas', publisher: 'Vintage' }), false)
  assert.equal(looksSpammy({ title: '50% off sale' }), true)
  const w = openLibrarySearchToRef({ title: 'Clean Code', author_name: ['Robert C. Martin'], first_publish_year: 2008, publisher: ['Pearson', 'X'] }, '9780132350884')
  assert.equal(w.authors, 'Martin, Robert C.'); assert.equal(w.year, '2008'); assert.equal(w.publisher, 'Pearson')
  assert.equal(openLibrarySearchToRef({}, 'x'), null)
}

// ---- arXiv ----
{
  const xml = `<?xml version="1.0"?><feed><entry><id>http://arxiv.org/abs/1706.03762v7</id><published>2017-06-12T17:57:34Z</published>
  <title>Attention Is All
  You Need</title><author><name>Ashish Vaswani</name></author><author><name>Noam Shazeer</name></author></entry></feed>`
  const r = arxivToRef(xml, '1706.03762v7')
  assert.equal(r.title, 'Attention Is All You Need'); assert.equal(r.authors, 'Vaswani, Ashish\nShazeer, Noam')
  assert.equal(r.year, '2017'); assert.equal(r.month, 'June'); assert.equal(r.day, '12')
  assert.equal(r.doi, '10.48550/arXiv.1706.03762'); assert.equal(r.url, 'https://arxiv.org/abs/1706.03762v7'); assert.equal(r.container, 'arXiv')
  assert.equal(arxivToRef('<feed></feed>', 'x'), null)
  assert.equal(arxivToRef('<feed><entry><title>Error</title></entry></feed>', 'x'), null)
}

// ---- web pages ----
{
  const art = pageMetaToRef(`<html><head><title>Ignored</title>
    <meta name="citation_title" content="Gene &amp; cell"><meta name="citation_author" content="Doe, Jane"><meta name="citation_author" content="Roe, Rick">
    <meta name="citation_publication_date" content="2021/03/04"><meta name="citation_journal_title" content="Cell Press"><meta name="citation_volume" content="12">
    <meta name="citation_firstpage" content="45"><meta name="citation_lastpage" content="67"><meta name="citation_doi" content="10.1016/j.cell.2021.01.001"></head></html>`, 'https://example.org/a')
  assert.equal(art.ref.type, 'article'); assert.equal(art.ref.title, 'Gene & cell'); assert.equal(art.ref.authors, 'Doe, Jane\nRoe, Rick')
  assert.equal(art.ref.year, '2021'); assert.equal(art.ref.month, 'March'); assert.equal(art.ref.pages, '45-67'); assert.equal(art.doi, '10.1016/j.cell.2021.01.001')
  const web = pageMetaToRef(`<head><title>Fallback title</title><meta property="og:title" content="How tides work | Ocean Daily"><meta property="og:site_name" content="Ocean Daily">
    <meta property='article:published_time' content='2023-11-02T10:00:00Z'><meta name="author" content="Mira Santoso"></head>`, 'https://oceandaily.example/tides')
  assert.equal(web.ref.type, 'website'); assert.equal(web.ref.title, 'How tides work'); assert.equal(web.ref.container, 'Ocean Daily')
  assert.equal(web.ref.authors, 'Santoso, Mira'); assert.equal(web.ref.year, '2023'); assert.equal(web.ref.day, '2'); assert.equal(web.ref.url, 'https://oceandaily.example/tides'); assert.equal(web.doi, '')
  const ld = pageMetaToRef(`<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"NewsArticle","headline":"Port expands","author":[{"@type":"Person","name":"Ana Putri"}],"datePublished":"2024-01-15","publisher":{"name":"Harbour Times"}}]}</script>`, 'https://harbour.example/n')
  assert.equal(ld.ref.title, 'Port expands'); assert.equal(ld.ref.authors, 'Putri, Ana'); assert.equal(ld.ref.container, 'Harbour Times'); assert.equal(ld.ref.year, '2024')
  // site name missing: the brand from the host is still stripped from the title
  const wiki = pageMetaToRef('<title>BibTeX - Wikipedia</title><meta name="author" content="Contributors to Wikimedia projects">', 'https://en.wikipedia.org/wiki/BibTeX')
  assert.equal(wiki.ref.title, 'BibTeX'); assert.equal(wiki.ref.authors, '{Contributors to Wikimedia projects}')
  const bare = pageMetaToRef('<title>Just a title</title>', 'https://www.bare.example/x')
  assert.equal(bare.ref.title, 'Just a title'); assert.equal(bare.ref.container, 'bare.example'); assert.equal(bare.ref.authors, '')
  // hostile content stays plain text
  const evil = pageMetaToRef('<meta property="og:title" content="&lt;img src=x onerror=alert(1)&gt; Hi <script>x</script>">', 'https://e.example')
  // remote text is plain text; the app only ever renders it through toHtml, which escapes it
  assert.ok(!/<script/i.test(evil.ref.title))
  const shown = toHtml(evil.ref.title)
  assert.ok(!/<(img|script)/i.test(shown), shown)
  assert.ok(shown.includes('&lt;img'))
}

// ---- merge and missing ----
{
  const base = { ...blankRef('article'), title: 'My own title', doi: '10.1/x' }
  const merged = fillEmpty(base, { title: 'Remote title', authors: 'Doe, Jane', year: '2020', doi: '10.9/other', type: 'book', id: 'zzz' })
  assert.equal(merged.title, 'My own title'); assert.equal(merged.authors, 'Doe, Jane'); assert.equal(merged.doi, '10.1/x'); assert.equal(merged.type, 'article'); assert.notEqual(merged.id, 'zzz')
  assert.deepEqual(missingFields({ type: 'article', title: 'T', authors: 'A', year: '2020', container: 'J' }), [])
  assert.deepEqual(missingFields({ type: 'article', title: 'T' }), ['authors', 'year', 'container title'])
}

// ---- ISBN survives BibTeX round trip ----
{
  const r = { ...blankRef('book'), authors: 'Martin, Robert C.', title: 'Clean Code', year: '2008', publisher: 'Prentice Hall', isbn: '9780132350884' }
  const bib = bibliography([r], 'bibtex')[0]
  assert.ok(bib.includes('isbn = {9780132350884}'))
  assert.equal(parseBibtex(bib)[0].isbn, '9780132350884')
}

// ---- network guard: every non-public address must be refused ----
for (const ip of ["127.0.0.1","127.5.5.5","10.1.2.3","172.16.0.1","172.31.255.255","192.168.0.1","169.254.169.254","0.0.0.0","100.64.0.1","224.0.0.1","198.18.0.1",
  "::1","::","fe80::1","fc00::1","fd12:3456::1","::ffff:127.0.0.1","::ffff:7f00:1","::ffff:a00:1","::ffff:c0a8:101","::127.0.0.1","::7f00:1","64:ff9b::7f00:1","64:ff9b::a9fe:a9fe","0:0:0:0:0:ffff:7f00:1"]) assert.equal(isPrivateIp(ip), true, ip)
for (const ip of ["8.8.8.8","1.1.1.1","93.184.216.34","172.32.0.1","172.15.255.255","100.63.0.1","2606:4700:4700::1111","2001:4860:4860::8888","::ffff:8.8.8.8","64:ff9b::808:808"]) assert.equal(isPrivateIp(ip), false, ip)
assert.equal(isPrivateIp("not-an-ip"), true)
console.log('OK')
