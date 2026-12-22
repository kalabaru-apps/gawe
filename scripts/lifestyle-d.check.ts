/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
// Self-check for Lifestyle group D. Run: node scripts/lifestyle-d.check.ts
import assert from 'node:assert/strict'
import { phoneOk, validateWallet, EMPTY_WALLET } from '../src/lib/lifestyle/prep.ts'
import { parseExpression, roll, simulate, histogram, randomDie } from '../src/lib/lifestyle/dice.ts'
import {
  parsePlayers, knockout, roundRobin, rrStandings, swissPair, swissRounds, swissStandings, buchholz,
} from '../src/lib/lifestyle/bracket.ts'
import { householdTotals, checkedCount, GO_BAG_ITEMS } from '../src/lib/lifestyle/prep.ts'
import { applyMove, applySeq, invertMove, isSolved, scramble, solvedState, ALL_MOVES } from '../src/lib/lifestyle/cube.ts'
import {
  shoeFromEntry, suggestTop, ringFromUs, ringFromCircumference,
} from '../src/lib/lifestyle/sizes.ts'
import {
  aimFromPull, firstHit, reflect, bankPath, collideEqualMass, cutAngle, cutLabel, rack, dirFromDeg,
  BALL_R, TABLE,
} from '../src/lib/lifestyle/billiards.ts'

// Dice: parse errors and forms
assert.throws(() => parseExpression(''), /Enter an expression/)
assert.throws(() => parseExpression('2x6'), /Cannot read/)
assert.throws(() => parseExpression('4d6kh9'), /Keep count/)
assert.throws(() => parseExpression('0d6'), /1 to 100 dice/)
assert.equal(parseExpression('d%')[0].sides, 100)
assert.equal(parseExpression('1d8+d4').length, 2)

// Dice: keep-highest with scripted rolls (rand returns value-1)
const seq = (vals) => { let i = 0; return () => vals[i++] - 1 }
const kh = roll('4d6kh3+2', seq([3, 6, 1, 5]))
assert.deepEqual(kh.terms[0].dice.map((d) => d.kept), [true, true, false, true])
assert.equal(kh.terms[0].subtotal, 14)
assert.equal(kh.total, 16)

// Dice: keep-lowest and negative constant
assert.equal(roll('2d20kl1', seq([4, 9])).total, 4)
assert.equal(roll('2d6-1', seq([2, 5])).total, 6)

// Dice: every value stays in range for default rng
for (let i = 0; i < 300; i++) {
  const v = randomDie(6)
  assert.ok(v >= 1 && v <= 6)
}

// Odds sim: run count and histogram total
const sim = simulate('2d6', 500, () => 0)
assert.equal(sim.totals.length, 500)
assert.equal(sim.mean, 2)
assert.equal(histogram(sim.totals).reduce((a, b) => a + b.count, 0), 500)

// Bracket: player input limits
assert.throws(() => parsePlayers('solo'), /at least 2/)
assert.throws(() => parsePlayers(Array.from({ length: 33 }, (_, i) => `p${i}`).join('\n')), /at most 32/)
assert.deepEqual(parsePlayers(' A \n\nB\n'), ['A', 'B'])

// Knockout: 5 players -> 8 slots, 3 rounds, byes advance
const ko = knockout(['A', 'B', 'C', 'D', 'E'], { '0.0': 'a' })
assert.equal(ko.length, 3)
assert.equal(ko[0].length, 4)
assert.equal(ko[0][2].winner, 'E') // E vs bye
assert.equal(ko[1][0].a, 'A')
assert.equal(knockout(['X', 'Y'], { '0.0': 'b' })[0][0].winner, 'Y')

// Round robin: every pair meets exactly once
for (const n of [4, 5]) {
  const rounds = roundRobin(n)
  const seen = new Set()
  for (const r of rounds) for (const f of r) if (f.b !== null) {
    const k = [Math.min(f.a, f.b), Math.max(f.a, f.b)].join('|')
    assert.ok(!seen.has(k), `duplicate ${k}`)
    seen.add(k)
  }
  assert.equal(seen.size, (n * (n - 1)) / 2)
}
assert.equal(roundRobin(5).length, 5)

// Round robin standings: win 3, draw 1
const rr = rrStandings(['A', 'B', 'C', 'D'], { '0|1': 'a', '2|3': 'draw' })
assert.deepEqual(rr.map((r) => [r.name, r.pts]), [['A', 3], ['C', 1], ['D', 1], ['B', 0]])

// Swiss: default rounds and greedy pairing avoids rematches
assert.equal(swissRounds(8), 3)
assert.equal(swissRounds(5), 3)
const r1 = swissPair(4, [])
assert.deepEqual(r1.pairs, [[0, 1], [2, 3]])
const round1 = [[{ a: 0, b: 1, result: 'a' }, { a: 2, b: 3, result: 'draw' }]]
const r2 = swissPair(4, round1)
assert.deepEqual(r2.pairs, [[0, 2], [3, 1]]) // 3 outranks 1 on score
assert.equal(r2.repeat, false)

