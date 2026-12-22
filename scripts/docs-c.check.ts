/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/docs-c.check.ts
import assert from 'node:assert/strict'
import * as C from '../src/lib/docs/citations.ts'
import * as E from '../src/lib/docs/emailsig.ts'
import * as T from '../src/lib/docs/tables.ts'

/* ---------- citations ---------- */
const book = { ...C.blankRef('book'), authors: 'Smith, John', title: 'The Art of Testing', publisher: 'Penguin', place: 'London', year: '2020' }
const art = {
  ...C.blankRef('article'),
  authors: 'Smith, John\nDoe, Anne',
  title: 'Deep learning for tests',
  container: 'journal of software testing',
  year: '2021',
  volume: '12',
  issue: '3',
  pages: '45-67',
  doi: '10.1000/xyz123',
}
const txt = (r, s) => C.toText(C.formatRef(r, s))

assert.equal(txt(book, 'apa'), 'Smith, J. (2020). The art of testing. Penguin.')
assert.equal(txt(book, 'mla'), 'Smith, John. The Art of Testing. Penguin, 2020.')
assert.equal(txt(book, 'chicago'), 'Smith, John. 2020. The Art of Testing. London: Penguin.')
assert.equal(txt(book, 'ieee'), 'J. Smith, The Art of Testing. London: Penguin, 2020.')
assert.equal(C.toHtml(C.formatRef(book, 'apa')), 'Smith, J. (2020). <i>The art of testing</i>. Penguin.')

assert.equal(txt(art, 'apa'), 'Smith, J., & Doe, A. (2021). Deep learning for tests. Journal of Software Testing, 12(3), 45–67. https://doi.org/10.1000/xyz123')
assert.equal(txt(art, 'mla'), 'Smith, John, and Anne Doe. “Deep Learning for Tests.” Journal of Software Testing, vol. 12, no. 3, 2021, pp. 45-67, https://doi.org/10.1000/xyz123.')
assert.equal(txt(art, 'chicago'), 'Smith, John, and Anne Doe. 2021. “Deep Learning for Tests.” Journal of Software Testing 12 (3): 45–67. https://doi.org/10.1000/xyz123.')
assert.equal(txt(art, 'ieee'), 'J. Smith and A. Doe, “Deep Learning for Tests,” Journal of Software Testing, vol. 12, no. 3, pp. 45–67, 2021, doi: 10.1000/xyz123.')

// bibliography order and numbering
const b2 = { ...book, id: 'x', authors: 'Adams, Zed', title: 'Zebra' }
assert.deepEqual(C.bibliography([book, b2], 'apa').map(C.toText).map((s) => s.slice(0, 5)), ['Adams', 'Smith'])
assert.ok(C.bibliography([book, b2], 'ieee')[1].startsWith('[2] '))

// author formats
const a = (s) => ({ ...C.blankRef('book'), authors: s, title: 'T', year: '2000', publisher: 'P' })
assert.ok(txt(a('Lee, Ann'), 'apa').startsWith('Lee, A. (2000).'))
assert.ok(txt(a('Lee, Ann\nKim, Bo'), 'apa').startsWith('Lee, A., & Kim, B. (2000).'))
assert.ok(txt(a('Lee, Ann\nKim, Bo\nRoe, Jean-Paul'), 'apa').startsWith('Lee, A., Kim, B., & Roe, J.-P. (2000).'))
assert.ok(txt(a('Lee, Ann\nKim, Bo\nRoe, Cy'), 'mla').startsWith('Lee, Ann, et al.'))
assert.ok(txt(a('Lee, Ann\nKim, Bo\nRoe, Cy'), 'chicago').startsWith('Lee, Ann, Bo Kim, and Cy Roe.'))
assert.ok(txt(a('Lee, Ann\nKim, Bo\nRoe, Cy'), 'ieee').startsWith('A. Lee, B. Kim, and C. Roe,'))
assert.ok(txt(a('Ann Lee'), 'ieee').startsWith('A. Lee,'))
assert.ok(txt(a('{World Health Organization}'), 'apa').startsWith('World Health Organization. (2000).'))

// in-text
assert.equal(C.inText(book, 'apa', 1), '(Smith, 2020)')
assert.equal(C.inText(art, 'apa', 1), '(Smith & Doe, 2021)')
assert.equal(C.inText(a('Lee, Ann\nKim, Bo\nRoe, Cy'), 'apa', 1), '(Lee et al., 2000)')
assert.equal(C.inText(art, 'mla', 1), '(Smith and Doe)')
assert.equal(C.inText(art, 'chicago', 1), '(Smith and Doe 2021)')
assert.equal(C.inText(art, 'ieee', 4), '[4]')

// validation
assert.ok(C.validateRef(C.blankRef('book')).length >= 4)
assert.deepEqual(C.validateRef(book), [])

