/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { parseNum, fmtRp } from '../src/lib/finance/format.ts'
import { kprSchedule, pmt } from '../src/lib/finance/kpr.ts'
import { withhold, effectiveRate } from '../src/lib/finance/withholding.ts'
import { severance, thrAmount } from '../src/lib/finance/severance.ts'
import { zakatMaal, zakatProfesi, nisabRupiah } from '../src/lib/finance/zakat.ts'
import { faraidh, fracVal } from '../src/lib/finance/faraidh.ts'
import { marginOf, priceForMarkup, priceForMargin, afterDiscount, withTax } from '../src/lib/finance/margin.ts'
import { futureValue, monthlyNeeded, monthlyRate } from '../src/lib/finance/compound.ts'
import { npv, irr, cagr, roi } from '../src/lib/finance/investment.ts'
import { hourlyRate, quoteTotals } from '../src/lib/finance/freelance.ts'
import { breakEven } from '../src/lib/finance/breakeven.ts'
import { project, sumCategories } from '../src/lib/finance/budget.ts'

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `expected ${b}, got ${a}`)

// format
assert.equal(parseNum('1.500.000'), 1500000)
assert.equal(parseNum('1,5'), 1.5)
assert.equal(parseNum('1,000,000'), 1000000)
assert.equal(parseNum('2.5'), 2.5)
assert.equal(parseNum(''), null)
assert.equal(parseNum('abc'), null)
assert.equal(fmtRp(1234567).replace(/\u00a0/g, ' '), 'Rp 1.234.567')

// KPR: 2 months flat, 1,000,000 at 12% a year. Month 1: principal 500,000, interest 10,000.
let k = kprSchedule({ principal: 1e6, years: 2 / 12, method: 'flat', rates: [{ fromMonth: 1, annualRate: 0.12 }], extraMonthly: 0 })
assert.equal(k.rows.length, 2)
assert.equal(k.rows[0].payment, 510000)
assert.equal(k.rows[1].payment, 505000)
assert.equal(k.totalInterest, 15000)
// Annuity 2 months at 1% a month: 10000 / (1 - 1.01^-2) = 507,512.44
near(pmt(1e6, 0.01, 2), 507512.4378, 0.01)
k = kprSchedule({ principal: 1e6, years: 2 / 12, method: 'annuity', rates: [{ fromMonth: 1, annualRate: 0.12 }], extraMonthly: 0 })
near(k.firstPayment, 507512.4378, 0.01)
near(k.rows[1].balance, 0, 1e-6)
// 0% annuity, 12 months: 100,000 a month, no interest
k = kprSchedule({ principal: 1200000, years: 1, method: 'annuity', rates: [{ fromMonth: 1, annualRate: 0 }], extraMonthly: 0 })
assert.equal(k.firstPayment, 100000)
assert.equal(k.totalInterest, 0)
// Extra 100,000 a month on flat 1.2M at 0%: ends after 6 months
k = kprSchedule({ principal: 1200000, years: 1, method: 'flat', rates: [{ fromMonth: 1, annualRate: 0 }], extraMonthly: 100000 })
assert.equal(k.rows.length, 6)
assert.equal(kprSchedule({ principal: 0, years: 1, method: 'flat', rates: [{ fromMonth: 1, annualRate: 0.1 }], extraMonthly: 0 }), null)

// Withholding
let w = withhold(1000000, 0.15, 'gross')
assert.equal(w.tax, 150000)
assert.equal(w.net, 850000)
w = withhold(850000, 0.15, 'net')
near(w.gross, 1000000, 1e-6)
assert.equal(effectiveRate(0.15, true), 0.3)
assert.equal(withhold(100, 1, 'gross'), null)

// Severance: wage 10,000,000, 3 years, 0 months
let s = severance({ wage: 1e7, years: 3, months: 0, other: 0 })
assert.equal(s.pesangonMonths, 4)
assert.equal(s.pesangon, 40000000)
assert.equal(s.penghargaan, 20000000)
assert.equal(s.uph, 9000000)
assert.equal(s.total, 69000000)
assert.equal(thrAmount(1e7, 12), 1e7)
assert.equal(thrAmount(1e7, 6), 5000000)
s = severance({ wage: 1e7, years: 0, months: 5, other: 0 })
assert.equal(s.pesangonMonths, 1)
assert.equal(s.penghargaanMonths, 0)
s = severance({ wage: 1e7, years: 8, months: 0, other: 0 })
assert.equal(s.pesangonMonths, 9)
assert.equal(s.penghargaanMonths, 3)
s = severance({ wage: 1e7, years: 25, months: 0, other: 0 })
assert.equal(s.pesangonMonths, 9)
assert.equal(s.penghargaanMonths, 10)

// Zakat
assert.equal(nisabRupiah(1000000), 85000000)
let z = zakatMaal(100000000, 1000000, true)
assert.equal(z.due, 2500000)
assert.equal(zakatMaal(100000000, 1000000, false).due, 0)
z = zakatProfesi(10000000, 1000000)
assert.equal(z.eligible, true)
assert.equal(z.due, 250000)
assert.equal(zakatProfesi(5000000, 1000000).due, 0)

