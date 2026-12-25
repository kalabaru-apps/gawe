/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
// Checks for group p3-sheet-word. Pure functions only: no mammoth, tesseract or libheif at top level.
import assert from 'node:assert/strict'
import * as XLSX from 'xlsx'
import { describeSheet, sheetCsv, sheetJson, sheetMarkdown, gridToMarkdown, parseText, tableToWorkbook, workbookBytes, openFile, safeSheetName } from '../src/lib/data/xlsx.ts'
import { htmlToMarkdown, htmlToText } from '../src/lib/documents/docx-md.ts'

// --- xlsx: sheet to CSV quotes a comma inside a cell and a quote inside a cell
{
  const wb = tableToWorkbook({ header: ['name', 'note'], rows: [['Doe, J', 'say "hi"'], ['Ana', 'ok']] }, 'Data', false)
  assert.equal(sheetCsv(wb, 'Data'), 'name,note\n"Doe, J","say ""hi"""\nAna,ok')
}

// --- xlsx: CSV to workbook keeps leading zeros as text, round-trips numbers exactly
{
  const r = parseText('nik,jumlah,harga\n0123,12,1.50\n', 'csv')
  assert.equal(r.error, undefined)
  const wb = tableToWorkbook(r.table, 'Sheet 1')
  const ws = wb.Sheets['Sheet 1']
  assert.equal(ws.A2.v, '0123', 'leading zero kept as text')
  assert.equal(ws.B2.v, 12, 'integer becomes number')
  assert.equal(ws.C2.v, '1.50', '1.50 stays text so it does not become 1.5')
}

// --- xlsx: describe sheet counts rows, columns and formulas
{
  const ws = XLSX.utils.aoa_to_sheet([['a', 'b', 'c'], [1, 2, 3]])
  ws.D2 = { t: 'n', v: 6, f: 'SUM(A2:C2)' }
  ws['!ref'] = 'A1:D2'
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Calc')
  const info = describeSheet(wb, 'Calc')
  assert.equal(info.rowCount, 2)
  assert.equal(info.colCount, 4)
  assert.equal(info.formulaCount, 1)
  assert.deepEqual(info.preview[1], ['1', '2', '3', '6'])
}

// --- xlsx: JSON and Markdown export
{
  const wb = tableToWorkbook({ header: ['nama', 'kota'], rows: [['Ana', 'Jakarta'], ['Budi', 'Medan']] }, 'S')
  assert.deepEqual(JSON.parse(sheetJson(wb, 'S')), [{ nama: 'Ana', kota: 'Jakarta' }, { nama: 'Budi', kota: 'Medan' }])
  assert.equal(sheetMarkdown(wb, 'S'), '| nama | kota |\n| --- | --- |\n| Ana | Jakarta |\n| Budi | Medan |\n')
  assert.equal(gridToMarkdown([['x|y', 'a\nb']]), '| x\\|y | a b |\n| --- | --- |\n')
}

// --- xlsx: parse errors are plain strings, not throws
{
  assert.match(parseText('[{"a":1}', 'json').error, /Not valid JSON/)
  assert.match(parseText('{"a":1}', 'json').error, /array of objects/)
  assert.match(parseText('', 'csv').error, /Nothing to convert/)
  assert.equal(parseText('[{"a":1},{"b":"x"}]', 'json').table.header.join(), 'a,b')
}

// --- xlsx: write then read back gives the same CSV
{
  const wb = tableToWorkbook({ header: ['k', 'v'], rows: [['x, y', '5']] }, 'Round')
  const back = openFile('round.xlsx', workbookBytes(wb))
  assert.equal(sheetCsv(back, 'Round'), 'k,v\n"x, y",5')
}

// --- xlsx: sheet names are made safe for Excel
{
  assert.equal(safeSheetName('Data [2026]: a/b'), 'Data  2026   a b')
  assert.equal(safeSheetName(''), 'Sheet1')
  assert.equal(safeSheetName('x'.repeat(40)).length, 31)
}

// --- docx: HTML to Markdown on textbook input
{
  const html = '<h1>Title</h1><p>Hello <strong>bold</strong> and <em>it</em>.</p>'
    + '<ul><li><p>one</p></li><li><p>two</p><ul><li><p>nested</p></li></ul></li></ul>'
    + '<ol><li><p>a</p></li><li><p>b</p></li></ol>'
    + '<table><tr><th>H1</th><th>H2</th></tr><tr><td><p>x|y</p></td><td><p>z</p></td></tr></table>'
    + '<p><a href="https://example.id/x">link</a> &amp; &lt;done&gt;</p>'
  assert.equal(htmlToMarkdown(html), [
    '# Title',
    '',
    'Hello **bold** and *it*.',
    '',
    '- one',
    '- two',
    '  - nested',
    '',
    '1. a',
    '2. b',
    '',
    '| H1 | H2 |',
    '| --- | --- |',
    '| x\\|y | z |',
    '',
    '[link](https://example.id/x) & <done>',
    '',
  ].join('\n'))
}

// --- docx: escaping and images
{
  assert.equal(htmlToMarkdown('<p>Pasal 1 *penting* dan a_b</p>'), 'Pasal 1 \\*penting\\* dan a\\_b\n')
  assert.equal(htmlToMarkdown('<p><img src="data:image/png;base64,AAA" alt="logo"></p>'), '[image: logo]\n')
  assert.equal(htmlToMarkdown(''), '')
}

// --- docx: plain text keeps paragraphs and table cells on their own lines
{
  const txt = htmlToText('<h2>Judul</h2><p>Isi <strong>tebal</strong>.</p><table><tr><td>A</td><td>B</td></tr></table>')
  assert.equal(txt, 'Judul\n\nIsi tebal.\n\nA\tB\n')
}

console.log('OK')