// keys
assert.deepEqual(C.makeKeys([book, { ...book }, art]), ['smith2020art', 'smith2020artb', 'smith2021deep'])
assert.equal(C.makeKeys([{ ...C.blankRef('book'), authors: 'Müller, Jan', title: 'The Über-Test', year: '1999' }])[0], 'muller1999ubertest')

// BibTeX parse of tricky input
const tricky = `
% a comment line with @fake{entry,
@comment{ignored {nested} stuff}
@string{jan = "January"}
@Article{key1,
  author = {Smith, John and van der Berg, Anna and {World Health Organization} and Ann Lee},
  title = {Deep {Learning} for \\& Tests: {A} "Study"},
  journal = "Journal of {Things}",
  year = 2020,
  month = mar,
  pages = {10--20},
  volume = {5},
  number = {2},
  doi = {10.1/abc}
}
@book{key2,
  title = "A {quoted} book",
  author = "Doe, Jane",
  publisher = {Pub \\& Co},
  year = {1999}
}
@misc{web1, title={Site page}, url={https://example.com/x}, howpublished={Example}, date={2021-03-05}, urldate={2022-01-02}
}`
const parsed = C.parseBibtex(tricky)
assert.equal(parsed.length, 3)
assert.equal(parsed[0].type, 'article')
assert.equal(parsed[0].authors, 'Smith, John\nvan der Berg, Anna\n{World Health Organization}\nLee, Ann')
assert.equal(parsed[0].title, 'Deep Learning for & Tests: A "Study"')
assert.equal(parsed[0].container, 'Journal of Things')
assert.equal(parsed[0].year, '2020')
assert.equal(parsed[0].month, 'March')
assert.equal(parsed[0].pages, '10-20')
assert.equal(parsed[0].issue, '2')
assert.equal(parsed[1].publisher, 'Pub & Co')
assert.equal(parsed[1].title, 'A quoted book')
assert.equal(parsed[2].type, 'website')
assert.equal(parsed[2].year, '2021')
assert.equal(parsed[2].month, 'March')
assert.equal(parsed[2].day, '5')
assert.equal(parsed[2].accessed, '2022-01-02')

// round trip parse -> export -> parse
const strip = (rs) => rs.map((r) => ({ ...r, id: 0 }))
const out = C.exportBibtex(parsed)
assert.ok(out.includes('@article{smith2020deep,'))
assert.ok(out.includes('Pub \\& Co'))
assert.deepEqual(strip(C.parseBibtex(out)), strip(parsed))
// export of formatted library also round-trips
assert.deepEqual(strip(C.parseBibtex(C.exportBibtex([book, art]))), strip([book, art]).map((r) => ({ ...r, doi: r.doi, pages: r.pages })))
assert.equal(C.parseBibtex('@book{a, title = {X}, year = {2000}').length, 1) // missing closing brace
assert.equal(C.parseBibtex('@book{a, title = {X} year = {2000}}').length, 1)
assert.equal(C.parseBibtex('no entries here').length, 0)

// titles
assert.equal(C.titleCase('the art of war and peace'), 'The Art of War and Peace')
assert.equal(C.titleCase('using DNA with iPhone: a guide'), 'Using DNA with iPhone: A Guide')
assert.equal(C.sentenceCase('Deep Learning For Image Recognition'), 'Deep learning for image recognition')
assert.equal(C.sentenceCase('Life in Paris'), 'Life in Paris')

/* ---------- email signature ---------- */
assert.equal(E.esc(`<b>&"'`), '&lt;b&gt;&amp;&quot;&#39;')
assert.equal(E.normUrl('example.com/a'), 'https://example.com/a')
assert.equal(E.normUrl('http://example.com'), 'https://example.com')
assert.equal(E.normUrl('javascript:alert(1)'), '')
assert.equal(E.normUrl('JaVaScRiPt:alert(1)'), '')
assert.equal(E.normUrl('data:text/html,hi'), '')
assert.equal(E.normUrl('not a url'), '')
assert.equal(E.normUrl(''), '')

const sig = { ...E.SAMPLE, name: 'A <b> & "Q"', image: 'logo.example.com/l.png', socials: [{ label: 'X', url: 'x.com/a' }, { label: 'Bad', url: 'javascript:1' }] }
for (const layout of ['classic', 'split', 'compact', 'banner']) {
  const h = E.buildSignature({ ...sig, layout })
  assert.ok(!/class=/.test(h) && !/<div/.test(h), layout)
  assert.ok(h.includes('role="presentation"'), layout)
  assert.ok(h.includes('A &lt;b&gt; &amp; &quot;Q&quot;'), layout)
  assert.ok(h.includes('alex@northwind.example'), layout)
  assert.ok(h.includes('href="mailto:alex@northwind.example"'), layout)
  assert.ok(h.includes('href="https://x.com/a"'), layout)
  assert.ok(!h.includes('javascript'), layout)
  assert.ok(/<img [^>]*width="96" height="96"/.test(h) && h.includes('alt='), layout)
  assert.ok(!h.includes('<b>'), layout)
  const bare = E.buildSignature({ ...E.SAMPLE, layout, phone: '', mobile: '', address: '', socials: [], image: '' })
  assert.ok(!bare.includes('tel:') && !bare.includes('Harbor') && !bare.includes('<img') && !bare.includes('LinkedIn'), layout)
}
assert.ok(E.buildSignature({ ...E.SAMPLE, phone: '+1 (555) 010-2030' }).includes('href="tel:+15550102030"'))

