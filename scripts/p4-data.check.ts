/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { evaluateSheet, displayValue, parseFormula, FormulaSyntaxError, excelRound, matchesCriterion, toCsvText, colLetters, colToNum, parseAddr } from '../src/lib/data/formula.ts'
import { explainFormula, translateFormula, switchSeparators } from '../src/lib/data/formula-explain.ts'
import { parseJsonl, parseJsonlSlice, splitLines, collectFields, rowsToCsv, matchesText } from '../src/lib/data/jsonl.ts'
import { normalizeName, jaroWinkler, jaro, tokenSetRatio, scoreNames, matchLists, findDuplicates } from '../src/lib/data/fuzzy.ts'

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `expected ${b}, got ${a}`)
const val = (cells, addr) => evaluateSheet(cells).values[addr]
const show = (cells, addr) => displayValue(val(cells, addr))

// ---- addresses
assert.equal(colLetters(1), 'A')
assert.equal(colLetters(26), 'Z')
assert.equal(colLetters(27), 'AA')
assert.equal(colLetters(16384), 'XFD')
assert.equal(colToNum('XFD'), 16384)
assert.deepEqual(parseAddr('b7'), { row: 7, col: 2 })
assert.equal(parseAddr('7B'), null)

// ---- arithmetic and precedence
assert.equal(show({ A1: '=1+2*3' }, 'A1'), '7')
assert.equal(show({ A1: '=(1+2)*3' }, 'A1'), '9')
assert.equal(show({ A1: '=-2^2' }, 'A1'), '4')
assert.equal(show({ A1: '=2^3^2' }, 'A1'), '64')
assert.equal(show({ A1: '=10/4' }, 'A1'), '2.5')
assert.equal(show({ A1: '="a"&"b"&1' }, 'A1'), 'ab1')
assert.equal(show({ A1: '=1+1<3' }, 'A1'), 'TRUE')
assert.equal(show({ A1: '=1/0' }, 'A1'), '#DIV/0!')
assert.equal(show({ A1: '=0^-1' }, 'A1'), '#DIV/0!')
assert.equal(show({ A1: '=A1+1' }, 'A1'), '#CYCLE!')
assert.equal(show({ A1: 'x', A2: '=A1+1' }, 'A2'), '#VALUE!')
assert.equal(show({ A1: '=$B$1+1', B1: '5' }, 'A1'), '6')

// ---- ranges and aggregate functions
const nums = { A1: '10', A2: '20', A3: '30', A4: 'x', A5: '' }
assert.equal(show({ ...nums, B1: '=SUM(A1:A3)' }, 'B1'), '60')
assert.equal(show({ ...nums, B1: '=SUM(A1:A4)' }, 'B1'), '60')
assert.equal(show({ ...nums, B1: '=SUM(A1,A2,5)' }, 'B1'), '35')
assert.equal(show({ ...nums, B1: '=AVERAGE(A1:A3)' }, 'B1'), '20')
assert.equal(show({ ...nums, B1: '=AVERAGE(A4:A5)' }, 'B1'), '#DIV/0!')
assert.equal(show({ ...nums, B1: '=MIN(A1:A3)' }, 'B1'), '10')
assert.equal(show({ ...nums, B1: '=MAX(A1:A3)' }, 'B1'), '30')
assert.equal(show({ ...nums, B1: '=MIN(A4:A5)' }, 'B1'), '0')
assert.equal(show({ ...nums, B1: '=COUNT(A1:A5)' }, 'B1'), '3')
assert.equal(show({ ...nums, B1: '=COUNTA(A1:A5)' }, 'B1'), '4')
assert.equal(show({ ...nums, B1: '=SUM(A1:A3)/0' }, 'B1'), '#DIV/0!')
assert.equal(show({ A1: '=SUM(1/0)' }, 'A1'), '#DIV/0!')
assert.equal(show({ A1: '=SUM(A2:A3)', A2: '=1/0', A3: '1' }, 'A1'), '#DIV/0!')

// ---- logic
assert.equal(show({ A1: '5', B1: '=IF(A1>3,"big","small")' }, 'B1'), 'big')
assert.equal(show({ A1: '5', B1: '=IF(A1>9,"big","small")' }, 'B1'), 'small')
assert.equal(show({ A1: '1', B1: '=IF(A1>9,1/0,2)' }, 'B1'), '2') // lazy: unused branch not evaluated
assert.equal(show({ A1: '=IF(FALSE,1)' }, 'A1'), 'FALSE')
assert.equal(show({ A1: '=AND(TRUE,1>0)' }, 'A1'), 'TRUE')
assert.equal(show({ A1: '=AND(TRUE,FALSE)' }, 'A1'), 'FALSE')
assert.equal(show({ A1: '=OR(FALSE,1=2)' }, 'A1'), 'FALSE')
assert.equal(show({ A1: '=OR(FALSE,2=2)' }, 'A1'), 'TRUE')

