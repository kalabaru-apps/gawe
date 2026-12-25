/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { parseTable, toCsv, numericValue } from '../src/lib/data/table-io.ts'
import { diffTables, diffToCsv, keyError, numericDelta } from '../src/lib/data/table-diff.ts'
import { inferType, quoteIdent, sqlString, buildSql, isIsoDate } from '../src/lib/data/sql-export.ts'
import { firstLetter, bucket, sha256Hex, saltedHash, anonymize, checkOpts, FAKE_NAMES } from '../src/lib/data/anonymizer.ts'

// table-io
{
  const p = parseTable('id,name\n1,"Ana, S.H."\n2,', 'csv')
  assert.equal(p.ok, true)
  assert.deepEqual(p.table.headers, ['id', 'name'])
  assert.equal(p.table.rows.length, 2)
  assert.equal(p.table.rows[0].name, 'Ana, S.H.')
  assert.equal(p.table.rows[1].name, '')
  const j = parseTable('[{"a":1,"b":null,"c":{"x":1}}]', 'json')
  assert.deepEqual(j.table.headers, ['a', 'b', 'c'])
  assert.equal(j.table.rows[0].b, '')
  assert.equal(j.table.rows[0].c, '{"x":1}')
  assert.equal(parseTable('', 'csv').ok, false)
  assert.equal(parseTable('{"a":1}', 'json').ok, false)
  assert.equal(numericValue('1.000.000'), null)
  assert.equal(numericValue(' -3.5 '), -3.5)
  assert.equal(toCsv(p.table).split(/\r?\n/)[1], '1,"Ana, S.H."')
}

// table-diff: one added, one removed, one changed cell
{
  const a = parseTable('id,name,amount\n1,Ana,100\n2,Budi,200\n3,Cici,300', 'csv').table
  const b = parseTable('id,name,amount\n1,Ana,100\n2,Budi,250\n4,Dedi,400', 'csv').table
  assert.equal(keyError(a, b, ['id']), null)
  assert.match(keyError(a, b, ['nope']), /missing from table A/)
  const d = diffTables(a, b, ['id'])
  assert.deepEqual(d.added, [{ id: '4', name: 'Dedi', amount: '400' }])
  assert.deepEqual(d.removed, [{ id: '3', name: 'Cici', amount: '300' }])
  assert.equal(d.changed.length, 1)
  assert.deepEqual(d.changed[0].key, ['2'])
  assert.deepEqual(d.changed[0].cells, [{ column: 'amount', before: '200', after: '250', delta: 50 }])
  assert.equal(d.unchanged, 1)
  assert.equal(numericDelta('abc', '2'), null)
  const lines = diffToCsv(d, ['id']).split(/\r?\n/)
  assert.equal(lines.length, 4)
  assert.equal(lines[3], 'changed,2,amount,200,250,50')
  // composite key and duplicate keys (first row kept, duplicate counted)
  const dup = parseTable('k1,k2,v\nx,1,a\nx,1,b\ny,1,c', 'csv').table
  const d2 = diffTables(dup, dup, ['k1', 'k2'])
  assert.equal(d2.dupA, 1)
  assert.equal(d2.unchanged, 2)
}