// Swiss: rematch allowed only when unavoidable
const forced = swissPair(2, [[{ a: 0, b: 1, result: 'a' }]])
assert.equal(forced.repeat, true)
assert.deepEqual(forced.pairs, [[0, 1]])

// Swiss: odd count gives one bye to a player without one
const odd = swissPair(3, [])
assert.equal(odd.bye, 2)
assert.deepEqual(odd.pairs, [[0, 1]])

// Swiss: Buchholz sums final scores of opponents
const rounds2 = [
  [{ a: 0, b: 1, result: 'a' }, { a: 2, b: 3, result: 'draw' }],
  [{ a: 0, b: 2, result: 'a' }, { a: 1, b: 3, result: 'draw' }],
]
const bz = buchholz(4, rounds2)
assert.equal(bz[0], 1)
const st = swissStandings(['A', 'B', 'C', 'D'], rounds2)
assert.equal(st[0].name, 'A')
assert.equal(st[0].pts, 2)

// Prep: household totals and container rounding
const hh = householdTotals({ people: 2, days: 3, waterPerDay: 3, kcalPerDay: 2000 })
assert.equal(hh.waterL, 18)
assert.equal(hh.containers, 6) // 21.6 L -> 6 x 4 L
assert.equal(hh.containerL, 24)
assert.equal(hh.kcal, 12000)
assert.equal(householdTotals({ people: 1, days: 1, waterPerDay: 20, kcalPerDay: 0 }).containers, 6) // exact 24 L, no extra container
assert.equal(householdTotals({ people: 12, days: 3, waterPerDay: 3, kcalPerDay: 2000 }).containers, 33) // 129.6 L -> 33
assert.throws(() => householdTotals({ people: 0, days: 3, waterPerDay: 3, kcalPerDay: 2000 }), /People/)
assert.throws(() => householdTotals({ people: 2, days: 1.5, waterPerDay: 3, kcalPerDay: 2000 }), /Days/)
assert.throws(() => householdTotals({ people: 2, days: 3, waterPerDay: -1, kcalPerDay: 2000 }), /negative/)
assert.equal(GO_BAG_ITEMS.length, 10)
assert.equal(checkedCount(['water', 'water', 'bogus', 'radio']), 2)

// Cube: group properties and standard U direction (front top row goes to left)
const s0 = solvedState()
assert.ok(isSolved(s0))
for (const m of ALL_MOVES) assert.ok(isSolved(applySeq(s0, [m, invertMove(m)])), `${m} then inverse`)
assert.ok(isSolved(applySeq(s0, ['R', 'R', 'R', 'R'])))
assert.deepEqual(applyMove(s0, "R'"), applySeq(s0, ['R', 'R', 'R']))
assert.ok(!isSolved(applyMove(s0, 'R')))
const LEFT = 4, BACK = 5, RIGHT = 1, FRONT = 2 // face order U R F D L B; faces are 9 stickers each
const u = applyMove(s0, 'U')
assert.deepEqual(u.slice(LEFT * 9, LEFT * 9 + 3), ['F', 'F', 'F'])
assert.deepEqual(u.slice(BACK * 9, BACK * 9 + 3), ['L', 'L', 'L'])
assert.deepEqual(u.slice(RIGHT * 9, RIGHT * 9 + 3), ['B', 'B', 'B'])
assert.deepEqual(u.slice(FRONT * 9, FRONT * 9 + 3), ['R', 'R', 'R'])
// Seeded scramble: deterministic, no same-face repeat, not solved, colour counts stay 9 each
let seed = 7
const rng = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n }
const scr = scramble(25, rng)
assert.equal(scr.length, 25)
for (let i = 1; i < scr.length; i++) assert.notEqual(scr[i][0], scr[i - 1][0])
const sc = applySeq(s0, scr)
assert.ok(!isSolved(sc))
for (const f of ['U', 'R', 'F', 'D', 'L', 'B']) assert.equal(sc.filter((c) => c === f).length, 9)
assert.ok(isSolved(applySeq(sc, scr.map(invertMove).reverse())))

