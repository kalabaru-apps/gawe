/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/lifestyle-c.check.ts   (Node 22.6+ strips types natively)
import { atServings } from '../src/lib/lifestyle/recipes.ts'
import assert from 'node:assert/strict'
import { textToBraille, brailleToText, dotsToLetter, toNato } from '../src/lib/lifestyle/braille.ts'
import { humanAge, rer, dailyKcal, cupsPerDay, chocolateRisk } from '../src/lib/lifestyle/pet.ts'
import { toDayNum, stayDays, windowCount, firstViolation, earliestNewStart, passportOk, fromDayNum } from '../src/lib/lifestyle/schengen.ts'
import { toGrams, subtotals, categoryTotals, groupByCategory, packedProgress } from '../src/lib/lifestyle/packlist.ts'
import { parseQuantity, formatQuantity, scaleRecipe, mergeGrocery } from '../src/lib/lifestyle/recipes.ts'
import { generateChecklist, COUNTRIES } from '../src/lib/lifestyle/travelkit.ts'

// Braille
assert.equal(textToBraille('a'), '\u2801')
assert.equal(textToBraille('b'), '\u2803')
assert.equal(textToBraille('1'), '\u283C\u2801')
assert.equal(brailleToText('\u283C\u2801'), '1')
assert.equal(brailleToText(textToBraille('hello world 42')), 'hello world 42')
assert.equal(brailleToText(textToBraille('Yes, it?')), 'yes, it?')
assert.equal(brailleToText('x\u2801\u2803'), 'ab')
assert.equal(dotsToLetter('12'), 'b')
assert.equal(dotsToLetter('13456'), 'y')
assert.equal(dotsToLetter(''), undefined)
assert.deepEqual(toNato('ab1'), ['alpha', 'bravo', 'one'])

// Pet
assert.equal(humanAge('dog', 1), 15)
assert.equal(humanAge('cat', 2), 24)
assert.equal(humanAge('dog', 3), 28)
assert.ok(Math.abs(rer(10) - 393.64) < 0.01)
const dk = dailyKcal(10, 'dog', 'neutered')
assert.equal(dk.multiplier, 1.6)
assert.equal(cupsPerDay(630.5, 350), 1.75)
assert.equal(chocolateRisk('dark', 10, 10).band, 'low')
assert.equal(chocolateRisk('milk', 200, 10).band, 'moderate') // 40 mg/kg is still moderate
assert.equal(chocolateRisk('baking', 50, 10).band, 'high')

// Schengen: one violation case
const big = [{ entry: '2024-01-01', exit: '2024-03-30' }] // 90 days exactly
assert.equal(windowCount(stayDays(big), toDayNum('2024-03-30')), 90)
assert.equal(firstViolation(stayDays(big)), null)
const over = [...big, { entry: '2024-04-01', exit: '2024-04-01' }]
assert.equal(firstViolation(stayDays(over)), '2024-04-01')
assert.equal(windowCount(stayDays(over), toDayNum('2024-04-01')), 91)
const s = earliestNewStart(stayDays(over), toDayNum('2024-04-02'))
assert.notEqual(s, null)
assert.ok(s >= toDayNum('2024-04-02'))
const withNew = [...big, { entry: fromDayNum(s), exit: fromDayNum(s + 89) }]
assert.equal(firstViolation(stayDays(withNew)), null)
assert.equal(toDayNum('2024-02-30'), null)

// Schengen: clean case
const clean = [{ entry: '2024-01-01', exit: '2024-01-30' }, { entry: '2024-06-01', exit: '2024-06-30' }]
assert.equal(firstViolation(stayDays(clean)), null)
assert.equal(windowCount(stayDays(clean), toDayNum('2024-06-30')), 58) // window starts 2024-01-03

// Passport: 3 months after departure, month-end clamp
assert.equal(passportOk('2025-06-30', '2025-03-01').ok, true)
assert.equal(passportOk('2025-05-31', '2025-03-01').ok, false)
assert.deepEqual(passportOk('2025-11-30', '2025-08-31'), { ok: true, requiredBy: '2025-11-30' })