// sql-export
{
  assert.equal(inferType(['1', '2', 'x']), 'TEXT')
  assert.equal(inferType(['1', '2', '3.5']), 'NUMERIC')
  assert.equal(inferType(['1', '2']), 'INTEGER')
  assert.equal(inferType(['', '5', '']), 'INTEGER')
  assert.equal(inferType(['2024-01-05', '2024-12-31']), 'DATE')
  assert.equal(inferType(['2024-02-30']), 'TEXT')
  assert.equal(inferType(['007', '12']), 'TEXT')
  assert.equal(inferType(['12345678901234567890']), 'NUMERIC')
  assert.equal(inferType(['', '']), 'TEXT')
  assert.equal(isIsoDate('2024-02-29'), true)
  assert.equal(quoteIdent('a"b', 'postgres'), '"a""b"')
  assert.equal(quoteIdent('a`b', 'mysql'), '`a``b`')
  assert.equal(sqlString("O'Brien", 'postgres'), "'O''Brien'")
  assert.equal(sqlString("O'Brien", 'sqlite'), "'O''Brien'")
  assert.equal(sqlString("C:\\dir's", 'mysql'), "'C:\\\\dir''s'")
  assert.equal(sqlString("C:\\dir's", 'postgres'), "'C:\\dir''s'")

  const t = parseTable("name,n\nO'Brien,3\n,4", 'csv').table
  const r = buildSql(t, { table: 'people', dialect: 'postgres', batchSize: 500, ddl: true })
  assert.equal(r.ok, true)
  assert.equal(r.sql, 'CREATE TABLE "people" (\n  "name" TEXT,\n  "n" INTEGER\n);\n\nINSERT INTO "people" ("name", "n") VALUES\n  (\'O\'\'Brien\', 3),\n  (NULL, 4);\n')
  const my = buildSql(t, { table: 'people', dialect: 'mysql', batchSize: 1, ddl: false })
  assert.equal(my.sql.split('INSERT INTO').length - 1, 2)
  assert.ok(my.sql.includes("VALUES\n  ('O''Brien', 3);"))
  assert.equal(buildSql(t, { table: '', dialect: 'sqlite', batchSize: 1, ddl: true }).ok, false)
  assert.equal(buildSql(t, { table: 'x', dialect: 'sqlite', batchSize: 0, ddl: true }).ok, false)
  assert.equal(buildSql(t, { table: 'x', dialect: 'sqlite', batchSize: 5, ddl: false }).rowCount, 2)
}

// anonymizer
{
  assert.equal(firstLetter('Budi'), 'B***')
  assert.equal(firstLetter(''), '')
  assert.equal(bucket('37', 10), '30 to <40')
  assert.equal(bucket('-3', 10), '-10 to <0')
  assert.equal(bucket('abc', 10), null)
  assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  assert.equal(await saltedHash('3171012001010001', 'pepper'), await saltedHash('3171012001010001', 'pepper'))
  assert.notEqual(await saltedHash('3171012001010001', 'pepper'), await saltedHash('3171012001010001', 'other'))
  assert.match(checkOpts({ salt: '', bucketWidth: 10, idPrefix: '' }, { a: 'hash' }), /salt/)
  assert.match(checkOpts({ salt: 's', bucketWidth: 0, idPrefix: '' }, {}), /Bucket/)
  assert.equal(FAKE_NAMES.length, 24)

  const t = parseTable('name,city,note,amount\nBudi,Jakarta,x,37\nAni,Bandung,y,abc\nBudi,Jakarta,z,5\n,Medan,w,12', 'csv').table
  const o = { salt: 's', bucketWidth: 10, idPrefix: 'C-' }
  const res = await anonymize(t, { name: 'fake-name', city: 'seq-id', note: 'drop', amount: 'bucket' }, o)
  assert.equal(res.table.rows.length, 4)
  assert.deepEqual(res.table.headers, ['name', 'city', 'amount'])
  assert.equal(res.table.rows[0].name, 'Andi Pratama')
  assert.equal(res.table.rows[1].name, 'Budi Santoso')
  assert.equal(res.table.rows[2].name, 'Andi Pratama')
  assert.equal(res.table.rows[3].name, '')
  assert.deepEqual(res.table.rows.map((r) => r.city), ['C-0001', 'C-0002', 'C-0001', 'C-0003'])
  assert.equal(res.table.rows[0].amount, '30 to <40')
  assert.equal(res.table.rows[1].amount, '')
  assert.equal(res.notes.length, 1)
  assert.ok(!('note' in res.table.rows[0]))

  const h = await anonymize(t, { city: 'hash' }, o)
  assert.equal(h.table.rows[0].city, await saltedHash('Jakarta', 's'))
  assert.equal(h.table.rows[0].city, h.table.rows[2].city)

  const many = parseTable('v\n' + Array.from({ length: 25 }, (_, i) => `p${i}`).join('\n'), 'csv').table
  const m = await anonymize(many, { v: 'fake-name' }, o)
  assert.equal(m.table.rows[24].v, 'Andi Pratama 2')
}

console.log('OK')