// ---- ROUND (half away from zero, Excel style)
assert.equal(excelRound(2.675, 2), 2.68)
assert.equal(excelRound(-2.5, 0), -3)
assert.equal(excelRound(1234.5678, -2), 1200)
assert.equal(show({ A1: '=ROUND(2.5,0)' }, 'A1'), '3')

// ---- lookup
const lk = { D1: 'apel', E1: '1', D2: 'Jeruk', E2: '2', D3: '', E3: '' }
assert.equal(show({ ...lk, A1: '=VLOOKUP("jeruk",D1:E3,2)' }, 'A1'), '2')
assert.equal(show({ ...lk, A1: '=VLOOKUP("mangga",D1:E3,2)' }, 'A1'), '#N/A')
assert.equal(show({ ...lk, A1: '=VLOOKUP("apel",D1:E3,3)' }, 'A1'), '#REF!')
assert.equal(show({ ...lk, A1: '=VLOOKUP("apel",D1:E3,0)' }, 'A1'), '#VALUE!')
assert.equal(show({ ...lk, A1: '=VLOOKUP("apel",D1:E3,2,FALSE)' }, 'A1'), '1')
assert.equal(show({ ...lk, A1: '=VLOOKUP(1,D1:E3,2)' }, 'A1'), '#N/A') // number does not match text key

// ---- criteria
const crit = { A1: '3', A2: '7', A3: '12', A4: 'abc', A5: '7' }
assert.equal(show({ ...crit, B1: '=COUNTIF(A1:A5,7)' }, 'B1'), '2')
assert.equal(show({ ...crit, B1: '=COUNTIF(A1:A5,">5")' }, 'B1'), '3')
assert.equal(show({ ...crit, B1: '=COUNTIF(A1:A5,"<>7")' }, 'B1'), '3')
assert.equal(show({ ...crit, B1: '=COUNTIF(A1:A5,"abc")' }, 'B1'), '1')
assert.equal(show({ ...crit, B1: '=COUNTIF(A1:A5,"<>abc")' }, 'B1'), '4')
assert.equal(show({ ...crit, B1: '=SUMIF(A1:A3,">=7")' }, 'B1'), '19')
assert.equal(show({ ...crit, B1: '=SUMIF(A4:A5,"abc",A1:A2)' }, 'B1'), '3')
assert.equal(matchesCriterion(5, '>5'), false)
assert.equal(matchesCriterion('x', '>5'), false)

// ---- text
assert.equal(show({ A1: '=CONCAT("a",1,TRUE)' }, 'A1'), 'a1TRUE')
assert.equal(show({ A1: '=LEN("hello")' }, 'A1'), '5')
assert.equal(show({ A1: '=UPPER("ab c")' }, 'A1'), 'AB C')
assert.equal(show({ A1: '=LOWER("AB C")' }, 'A1'), 'ab c')
assert.equal(show({ A1: '=CONCAT(B1:B2)', B1: 'x', B2: 'y' }, 'A1'), 'xy')

// ---- errors
assert.equal(show({ A1: '=NOPE(1)' }, 'A1'), '#NAME?')
assert.equal(show({ A1: '=FOO' }, 'A1'), '#NAME?')
assert.equal(show({ A1: '=ZZZ99999' }, 'A1'), '#REF!')
assert.equal(show({ A1: '=XFE1' }, 'A1'), '#REF!')
assert.equal(show({ A1: '=A1048577' }, 'A1'), '#REF!')
assert.equal(show({ A1: '=AZ1' }, 'A1'), '0')
assert.equal(show({ A1: '=A1:A1048577' }, 'A1'), '#REF!')
assert.equal(show({ A1: '=SUM(A1)' }, 'A1'), '#CYCLE!')
assert.throws(() => parseFormula('=(1+2'), FormulaSyntaxError)
assert.throws(() => parseFormula('="open'), FormulaSyntaxError)
assert.throws(() => parseFormula('=1 2'), FormulaSyntaxError)
assert.ok(evaluateSheet({ A1: '=(1+2' }).errors.A1)

// ---- cycle detection
const cyc = evaluateSheet({ A1: '=B1', B1: '=C1', C1: '=A1', D1: '=A1+1', E1: '=1+1' })
assert.deepEqual(cyc.cyclic, ['A1', 'B1', 'C1'])
assert.equal(displayValue(cyc.values.A1), '#CYCLE!')
assert.equal(displayValue(cyc.values.B1), '#CYCLE!')
assert.equal(displayValue(cyc.values.C1), '#CYCLE!')
assert.equal(displayValue(cyc.values.D1), '#CYCLE!')
assert.equal(displayValue(cyc.values.E1), '2')
const cycRange = evaluateSheet({ A1: '=SUM(A2:A3)', A2: '=A1', A3: '4' })
assert.equal(displayValue(cycRange.values.A1), '#CYCLE!')
assert.deepEqual(evaluateSheet({ A1: '=B1', B1: '=A1+0' }).cyclic, ['A1', 'B1'])
assert.deepEqual(evaluateSheet({ A1: '=A1' }).cyclic, ['A1'])
assert.deepEqual(evaluateSheet({ A1: '=B1+1', B1: '2' }).cyclic, [])
assert.deepEqual(evaluateSheet({ A1: '=SUM(A1:A3)', A2: '1' }).cyclic, ['A1'])