// Pack list
assert.ok(Math.abs(toGrams(1, 'oz') - 28.35) < 0.01)
assert.equal(toGrams(-5, 'g'), 0)
const items = [
  { id: 'a', name: 'tent', category: 'Shelter', grams: 100, worn: false, packed: true },
  { id: 'b', name: 'jacket', category: 'Clothing', grams: 200, worn: true, packed: false },
  { id: 'c', name: 'stove', category: 'Cook', grams: 50, worn: false, packed: false },
]
assert.deepEqual(subtotals(items), { base: 150, worn: 200, total: 350 })
assert.equal(categoryTotals(items).Clothing, 200)
assert.equal(categoryTotals(items).Sleep, 0)
assert.deepEqual(groupByCategory(items).map((g) => g.category), ['Shelter', 'Cook', 'Clothing']) // fixed category order
assert.deepEqual(packedProgress(items), { done: 1, all: 3, ratio: 1 / 3 })

// Recipes
assert.equal(parseQuantity('1 1/2'), 1.5)
assert.ok(Math.abs(parseQuantity('1/3') - 1 / 3) < 1e-9)
assert.equal(parseQuantity('0.5'), 0.5)
assert.equal(parseQuantity('abc'), null)
assert.equal(parseQuantity('1/0'), null)
assert.equal(formatQuantity(1.5), '1 1/2')
assert.equal(formatQuantity(0.5), '1/2')
assert.equal(formatQuantity(0.2), '1/4')
assert.equal(formatQuantity(0.33), '3/8')
assert.equal(formatQuantity(2), '2')
assert.equal(formatQuantity(0.125), '1/8')
const rec = { id: 'r', name: 'x', baseServings: 4, ingredients: [{ qty: '1 1/2', unit: 'cup', name: 'flour' }, { qty: 'pinch', unit: '', name: 'salt' }] }
const sc = scaleRecipe(rec, 6)
assert.equal(sc[0].display, '2 1/4')
assert.equal(sc[1].display, 'pinch')
const g = mergeGrocery([rec, { id: 'q', name: 'y', baseServings: 2, ingredients: [{ qty: '1/2', unit: 'Cup ', name: 'Flour' }, { qty: 'x', unit: '', name: 'bad' }] }])
assert.equal(g.lines.length, 1) // only flour parses; salt "pinch" and "x" are skipped
assert.equal(g.lines.find((l) => l.name === 'flour').qty, 2)
assert.equal(g.skipped.length, 2)

// Travel kit generator
const long = generateChecklist({ days: 20, climate: 'cold', activities: ['hiking'] })
assert.equal(long.laundry, true)
const cl = long.categories.find((c) => c.category === 'Clothing').items
assert.equal(cl.find((i) => i.label === 'Tops').qty, 14)
assert.equal(cl.find((i) => i.label === 'Underwear').qty, 21)
assert.ok(cl.some((i) => i.label === 'Warm insulated jacket'))
assert.ok(cl.some((i) => i.label === 'Rain layer'))
const one = generateChecklist({ days: 1, climate: 'warm', activities: ['business'] })
const oc = one.categories.find((c) => c.category === 'Clothing').items
assert.equal(oc.find((i) => i.label === 'Tops').qty, 3)
assert.ok(oc.some((i) => i.label === 'Sunscreen'))
assert.ok(oc.some((i) => i.label === 'Formal outfit'))
assert.equal(one.laundry, false)
assert.equal(COUNTRIES.length, 12)

// grocery scaling: 1 cup flour for 2 servings becomes 2 cups at 4 servings
{
  const r = atServings({ id: 'x', name: '', baseServings: 2, ingredients: [{ qty: '1', unit: 'cup', name: 'flour' }, { qty: 'a pinch', unit: '', name: 'salt' }] }, 4)
  assert.equal(r.ingredients[0].qty, '2')
  assert.equal(r.ingredients[1].qty, 'a pinch')
}

console.log('OK')
