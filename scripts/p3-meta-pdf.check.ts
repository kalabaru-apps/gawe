/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { cleanCoreXml, cleanAppXml, cleanDocumentXml, cleanPackage, readProps, resolveTarget } from '../src/lib/privacy/office.ts'
import { groupLines, pageText, pagesToTxt, pagesToMd, escapeMdLine } from '../src/lib/pdf/text.ts'

// --- Office: core.xml blanks text, keeps shell ---
const CORE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="x" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Rahasia Q3</dc:title><dc:subject></dc:subject><dc:creator>Budi Santoso</dc:creator><cp:keywords>draft, merger</cp:keywords><dc:description>Catatan internal</dc:description><cp:lastModifiedBy>Ani &amp; Co</cp:lastModifiedBy><cp:revision>7</cp:revision><dcterms:created xsi:type="dcterms:W3CDTF">2025-01-02T03:04:05Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2025-02-03T04:05:06Z</dcterms:modified></cp:coreProperties>'
const before = readProps({ 'docProps/core.xml': CORE })
assert.equal(before.creator, 'Budi Santoso')
assert.equal(before.lastModifiedBy, 'Ani & Co')
const core = cleanCoreXml(CORE)
assert.equal(core.cleared.length, 8, 'eight non-empty core fields cleared (subject was already empty)')
assert.ok(core.xml.includes('<dc:creator></dc:creator>'))
assert.ok(core.xml.includes('<cp:coreProperties'), 'root shell kept')
assert.ok(!core.xml.includes('Budi'))
const after = readProps({ 'docProps/core.xml': core.xml })
assert.equal(after.title, '')
assert.equal(after.lastModifiedBy, '')
assert.equal(after.created, '')

// --- Office: app.xml Company and Manager ---
const APP = '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application><Company>Kantor Hukum Contoh</Company><Manager>Siti</Manager></Properties>'
const app = cleanAppXml(APP)
assert.equal(app.cleared.length, 2)
assert.ok(app.xml.includes('<Application>Microsoft Excel</Application>'), 'other fields untouched')
assert.ok(app.xml.includes('<Company></Company>'))

// --- Office: document.xml tracked changes, hidden text, comments ---
const DOC = '<w:p><w:r><w:t>Keep </w:t></w:r><w:ins w:id="1" w:author="Ani"><w:r><w:t>new</w:t></w:r></w:ins><w:del w:id="2" w:author="Budi"><w:r><w:delText>old</w:delText></w:r></w:del><w:r><w:rPr><w:vanish/></w:rPr><w:t>secret</w:t></w:r><w:commentRangeStart w:id="0"/><w:r><w:t>this</w:t></w:r><w:commentRangeEnd w:id="0"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="0"/></w:r></w:p>'
const d = cleanDocumentXml(DOC)
assert.equal(d.xml, '<w:p><w:r><w:t>Keep </w:t></w:r><w:r><w:t>new</w:t></w:r><w:r><w:t>this</w:t></w:r></w:p>')
assert.deepEqual([d.ins, d.del, d.vanish, d.comments], [1, 1, 1, 3])

const mark = cleanDocumentXml('<w:p><w:pPr><w:rPr><w:del w:id="9" w:author="x"/></w:rPr></w:pPr></w:p>')
assert.equal(mark.xml, '<w:p><w:pPr><w:rPr></w:rPr></w:pPr></w:p>')
assert.equal(mark.del, 1)

const shown = cleanDocumentXml('<w:r><w:rPr><w:vanish w:val="0"/></w:rPr><w:t>shown</w:t></w:r>')
assert.equal(shown.vanish, 0, 'vanish val=0 is not hidden')
assert.ok(shown.xml.includes('shown'))

// --- Office: relationship target resolution ---
assert.equal(resolveTarget('word/', '../docProps/core.xml'), 'docProps/core.xml')
assert.equal(resolveTarget('', '/docProps/x.xml'), 'docProps/x.xml')
assert.equal(resolveTarget('word/', 'comments.xml'), 'word/comments.xml')

