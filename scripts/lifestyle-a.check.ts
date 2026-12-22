/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/lifestyle-a.check.ts
import assert from 'node:assert/strict'
import { intervalState, addWater, waterProgress, parseHms, fmtHms, paceFromRun } from '../src/lib/lifestyle/wellness.ts'
import { bmrMifflin, tdee, rebalance, macroGrams } from '../src/lib/lifestyle/mealmacro.ts'
import { toKg, toCm, bmi, bmr, hydrationMl, raceSplits, rebalanceSplit, macroSplitAt } from '../src/lib/lifestyle/bodycalc.ts'
import { oneRepMax, percentTable, loadPlates, bestPerLift, PLATES_KG, PLATES_LB } from '../src/lib/lifestyle/workout.ts'
import { bedtimesForWake, wakeTimesForBed, parseClock, fmtClock, caffeineLeft, hoursUntilBelow, hoursBetween } from '../src/lib/lifestyle/sleepcycle.ts'
import { pourPlan, bakersHydration } from '../src/lib/lifestyle/coffeebrew.ts'
import { addDays, currentStreak, longestStreak, heatmapDays, toggleDay } from '../src/lib/lifestyle/habits.ts'

const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`)

// wellness: interval timer. 3 rounds, 20s work, 10s rest => 20+10+20+10+20 = 80s total
assert.deepEqual(intervalState(0, 20, 10, 3), { phase: 'work', round: 1, remainingSec: 20, totalSec: 80 })
assert.equal(intervalState(20, 20, 10, 3).phase, 'rest')
assert.equal(intervalState(29.5, 20, 10, 3).remainingSec, 1)
assert.deepEqual(intervalState(30, 20, 10, 3).phase, 'work')
assert.equal(intervalState(30, 20, 10, 3).round, 2)
assert.equal(intervalState(79, 20, 10, 3).phase, 'work')
assert.equal(intervalState(80, 20, 10, 3).phase, 'done')
assert.equal(intervalState(5, 0, 10, 3).phase, 'done')
// single round has no rest
assert.equal(intervalState(20, 20, 10, 1).phase, 'done')

assert.equal(addWater(0, -250), 0)
assert.equal(addWater(2000, 250), 2250)
assert.equal(waterProgress(3000, 2500), 1)
assert.equal(waterProgress(1250, 2500), 0.5)
assert.equal(waterProgress(1, 0), 0)

assert.equal(parseHms('1:02:03'), 3723)
assert.equal(parseHms('25:30'), 1530)
assert.equal(parseHms('90'), 90)
assert.equal(parseHms('1:75'), null)
assert.equal(parseHms('abc'), null)
assert.equal(fmtHms(3723), '1:02:03')
assert.equal(fmtHms(330), '5:30')
const p = paceFromRun(5, 1500) // 25:00 for 5 km => 5:00/km
assert.equal(p.minPerKm, '5:00')
assert.equal(p.minPerMi, '8:03')
assert.equal(p.kmh, 12)
assert.equal(paceFromRun(0, 100), null)

// mealmacro
assert.equal(bmrMifflin('male', 80, 180, 30), 1780)
assert.equal(bmrMifflin('female', 60, 165, 30), 1320.25)
near(tdee(1780, 1.55), 2759)
let s = { protein: 30, carb: 40, fat: 30 }
s = rebalance(s, 'protein', 50) // remaining 50 split 40:30 => 28.57 / 21.43
assert.deepEqual(s, { protein: 50, carb: 29, fat: 21 })
assert.equal(s.protein + s.carb + s.fat, 100)
const z = rebalance({ protein: 100, carb: 0, fat: 0 }, 'protein', 40)
assert.deepEqual(z, { protein: 40, carb: 30, fat: 30 })
assert.equal(rebalance(s, 'fat', 150).fat, 100)
const g = macroGrams(2000, { protein: 30, carb: 40, fat: 30 })
assert.deepEqual(g.protein, { g: 150, kcal: 600 })
assert.deepEqual(g.fat, { g: 67, kcal: 600 })

// bodycalc
near(toKg(100, 'imperial'), 45.36, 0.01)
near(toCm(10, 'imperial'), 25.4)
assert.deepEqual(bmi(70, 175), { value: 22.9, category: 'Healthy weight' })
assert.equal(bmi(50, 180).category, 'Underweight')
assert.equal(bmi(80, 170).category, 'Overweight')
assert.equal(bmi(100, 170).category, 'Obese')
assert.equal(bmr('male', 80, 180, 30), 1780)
assert.equal(hydrationMl(70), 2450)
const race = raceSplits(42.195, 10126.8, 1) // 4:00/km
near(race.paceSecPerKm, 240, 1e-6)
assert.equal(race.rows.length, 43)
assert.equal(race.rows[0].cumulative, '4:00')
assert.equal(race.rows.at(-1).cumulative, '2:48:47')
const halfMi = raceSplits(21.0975, 5400, 1.609344)
assert.equal(halfMi.rows.length, 14)
assert.equal(halfMi.rows.at(-1).distance, 21.1)

assert.deepEqual(rebalanceSplit({ protein: 30, carb: 40, fat: 30 }, 'protein', 50), { protein: 50, carb: 29, fat: 21 })
assert.deepEqual(rebalanceSplit({ protein: 100, carb: 0, fat: 0 }, 'protein', 40), { protein: 40, carb: 30, fat: 30 })
assert.deepEqual(macroSplitAt(2000, { protein: 30, carb: 40, fat: 30 }).protein, { g: 150, kcal: 600 })

// workout
const r1 = oneRepMax(100, 1)
near(r1.epley, 103.33); near(r1.brzycki, 100)
const r5 = oneRepMax(100, 5)
near(r5.epley, 116.67); near(r5.brzycki, 112.5)
assert.equal(oneRepMax(100, 0), null)
assert.equal(oneRepMax(100, 31), null)
assert.equal(percentTable(100)[0].weight, 95)
assert.equal(percentTable(100).at(-1).weight, 50)
// plates, kg, bar 20: 100 => 40/side = 25 + 15
assert.deepEqual(loadPlates(100, 20, PLATES_KG), { perSide: [{ plate: 25, count: 1 }, { plate: 15, count: 1 }], exact: true, leftover: 0 })
assert.deepEqual(loadPlates(102.5, 20, PLATES_KG).perSide, [{ plate: 25, count: 1 }, { plate: 15, count: 1 }, { plate: 1.25, count: 1 }])
const off = loadPlates(101, 20, PLATES_KG) // 40.5/side: 0.5 left over
assert.equal(off.exact, false)
near(off.leftover, 1)
// lb, bar 45: 135 => 45/side = 45
assert.deepEqual(loadPlates(135, 45, PLATES_LB).perSide, [{ plate: 45, count: 1 }])
assert.equal(loadPlates(40, 45, PLATES_LB), null)
const best = bestPerLift([
  { id: 'a', name: 'Squat', weight: 100, reps: 5, date: '2026-01-01' },
  { id: 'b', name: ' squat ', weight: 130, reps: 1, date: '2026-01-08' },
  { id: 'c', name: 'Bench', weight: 80, reps: 8, date: '2026-01-02' },
])
assert.equal(best[0].name, 'squat')
assert.equal(best[0].entry.id, 'b')
assert.equal(best.length, 2)

// sleepcycle
assert.equal(parseClock('23:15'), 1395)
assert.equal(parseClock('24:00'), null)
assert.equal(fmtClock(-30), '23:30')
assert.deepEqual(bedtimesForWake(parseClock('07:00')).map((x) => x.time), ['21:45', '23:15', '00:45', '02:15'])
assert.deepEqual(wakeTimesForBed(parseClock('23:00')).map((x) => x.time), ['08:15', '06:45', '05:15', '03:45'])
near(caffeineLeft(100, 5, 5), 50)
near(caffeineLeft(100, 10, 5), 25)
near(hoursUntilBelow(100, 5), 5 * Math.log2(4))
assert.equal(hoursUntilBelow(20, 5), 0)
assert.equal(hoursBetween(parseClock('20:00'), parseClock('01:00')), 5)

// coffeebrew
const pour = pourPlan(20, 16)
assert.equal(pour.water, 320)
assert.equal(pour.bloom, 40)
assert.equal(pour.steps.length, 5)
assert.equal(pour.steps[0].step, 'Bloom')
assert.equal(pour.steps[1].cumulative, 110)
assert.equal(pour.steps[4].cumulative, 320)
assert.equal(pour.steps[1].time, '0:45')
assert.equal(pourPlan(20, 1), null)
assert.equal(pourPlan(0, 16), null)
const bk = bakersHydration(500, 350, 100, 100, 10)
assert.equal(bk.totalFlour, 550)
assert.equal(bk.totalWater, 400)
near(bk.hydration, 72.727, 0.01)
near(bk.saltPct, 1.818, 0.01)
assert.equal(bakersHydration(0, 0, 0, 100, 0), null)

// habits: UTC day math and streaks
assert.equal(addDays('2024-03-01', -1), '2024-02-29')
assert.equal(addDays('2026-01-01', -1), '2025-12-31')
assert.equal(currentStreak(['2026-03-10', '2026-03-09', '2026-03-08'], '2026-03-10'), 3)
assert.equal(currentStreak(['2026-03-09', '2026-03-08'], '2026-03-10'), 2)
assert.equal(currentStreak(['2026-03-08'], '2026-03-10'), 0)
assert.equal(longestStreak(['2026-03-01', '2026-03-02', '2026-03-05', '2026-03-06', '2026-03-07']), 3)
assert.equal(longestStreak([]), 0)
const hm = heatmapDays('2026-03-10')
assert.equal(hm.length, 84)
assert.equal(hm[83], '2026-03-10')
assert.equal(hm[0], addDays('2026-03-10', -83))
assert.deepEqual(toggleDay(['2026-03-10'], '2026-03-10'), [])
assert.deepEqual(toggleDay([], '2026-03-10'), ['2026-03-10'])

console.log('OK')
