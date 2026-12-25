/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { parseCsv, parseJson, toCsv } from '../src/lib/data/table.ts'
import { clean, changeCase } from '../src/lib/data/clean.ts'
import { applyOp, applyOps, normalizeSpec, applySpec } from '../src/lib/data/columns.ts'
import { join, lookup, keyOf } from '../src/lib/data/join.ts'
import { checkIban, checkPhone, checkNik, checkNpwp, checkEmail, detectType, checkValue } from '../src/lib/data/validate.ts'

const YEAR = 2026
const base = { trim: false, dropBlank: false, keyCols: [], keepLast: false, ignoreCase: false, caseCol: null, caseMode: 'upper', filter: null }

// --- table: parse and write
{
  const p = parseCsv('a,b\n1,2\n')
  assert.deepEqual(p.table, { header: ['a', 'b'], rows: [['1', '2']] })
  const q = parseCsv('name,note\n"Doe, J","say ""hi"""\n')
  assert.deepEqual(q.table.rows, [['Doe, J', 'say "hi"']])
  assert.deepEqual(parseCsv('a,b,c\n1\n').table.rows, [['1', '', '']])
  assert.equal(parseCsv('a,b\n1,2\n\n').table.rows.length, 2, 'blank line kept as a row')
  assert.equal(parseCsv('a;b\n1;2\n').table.header.length, 2, 'semicolon delimiter detected')
  assert.equal(parseCsv('a,"b\n1,2\n').error, 'quotes', 'unclosed quote reported')
  assert.equal(toCsv({ header: ['a', 'b'], rows: [['x, y', 'he said "ok"']] }), 'a,b\r\n"x, y","he said ""ok"""')
  assert.deepEqual(parseJson('[{"a":1,"b":null},{"c":"x"}]').table, { header: ['a', 'b', 'c'], rows: [['1', '', ''], ['', '', 'x']] })
  assert.equal(parseJson('{"a":1}').error, 'json-shape')
  assert.equal(parseJson('[1,2').error, 'json')
}

// --- clean
{
  assert.equal(changeCase("ana o'brien-smith", 'title'), "Ana O'Brien-Smith")
  assert.equal(changeCase('hELLO', 'sentence'), 'Hello')
  const t = {
    header: ['name', 'email', 'amount'],
    rows: [[' Ana ', 'ana@x.id', '10'], ['', '', ''], ['Budi', 'budi@x.id', '5'], ['Ana', 'ANA@x.id', '10']],
  }
  const r = clean(t, { ...base, trim: true, dropBlank: true, keyCols: [0], ignoreCase: true })
  assert.deepEqual(r.table.rows, [['Ana', 'ana@x.id', '10'], ['Budi', 'budi@x.id', '5']])
  assert.deepEqual(r.stats, { rowsIn: 4, blankDropped: 1, filteredOut: 0, duplicatesDropped: 1, rowsOut: 2 })
  const last = clean(t, { ...base, trim: true, dropBlank: true, keyCols: [0], keepLast: true, ignoreCase: true })
  assert.equal(last.table.rows[1][1], 'ANA@x.id', 'keep last keeps final occurrence in place')
  const f = clean(t, { ...base, filter: { col: 2, op: 'gt', value: '7' } })
  assert.equal(f.stats.filteredOut, 2)
  assert.equal(f.table.rows.length, 2)
  const c = clean(t, { ...base, caseCol: 1, caseMode: 'upper' })
  assert.equal(c.table.rows[0][1], 'ANA@X.ID')
}

// --- columns
{
  const t = { header: ['name'], rows: [['a-b-c'], ['x']] }
  const s = applyOp(t, { kind: 'split', col: 0, delimiter: '-' }).table
  assert.deepEqual(s.header, ['name', 'name_1', 'name_2', 'name_3'])
  assert.deepEqual(s.rows, [['a-b-c', 'a', 'b', 'c'], ['x', 'x', '', '']])
  assert.equal(applyOp(t, { kind: 'split', col: 0, delimiter: '' }).error, 'delimiter')

  const m = applyOp({ header: ['first', 'last'], rows: [['Ana', 'Putri'], ['', 'Budi']] }, { kind: 'merge', cols: [0, 1], sep: ' ', name: 'full' }).table
  assert.deepEqual(m.rows, [['Ana', 'Putri', 'Ana Putri'], ['', 'Budi', 'Budi']])
  assert.equal(m.header[2], 'full')

  const rg = applyOp({ header: ['v'], rows: [['a   b']] }, { kind: 'regex', col: 0, pattern: '\\s+', flags: 'g', replacement: ' ' }).table
  assert.deepEqual(rg.rows, [['a b']])
  assert.equal(applyOp(t, { kind: 'regex', col: 0, pattern: '(', flags: '', replacement: '' }).error, 'pattern')

  const fl = applyOp({ header: ['k'], rows: [['1'], [''], ['2'], ['']] }, { kind: 'fill', col: 0 }).table
  assert.deepEqual(fl.rows, [['1'], ['1'], ['2'], ['2']])

  const chain = applyOps({ header: ['a'], rows: [['x-y']] }, [{ kind: 'split', col: 0, delimiter: '-' }, { kind: 'case', col: -1, mode: 'upper' }])
  assert.deepEqual(chain.table.rows, [['X-Y', 'X', 'Y']])

  const spec = normalizeSpec([{ from: 1, name: 'B', keep: true }, { from: 9, name: 'gone', keep: true }], ['a', 'b', 'c'])
  assert.deepEqual(spec, [{ from: 1, name: 'B', keep: true }, { from: 0, name: 'a', keep: true }, { from: 2, name: 'c', keep: true }])
  const out = applySpec({ header: ['a', 'b', 'c'], rows: [['1', '2', '3']] }, [{ from: 1, name: 'B', keep: true }, { from: 0, name: 'a', keep: false }, { from: 2, name: 'c', keep: true }])
  assert.deepEqual(out, { header: ['B', 'c'], rows: [['2', '3']] })
}