/* ---------- tables ---------- */
const tb = {
  cells: [['Name', 'Qty', 'Note'], ['a|b', '10', '100% & $5'], ['x_y', '2.5', 'C:\\dir {a} #1 ~ ^']],
  align: ['l', 'r', 'c'],
  header: true,
}
assert.equal(T.toMarkdown(tb), [
  '| Name | Qty |       Note        |',
  '| ---- | --: | :---------------: |',
  '| a\\|b |  10 |     100% & $5     |',
  '| x_y  | 2.5 | C:\\dir {a} #1 ~ ^ |',
].join('\n'))
assert.equal(T.toAscii({ cells: [['h1', 'h2'], ['a', 'bb']], align: ['l', 'r'], header: true }), [
  '+----+----+',
  '| h1 | h2 |',
  '+====+====+',
  '| a  | bb |',
  '+----+----+',
].join('\n'))
assert.equal(T.toHtml({ cells: [['<h>', 'H2'], ['a&b', 'c']], align: ['l', 'c'], header: true }), [
  '<table>',
  '  <thead>',
  '    <tr>',
  '      <th>&lt;h&gt;</th>',
  '      <th style="text-align:center">H2</th>',
  '    </tr>',
  '  </thead>',
  '  <tbody>',
  '    <tr>',
  '      <td>a&amp;b</td>',
  '      <td style="text-align:center">c</td>',
  '    </tr>',
  '  </tbody>',
  '</table>',
].join('\n'))
const tex = T.toLatex(tb)
assert.ok(tex.startsWith('\\begin{tabular}{|l|r|c|}\n\\hline\n\\textbf{Name} & \\textbf{Qty} & \\textbf{Note} \\\\\n\\hline'))
assert.ok(tex.includes('100\\% \\& \\$5'))
assert.ok(tex.includes('C:\\textbackslash{}dir \\{a\\} \\#1 \\textasciitilde{} \\textasciicircum{}'))
assert.ok(tex.includes('x\\_y'))
assert.ok(tex.endsWith('\\hline\n\\end{tabular}'))
assert.equal(T.toCsv({ cells: [['a,b', 'say "hi"', 'plain'], ['x\ny', ' pad', '']], align: ['l', 'l', 'l'], header: true }), '"a,b","say ""hi""",plain\n"x\ny"," pad",')

// markdown round trip incl. escaped pipe and alignment
const md = T.toMarkdown(tb)
const back = T.parseTable(md)
assert.deepEqual(back.table.cells, tb.cells)
assert.deepEqual(back.table.align, tb.align)
assert.equal(T.toMarkdown(back.table), md)
// headerless markdown export still valid
assert.ok(T.toMarkdown({ ...tb, header: false }).split('\n')[0].replace(/[| ]/g, '') === '')

// csv / tsv import
assert.deepEqual(T.parseTable('a,b\n"c,1","d ""q"""\n').table.cells, [['a', 'b'], ['c,1', 'd "q"']])
assert.deepEqual(T.parseTable('a\tb\nc\td\n').table.cells, [['a', 'b'], ['c', 'd']])
assert.deepEqual(T.parseTable('a,b,c\n1,2').table.cells, [['a', 'b', 'c'], ['1', '2', '']])

// editing + paste + limits
const g = T.makeTable(2, 2)
const p = T.pasteAt(g, 1, 1, 'a\tb\nc\td\n')
assert.deepEqual(p.table.cells, [['', ''], ['', 'a', 'b'].slice(0, 3), ['', 'c', 'd']].map((r, i) => (i === 0 ? ['', '', ''] : r)))
assert.equal(T.pasteAt(g, 0, 0, 'single'), null)
assert.equal(T.pasteAt(T.makeTable(1, 1), 0, 0, 'x\ty\n' + 'a\tb\n'.repeat(120)).truncated, true)
assert.equal(T.rows(T.pasteAt(T.makeTable(1, 1), 0, 0, 'a\n'.repeat(150) + 'z\t').table), 100)
assert.equal(T.addRow(T.makeTable(100, 1), 0), null)
assert.equal(T.addCol(T.makeTable(1, 20), 0), null)
const mv = T.moveCol({ cells: [['a', 'b']], align: ['l', 'r'], header: true }, 0, 1)
assert.deepEqual([mv.cells[0], mv.align], [['b', 'a'], ['r', 'l']])
assert.equal(T.removeRow(T.makeTable(1, 1), 0).cells.length, 1)

console.log('OK')