// Billiards: aim, ghost ball, rails, equal-mass collision
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`)
const aim = aimFromPull([0.5, 0.5], [0.2, 0.5])
near(aim.dir[0], 1); near(aim.dir[1], 0); near(aim.power, 0.5)
assert.equal(aimFromPull([0.5, 0.5], [-0.5, 0.5]).power, 1) // 1.0 pull, capped at MAX_PULL
assert.equal(aimFromPull([0.5, 0.5], [0.5, 0.5]), null)

const hit = firstHit([0.5, 0.5], [1, 0], [[1.0, 0.5]])
assert.equal(hit.index, 0)
near(hit.ghost[0], 1.0 - 2 * BALL_R) // cue centre at contact
near(hit.ghost[1], 0.5)
assert.equal(firstHit([0.5, 0.5], [1, 0], [[1.0, 0.8]]), null) // misses
assert.equal(firstHit([0.5, 0.5], [1, 0], [[1.5, 0.5], [1.0, 0.5]]).index, 1) // nearer wins
assert.equal(firstHit([0.5, 0.5], [-1, 0], [[1.0, 0.5]]), null) // behind the cue

near(cutAngle([1, 0], [1, 0]), 0)
near(cutAngle([1, 1], [1, 0]), 45)
assert.equal(cutLabel(0), 'Full hit')

// Reflection off a rail
const rf = reflect([1, -1], [0, 1])
near(rf[0], 1); near(rf[1], 1)
const bank = bankPath([0.5, 0.5], [1, 0], 2)
assert.equal(bank.length, 3)
near(bank[1][0], TABLE.w - BALL_R)
near(bank[2][0], BALL_R)

// Equal-mass elastic: momentum and energy conserved, cue stops on head-on hit
const head = collideEqualMass([1, 0], [1, 0])
near(head.obj[0], 1); near(head.cue[0], 0)
for (let deg = 0; deg < 360; deg += 15) {
  const v = dirFromDeg(deg)
  const n = dirFromDeg(deg / 3 + 10)
  const { cue, obj } = collideEqualMass(v, n)
  near(cue[0] + obj[0], v[0]); near(cue[1] + obj[1], v[1])
  near(dot2(cue, cue) + dot2(obj, obj), dot2(v, v))
}
function dot2(a, b) { return a[0] * b[0] + a[1] * b[1] }

// Racks: touching balls and hex row spacing
const tri = rack('triangle', 3)
assert.equal(tri.length, 3)
near(Math.hypot(tri[1][0] - tri[0][0], tri[1][1] - tri[0][1]), 2 * BALL_R)
near(Math.hypot(tri[2][0] - tri[1][0], tri[2][1] - tri[1][1]), 2 * BALL_R)
assert.equal(rack('diamond', 1).length, 1)

// Sizes: shoe round trips (linear formulas invert exactly)
assert.ok(Math.abs(shoeFromEntry('eu', 42).eu - 42) < 1e-9)
assert.ok(Math.abs(shoeFromEntry('uk', 8).uk - 8) < 1e-9)
assert.ok(Math.abs(shoeFromEntry('usMen', 9).uk - 8) < 1e-9) // US men = UK + 1
assert.ok(Math.abs(shoeFromEntry('usWomen', 8).uk - 6) < 1e-9) // US women = UK + 2
assert.ok(Math.abs(shoeFromEntry('cm', 25).footCm - 25) < 1e-9)
const fromFoot = shoeFromEntry('cm', 25)
assert.ok(Math.abs(fromFoot.eu - 39.75) < 1e-9) // (25 + 1.5) x 1.5
assert.ok(Math.abs(shoeFromEntry('eu', fromFoot.eu).footCm - 25) < 1e-9) // EU -> foot -> EU loop
assert.throws(() => shoeFromEntry('usMen', 30), /between/)
assert.throws(() => shoeFromEntry('cm', NaN), /between/)

// Sizes: tops
assert.equal(suggestTop(80).label, 'XS')
assert.equal(suggestTop(90).label, 'M')
assert.equal(suggestTop(122).label, 'XXL')
assert.equal(suggestTop(200), null)
assert.throws(() => suggestTop(0), /chest/)

// Sizes: rings (US 7 is about 54.4 mm circumference)
const r7 = ringFromUs(7)
assert.equal(r7.circumferenceMm, 54.4)
assert.ok(Math.abs(r7.diameterMm - 54.4 / Math.PI) < 1e-9)
assert.equal(ringFromCircumference(54.4).us, 7)
assert.equal(ringFromCircumference(60).us, 9)
assert.throws(() => ringFromUs(6.5), /whole steps/)
assert.throws(() => ringFromCircumference(-1), /circumference/)

// wallet card validation
assert.equal(phoneOk("+1 (555) 234-8910"), true)
assert.equal(phoneOk("123"), false)
assert.equal(phoneOk("call me 555"), false)
{
  const ok = { ...EMPTY_WALLET, name: "Jordan", primaryName: "Sam", primaryPhone: "+1 555 234 8910" }
  const r = validateWallet(ok)
  assert.deepEqual(r.errors, [])
  assert.ok(r.warnings.length > 0) // blood unknown, no allergies, etc. are warnings, not errors
  const bad = validateWallet({ ...EMPTY_WALLET, primaryPhone: "12" })
  assert.ok(bad.errors.some((e) => e.includes("name")))
  assert.ok(bad.errors.some((e) => e.includes("Primary phone")))
}

console.log('OK')