// --- join
{
  const A = { header: ['id', 'name'], rows: [['1', 'Ana'], ['2', 'Budi'], ['', 'Blank'], ['4', 'Dewi']] }
  const B = { header: ['id', 'city'], rows: [['1', 'Jakarta'], ['3', 'Medan'], ['1', 'Bandung'], ['', 'X']] }
  const o = { keyA: [0], keyB: [0], ignoreCase: false }
  const inner = join(A, B, 'inner', o)
  assert.deepEqual(inner.table.header, ['id', 'name', 'id_2', 'city'])
  assert.equal(inner.table.rows.length, 2)
  assert.deepEqual(inner.table.rows[0], ['1', 'Ana', '1', 'Jakarta'])
  assert.equal(join(A, B, 'left', o).table.rows.length, 5)
  assert.equal(join(A, B, 'right', o).table.rows.length, 4)
  assert.equal(join(A, B, 'full', o).table.rows.length, 7)
  assert.equal(inner.stats.matchedA, 1)
  assert.equal(inner.stats.unmatchedB, 2)
  assert.equal(join(A, B, 'inner', { keyA: [], keyB: [], ignoreCase: false }).error, 'keys')
  const lk = lookup(A, B, { ...o, valueCol: 1, fallback: 'N/A', newName: 'city' })
  assert.deepEqual(lk.table.rows.map((r) => r[2]), ['Jakarta', 'N/A', 'N/A', 'N/A'])
  assert.deepEqual(lk.stats, { found: 1, missing: 3, duplicateKeys: 1 })
  assert.equal(keyOf(['Ana '], [0], true), '["ana"]')
  assert.equal(keyOf(['Ana '], [0], false), '["Ana"]')
  assert.equal(keyOf(['  '], [0], false), null, 'blank key never matches')
}

// --- validate
{
  assert.deepEqual(checkIban('GB82 WEST 1234 5698 7654 32'), { type: 'iban', valid: true, normalized: 'GB82WEST12345698765432', reason: 'ok', detail: 'GB' })
  assert.equal(checkIban('GB82WEST12345698765433').reason, 'ibanChecksum')
  assert.equal(checkIban('GB82WEST1234569876543').reason, 'ibanLength')
  assert.equal(checkIban('12WEST12345698765432').reason, 'ibanChars')

  const ph = checkPhone('+62 812-3456-7890')
  assert.equal(ph.valid, true)
  assert.equal(ph.normalized, '6281234567890')
  assert.equal(checkPhone('0812 3456 7890').normalized, '6281234567890')
  assert.equal(checkPhone('+62 (0)812 3456 7890').normalized, '6281234567890')
  assert.equal(checkPhone('812 3456 7890').reason, 'phonePrefix')
  assert.equal(checkPhone('021-5555-1234').reason, 'phonePrefix')
  assert.equal(checkPhone('+62 8').reason, 'phoneLength')
  assert.equal(checkPhone('08ab').reason, 'phoneDigits')

  const nik = checkNik('3171011203850001', YEAR)
  assert.deepEqual([nik.valid, nik.normalized, nik.detail], [true, '3171011203850001', '1985-03-12 male 3171'])
  assert.equal(checkNik('3171015203850001', YEAR).detail, '1985-03-12 female 3171')
  assert.equal(checkNik('3171013203850001', YEAR).reason, 'nikDay')
  assert.equal(checkNik('3171013002000001', YEAR).reason, 'nikDate')
  assert.equal(checkNik('3171011203850000', YEAR).reason, 'nikSerial')
  assert.equal(checkNik('317101120385000', YEAR).reason, 'nikLength')
  assert.equal(checkNik('317101120385000a', YEAR).reason, 'nikDigits')

  const np = checkNpwp('01.234.567.8-901.234')
  assert.deepEqual([np.valid, np.normalized, np.detail], [true, '012345678901234', '01.234.567.8-901.234'])
  assert.equal(checkNpwp('12345').reason, 'npwpLength')

  assert.equal(checkEmail('ana@x.id').valid, true)
  assert.equal(checkEmail('ana@x').valid, false)
  assert.equal(checkEmail('ana @x.id').valid, false)

  assert.equal(detectType('+62 812'), 'phone')
  assert.equal(detectType('0812-3456-7890'), 'phone')
  assert.equal(detectType('GB82 WEST 1234 5698 7654 32'), 'iban')
  assert.equal(detectType('3171011203850001'), 'nik')
  assert.equal(detectType('012345678901234'), 'npwp')
  assert.equal(detectType('a@b.co'), 'email')
  assert.equal(detectType('hello'), null)
  assert.equal(checkValue('', 'auto', YEAR).reason, 'empty')
  assert.equal(checkValue('hello', 'auto', YEAR).reason, 'unknown')
  assert.equal(checkValue('3171011203850001', 'nik', YEAR).valid, true)
}

console.log('OK')