// precedents
assert.deepEqual(evaluateSheet({ A1: '=SUM(B1:B3)+C2' }).precedents.A1, ['B1:B3', 'C2'])

// ---- explainer
assert.deepEqual(translateFormula('=SUM(A1:A3)+AVERAGE(B1)', 'id').text, '=JUMLAH(A1:A3)+RATA-RATA(B1)')
assert.equal(translateFormula('=JUMLAH(A1)', 'en').text, '=SUM(A1)')
assert.equal(translateFormula('=IF(A1>1,"SUM(x)",TODAY())', 'id').text, '=JIKA(A1>1,"SUM(x)",HARI.INI())')
assert.equal(translateFormula('=IF(A1>1,"SUM(x)",TODAY())', 'id').text.includes('"SUM(x)"'), true)
assert.equal(translateFormula('=VLOOKUP(A1,B:C,2)', 'id').text, '=VLOOKUP(A1,B:C,2)')
assert.deepEqual(translateFormula('=FOOBAR(1)', 'id').unknown, ['FOOBAR'])
assert.equal(switchSeparators('=IF(A1>1,"a,b",2)', ';'), '=IF(A1>1;"a,b";2)')
assert.equal(switchSeparators('=IF(A1>1;"a;b";2)', ','), '=IF(A1>1,"a;b",2)')
const ex = explainFormula('=ROUND(SUM(A1:A3)/3,2)', 'en')
assert.equal(ex.steps.length, 3)
assert.ok(ex.steps[0].includes('SUM') && ex.steps[0].includes('range A1:A3 (3 cells)'))
assert.ok(ex.steps[2].includes('ROUND'))
const exId = explainFormula('=JIKA(A1>0,"ya","tidak")', 'id')
assert.ok(exId.steps[1].startsWith('2. JIKA('))
assert.ok(explainFormula('=(1+', 'en').error)

// ---- JSONL
const bad = parseJsonl('{"a":1}\n{"a":\n\n{"a":3}\r\n')
assert.equal(bad.rows.length, 2)
assert.equal(bad.errors.length, 1)
assert.equal(bad.errors[0].line, 2)
assert.ok(bad.errors[0].message.length > 0)
assert.equal(bad.rows[1].line, 4)
assert.equal(bad.rows[1].value.a, 3)
const lines = splitLines('x\n{"b":1}\n')
const s1 = parseJsonlSlice(lines, 0, 1)
assert.equal(s1.errors.length, 1)
assert.equal(parseJsonlSlice(lines, 1, 5).rows[0].line, 2)
assert.deepEqual(collectFields(parseJsonl('{"a":1,"o":{"x":2}}').rows), ['a', 'o', 'o.x'])
assert.equal(matchesText(parseJsonl('{"msg":"Login OK"}').rows[0], 'login'), true)
assert.equal(rowsToCsv(parseJsonl('{"a":"x,y","b":{"c":1}}').rows, ['a', 'b.c']), 'a,b.c\r\n"x,y",1')
// large file: 50k lines parsed in slices without error
const big = Array.from({ length: 50000 }, (_, i) => JSON.stringify({ i })).join('\n')
const bl = splitLines(big)
let got = 0
for (let off = 0; off < bl.length; off += 2000) got += parseJsonlSlice(bl, off, 2000).rows.length
assert.equal(got, 50000)

// ---- fuzzy
assert.equal(normalizeName('PT. Maju Jaya, Tbk'), 'maju jaya')
assert.equal(normalizeName('Bpk Budi Santoso S.H.'), 'budi santoso')
assert.equal(normalizeName('Ibu Ñúñez'), 'nunez')
near(jaro('MARTHA', 'MARHTA'), 0.944, 0.001)
near(Math.round(jaroWinkler('MARTHA', 'MARHTA') * 1000) / 1000, 0.961)
assert.equal(jaroWinkler('abc', 'abc'), 1)
assert.equal(jaroWinkler('abc', 'xyz'), 0)
assert.equal(tokenSetRatio('budi santoso', 'santoso budi'), 100)
assert.equal(scoreNames('Budi Santoso', 'Santoso, Budi'), 1)
assert.ok(scoreNames('Budi Santoso', 'Budi Santosa') > 0.9)
assert.ok(scoreNames('Budi Santoso', 'Siti Aminah') < 0.6)
const ml = matchLists(['PT Maju Jaya', 'Ana Putri'], ['Maju Jaya Tbk', 'Citra'], 0.85)
assert.equal(ml.length, 1)
assert.equal(ml[0].ia, 0)
assert.equal(ml[0].ib, 0)
const dup = findDuplicates(['Ana Putri', 'Ana Puteri', 'Budi'], 0.8)
assert.equal(dup.length, 1)
assert.deepEqual([dup[0].ia, dup[0].ib], [0, 1])
assert.equal(toCsvText([['a', 'b,c']]), 'a,"b,c"')

console.log('OK')
