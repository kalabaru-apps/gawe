/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import { determinantSteps, inverseSteps, multiplySteps, rrefSteps } from '../src/lib/education/steps-matrix.ts'
import { fractionSteps } from '../src/lib/education/steps-fraction.ts'
import { statsSteps } from '../src/lib/education/steps-stats.ts'
import { quadraticSteps } from '../src/lib/education/steps-quadratic.ts'
const tx = (en) => en
const last = (s) => s[s.length - 1]
assert.match(last(determinantSteps([[1, 2], [3, 4]], tx)).math, /det = -2$/)
assert.match(last(determinantSteps([[2, 0, 1], [1, 3, 2], [1, 1, 1]], tx)).math, /= 0$|= -?\d+$/)
assert.match(last(determinantSteps([[2, 0, 1], [1, 3, 2], [1, 1, 1]], tx)).math, /= 0$/) // 2(3-2)-0+1(1-3)=0
assert.match(last(determinantSteps([[1, 0, 0, 0], [0, 2, 0, 0], [0, 0, 3, 0], [0, 0, 0, 4]], tx)).math, /= 24$/)
const inv = last(inverseSteps([[1, 2], [3, 4]], tx)).math
assert.ok(inv.includes('-2  1') && inv.includes('3/2  -1/2'), inv)
assert.match(last(inverseSteps([[1, 2], [2, 4]], tx)).text, /singular/)
assert.match(multiplySteps([[1, 2], [3, 4]], [[5, 6], [7, 8]], tx)[1].math, /= 19$/)
assert.ok(last(rrefSteps([[1, 2, 5], [3, 4, 6]], tx)).math.includes('1  0  -4'))
const fr = fractionSteps({ num: 1, den: 2 }, '+', { num: 1, den: 3 }, tx)
assert.equal(last(fr).math, '5/6')
assert.ok(fr.some((s) => /lcm\(2, 3\) = 6/.test(s.text)))
assert.equal(last(fractionSteps({ num: 3, den: 2 }, '*', { num: 2, den: 1 }, tx)).math, '3')
assert.match(last(fractionSteps({ num: 7, den: 2 }, '+', { num: 1, den: 1 }, tx)).math, /4 1\/2$/)
const st = statsSteps([2, 4, 4, 4, 5, 5, 7, 9], tx).map((s) => s.math ?? '').join('\n')
assert.ok(st.includes('mean = 40 / 8 = 5'))
assert.ok(st.includes('variance = 32 / 8 = 4') && st.includes('sd = sqrt(4) = 2'))
const q = quadraticSteps(1, -5, 6, tx).map((s) => s.math ?? '').join('\n')
assert.ok(q.includes('D = (-5)^2 - 4*1*6 = 25 - 24 = 1'))
assert.ok(q.includes('x1 = (5 + 1) / 2 = 3') && q.includes('x2 = (5 - 1) / 2 = 2'))
assert.ok(quadraticSteps(1, 0, 1, tx).map((s) => s.math ?? '').join('\n').includes('x1 = 0 + 1i'))
console.log('OK')