// --- Office: whole-package pass ---
const names = ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/_rels/document.xml.rels', 'word/comments.xml', 'word/commentsExtended.xml', 'docProps/core.xml', 'docProps/app.xml', 'docProps/custom.xml', 'docProps/thumbnail.jpeg', 'word/media/image1.png']
const texts = {
  '[Content_Types].xml': '<Types><Override PartName="/word/document.xml" ContentType="a"/><Override PartName="/word/comments.xml" ContentType="b"/><Override PartName="/docProps/custom.xml" ContentType="c"/></Types>',
  '_rels/.rels': '<Relationships><Relationship Id="r1" Type="t/officeDocument" Target="word/document.xml"/><Relationship Id="r2" Type="t/thumbnail" Target="docProps/thumbnail.jpeg"/><Relationship Id="r3" Type="t/custom-properties" Target="docProps/custom.xml"/></Relationships>',
  'word/document.xml': DOC,
  'word/_rels/document.xml.rels': '<Relationships><Relationship Id="r1" Type="t/comments" Target="comments.xml"/><Relationship Id="r2" Type="t/styles" Target="styles.xml"/><Relationship Id="r3" Type="t/hyperlink" Target="https://example.com/comments.xml" TargetMode="External"/></Relationships>',
  'word/comments.xml': '<w:comments/>',
  'word/commentsExtended.xml': '<w15:commentsEx/>',
  'docProps/core.xml': CORE,
  'docProps/app.xml': APP,
  'docProps/custom.xml': '<Properties/>',
}
const pkg = cleanPackage(texts, names)
assert.deepEqual([...pkg.removed].sort(), ['docProps/custom.xml', 'docProps/thumbnail.jpeg', 'word/comments.xml', 'word/commentsExtended.xml'].sort())
assert.equal(pkg.texts['word/comments.xml'], undefined)
assert.equal(pkg.texts['docProps/custom.xml'], undefined)
assert.ok(!pkg.texts['word/_rels/document.xml.rels'].includes('Target="comments.xml"'), 'internal comments rel removed')
assert.ok(pkg.texts['word/_rels/document.xml.rels'].includes('styles.xml'))
assert.ok(pkg.texts['word/_rels/document.xml.rels'].includes('https://example.com/comments.xml'))
assert.ok(!pkg.texts['_rels/.rels'].includes('thumbnail'))
assert.ok(!pkg.texts['_rels/.rels'].includes('custom'))
assert.ok(pkg.texts['_rels/.rels'].includes('word/document.xml'))
assert.ok(!pkg.texts['[Content_Types].xml'].includes('comments'))
assert.ok(!pkg.texts['[Content_Types].xml'].includes('custom'))
assert.ok(pkg.texts['[Content_Types].xml'].includes('/word/document.xml'))
assert.equal(readProps(pkg.texts).creator, '')
assert.equal(pkg.texts['word/document.xml'], d.xml)
const reportTotal = (label) => pkg.report.filter((r) => r.action.includes(label)).reduce((n, r) => n + r.count, 0)
assert.equal(reportTotal('comment anchors'), 3)
assert.equal(reportTotal('tracked deletions'), 1)
assert.equal(reportTotal('hidden text'), 1)

// --- PDF: line grouping (PDF y grows upward) ---
const runs = [
  { str: 'Hello', x: 72, y: 700, width: 30, height: 12 },
  { str: 'world', x: 106, y: 700, width: 30, height: 12 },
  { str: 'Second', x: 72, y: 684, width: 40, height: 12 },
  { str: 'line', x: 116, y: 684.5, width: 20, height: 12 },
  { str: 'end', x: 300, y: 701, width: 20, height: 12 },
  { str: '', x: 0, y: 0, width: 0, height: 0 },
]
assert.deepEqual(groupLines(runs), ['Hello world end', 'Second line'])
assert.deepEqual(groupLines([
  { str: 'Foo', x: 10, y: 500, width: 20, height: 10 },
  { str: 'bar', x: 30, y: 500, width: 20, height: 10 },
]), ['Foobar'], 'touching runs join with no space')
assert.deepEqual(groupLines([
  { str: 'a ', x: 0, y: 500, width: 5, height: 10 },
  { str: 'b', x: 20, y: 500, width: 5, height: 10 },
]), ['a b'], 'no double space when run already ends with space')
assert.deepEqual(groupLines([
  { str: 'Low', x: 10, y: 100, width: 20, height: 10 },
  { str: 'Top', x: 10, y: 300, width: 20, height: 10 },
]), ['Top', 'Low'], 'higher y first')

const p3 = pageText(3, runs)
assert.equal(p3.page, 3)
assert.equal(p3.empty, false)
assert.equal(pageText(4, [{ str: '.', x: 0, y: 0, width: 2, height: 10 }]).empty, true, 'one dot counts as no text')

// --- PDF: TXT and Markdown output ---
const pages = [
  { page: 1, text: 'A', empty: false },
  { page: 2, text: '', empty: true },
  { page: 3, text: 'C', empty: false },
]
assert.equal(pagesToTxt(pages, false), '--- Page 1 ---\nA\n\n--- Page 3 ---\nC\n')
assert.equal(pagesToMd(pages, false), '## Page 1\n\nA\n\n## Page 3\n\nC\n')
assert.ok(pagesToTxt(pages, true).includes('--- Page 2 ---'), 'keep empty pages keeps the heading')
assert.equal(escapeMdLine('- 2024 total'), '\\- 2024 total')
assert.equal(escapeMdLine('1. item'), '1\\. item')
assert.equal(escapeMdLine('plain line'), 'plain line')

console.log('OK')