// Faraidh
const H = (o) => ({ husband: false, wives: 0, sons: 0, daughters: 0, father: false, grandfather: false, mother: false, brothers: 0, sisters: 0, ...o })
const tot = (r, key) => { const x = r.shares.find((y) => y.key === key); return x ? fracVal(x.total) : 0 }
const sumAll = (r) => r.shares.reduce((a, x) => a + fracVal(x.total), 0)
// wife + 2 daughters + father + mother: sum 27/24, awl, wife 3/27
let f = faraidh(H({ wives: 1, daughters: 2, father: true, mother: true }))
near(fracVal(f.sumFixed), 27 / 24, 1e-12)
near(tot(f, 'wife'), 1 / 9)
near(tot(f, 'daughters'), 16 / 27)
near(tot(f, 'ab'), 4 / 27)
near(tot(f, 'mother'), 4 / 27)
near(sumAll(f), 1, 1e-9)
// husband + father + mother, no children: Umariyyatan, mother 1/6, father 1/3
f = faraidh(H({ husband: true, father: true, mother: true }))
near(tot(f, 'husband'), 1 / 2)
near(tot(f, 'mother'), 1 / 6)
near(tot(f, 'ab'), 1 / 3)
// son + daughter + mother + father: 2:1 residue, 2/3 residue
f = faraidh(H({ sons: 1, daughters: 1, father: true, mother: true }))
near(tot(f, 'sons'), 4 / 9)
near(tot(f, 'daughters'), 2 / 9)
near(tot(f, 'ab'), 1 / 6)
near(sumAll(f), 1, 1e-9)
// full brother + full sister: 2:1
f = faraidh(H({ brothers: 1, sisters: 1 }))
near(tot(f, 'brothers'), 2 / 3)
near(tot(f, 'sisters'), 1 / 3)
// two full sisters: 2/3 fixed, radd to 1
f = faraidh(H({ sisters: 2 }))
near(tot(f, 'sisters'), 1)
// husband + two sisters: awl, husband 3/7
f = faraidh(H({ husband: true, sisters: 2 }))
near(tot(f, 'husband'), 3 / 7)
near(tot(f, 'sisters'), 4 / 7)
// father + sister: sister blocked
f = faraidh(H({ father: true, sisters: 1 }))
assert.equal(f.shares.some((x) => x.key === 'sisters'), false)
near(tot(f, 'ab'), 1)
// wife only: radd to wife = 1
f = faraidh(H({ wives: 1 }))
near(tot(f, 'wife'), 1)
// wife + father + mother, no children: mother 1/4 (Umariyyatan with wife), father 1/2
f = faraidh(H({ wives: 1, father: true, mother: true }))
near(tot(f, 'mother'), 1 / 4)
near(tot(f, 'ab'), 1 / 2)
// errors
assert.equal(faraidh(H({ husband: true, wives: 1 })).error, 'spouse')
assert.equal(faraidh(H({})).error, 'empty')

// Margin: cost 80, price 100
const m = marginOf(80, 100)
assert.equal(m.profit, 20)
near(m.markup, 0.25)
near(m.margin, 0.2)
assert.equal(priceForMarkup(80, 0.25), 100)
near(priceForMargin(80, 0.2), 100)
assert.equal(afterDiscount(100, 0.1), 90)
near((90 - 80) / 90, 0.111111, 1e-5)
near(withTax(100, 0.11).total, 111)

// Compound: 1,000,000 at 12% monthly for 1 year = 1,126,825.03
near(futureValue(1e6, 0, 0.12, 1, 12), 1126825.03, 0.01)
near(futureValue(1e6, 1e5, 0.12, 1, 12), 2395075.33, 0.01)
near(monthlyNeeded(2395075.33, 1e6, 0.12, 1, 12), 100000, 0.01)
near(monthlyRate(0.12, 12), 0.01)

// Investment: flows -1000 then 1100 at 10%: NPV 0, IRR 10%
near(npv(0.1, [-1000, 1100]), 0)
near(irr([-1000, 1100]), 0.1, 1e-9)
near(cagr(100, 121, 2), 0.1, 1e-12)
near(roi(100, 21), 0.21)
assert.equal(irr([100, 200]), null)

// Freelance: (10,000,000 + 2,000,000) x 1.1 / 100 = 132,000
near(hourlyRate({ targetMonthly: 1e7, overheadMonthly: 2e6, taxBufferPct: 10, billableHours: 100 }), 132000)
const q = quoteTotals([{ desc: 'a', qty: 10, unitPrice: 100000 }, { desc: 'b', qty: 2, unitPrice: 50000 }], 0.11)
assert.equal(q.subtotal, 1100000)
near(q.ppn, 121000)
near(q.total, 1221000)

// Break-even: fixed 10,000,000, price 50,000, variable 30,000 = 500 units, revenue 25,000,000
const be = breakEven({ fixed: 1e7, price: 5e4, variable: 3e4, targetProfit: 0 })
assert.equal(be.units, 500)
assert.equal(be.revenue, 25000000)
near(be.contributionRatio, 0.4)
assert.equal(breakEven({ fixed: 1, price: 10, variable: 10, targetProfit: 0 }), null)

// Budget: 10 income, 7 expenses, no growth: balance 36 after 12 months
const p = project({ opening: 0, income: 10, expenses: 7, incomeGrowthYear: 0, expenseGrowthYear: 0, months: 12 })
assert.equal(p.length, 12)
assert.equal(p[11].balance, 36)
assert.equal(sumCategories([{ amount: 5 }, { amount: 7 }]), 12)

console.log('OK')
