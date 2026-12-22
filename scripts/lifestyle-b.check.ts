/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
// Runnable check for Lifestyle group B. Run: node scripts/lifestyle-b.check.ts
import assert from 'node:assert/strict'
import { validateSolar, sizeSolar } from '../src/lib/lifestyle/solar.ts'
import { applianceLines, evCharge, formatHM } from '../src/lib/lifestyle/kwhcalc.ts'
import { spoolMetres, spoolLeft, jobCost, volumetricFlow } from '../src/lib/lifestyle/print3d.ts'
import { dof, formatDuration, longExposureSec, ndFactor } from '../src/lib/lifestyle/photocalc.ts'
import { fuelEconomy, evEconomy, serviceDue } from '../src/lib/lifestyle/autolog.ts'
import { warrantyEnd, warrantyStatus, csvField, toCsv, totalValue } from '../src/lib/lifestyle/homeinv.ts'
import { bedVolumeFt3, bagsNeeded, plantsFor, companion } from '../src/lib/lifestyle/gardencalc.ts'

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`)

// solar: 3 example loads, 4.5 sun h, derate 0.75, 12 V, 1 day, DoD 0.8, inverter 0.9
const loads = [
  { name: 'LED', watts: 10, hours: 5 },
  { name: 'Fridge', watts: 50, hours: 8 },
  { name: 'Laptop', watts: 65, hours: 4 },
]
const sp = { sunHours: 4.5, derate: 0.75, autonomy: 1, batteryV: 12, dod: 0.8, invEff: 0.9 }
assert.equal(validateSolar(sp), null)
assert.match(validateSolar({ ...sp, sunHours: 0 }), /sun hours/)
const s = sizeSolar(loads, sp)
near(s.dailyWh, 710, 1e-9)
near(s.pvW, 210.37, 0.01)
near(s.mpptA, 21.91, 0.01)
near(s.inverterVA, 173.61, 0.01)
near(s.batteryAh, 82.18, 0.01)

// kwh: fridge 100 W x 24 h x 30 d = 72 kWh; cost 10.8; CO2 50.4
const ap = applianceLines([{ name: 'Fridge', watts: 100, hours: 24, days: 30 }], 0.15, 0.7)
near(ap.total.kwh, 72, 1e-9)
near(ap.total.cost, 10.8, 1e-9)
near(ap.total.co2, 50.4, 1e-9)
// EV: 60 kWh, 20 to 80 % = 36 kWh; Level 2 7.4 kW x 0.9 = 6.66 kW -> 5 h 24 min
const ev = evCharge({ batteryKwh: 60, startPct: 20, targetPct: 80, chargerKw: 7.4, efficiency: 0.9, tariff: 0.15 })
near(ev.kwhNeeded, 36, 1e-9)
assert.equal(formatHM(ev.hours), '5 h 24 min')
near(ev.cost, 5.4, 1e-9)
assert.ok('error' in evCharge({ batteryKwh: 60, startPct: 80, targetPct: 20, chargerKw: 7, efficiency: 0.9, tariff: 0.15 }))

// print3d: 1 kg of 1.75 mm PLA is about 335 m; spool 250 g left of 1000 g
near(spoolMetres(1000), 335.3, 0.1)
const left = spoolLeft(1000, 250)
near(left.percent, 25, 1e-9)
near(left.metres, spoolMetres(250), 1e-9)
const job = jobCost({ grams: 100, pricePerKg: 20, hours: 2, watts: 150, kwhPrice: 0.15, machinePerHour: 0 })
near(job.filament, 2, 1e-9)
near(job.power, 0.045, 1e-9)
near(job.total, 2.045, 1e-9)
near(job.perGram, 0.02045, 1e-9)
near(volumetricFlow(60, 0.45, 0.2), 5.4, 1e-9)
assert.ok(volumetricFlow(100, 0.6, 0.3) > 15)

// photocalc: 50 mm f/8, full frame c=0.03, subject 3 m -> H 10.47 m, near 2.34, far 4.19
const d = dof({ focalMm: 50, fNumber: 8, distM: 3, cocMm: 0.03 })
near(d.hyperfocalM, 10.4667, 0.001)
near(d.nearM, 2.3377, 0.001)
near(d.farM, 4.1853, 0.001)
near(d.totalM, 1.8476, 0.001)
const inf = dof({ focalMm: 50, fNumber: 8, distM: 12, cocMm: 0.03 })
assert.equal(inf.farM, null)
assert.equal(inf.totalM, null)
assert.ok('error' in dof({ focalMm: 50, fNumber: 8, distM: 0.04, cocMm: 0.03 }))
assert.equal(ndFactor(10), 1024)
assert.equal(formatDuration(80), '1 min 20 s')
assert.equal(formatDuration(2.5), '2.5 s')
assert.equal(formatDuration(longExposureSec(1 / 125, 10)), '8.19 s')
assert.equal(formatDuration(3600), '1 h')

// autolog: 500 km on 30 L = 6 L/100 km, 39.2 mpg US, 16.67 km/L
const fe = fuelEconomy([
  { id: 'a', date: '2026-01-01', odoKm: 1000, fuelL: 40 },
  { id: 'b', date: '2026-01-15', odoKm: 1500, fuelL: 30 },
])
near(fe.rows[0].l100, 6, 1e-9)
near(fe.rows[0].mpgUs, 39.2, 0.05)
near(fe.rows[0].kmpl, 16.667, 0.001)
const feGap = fuelEconomy([
  { id: 'a', date: '2026-01-01', odoKm: 1000, fuelL: 40 },
  { id: 'b', date: '2026-01-15', odoKm: 1500, fuelL: NaN },
  { id: 'c', date: '2026-02-01', odoKm: 2000, fuelL: 30 },
])
assert.equal(feGap.rows.length, 0)
assert.equal(feGap.warnings.length, 2)
const evr = evEconomy([
  { id: 'a', date: '2026-01-01', odoKm: 1000, kWh: 10 },
  { id: 'b', date: '2026-01-05', odoKm: 1200, kWh: 20 },
])
near(evr.rows[0].whKm, 100, 1e-9)
const svc = { id: 's', name: 'Oil', intervalKm: 10000, lastOdoKm: 50000 }
assert.equal(serviceDue(svc, 58000).remainingKm, 2000)
assert.equal(serviceDue(svc, 58000).overdue, false)
assert.equal(serviceDue(svc, 61000).overdue, true)

// homeinv: warranty end clamps to month length; status windows; CSV escaping
assert.equal(warrantyEnd('2026-01-31', 1).getDate(), 28)
assert.equal(warrantyEnd('2026-01-31', 1).getMonth(), 1)
const today = new Date(2026, 11, 22)
const item = (purchased, warrantyMonths) => ({ id: 'x', name: 'TV', room: 'Den', category: 'AV', serial: 'S1', value: 500, purchased, warrantyMonths })
assert.equal(warrantyStatus(item('2025-01-15', 12), today).status, 'expired')
assert.equal(warrantyStatus(item('2026-10-01', 3), today).status, 'expiring')
assert.equal(warrantyStatus(item('2026-12-01', 12), today).status, 'active')
assert.equal(warrantyStatus(item('2026-12-01', 0), today).status, 'none')
assert.equal(csvField('a,"b"'), '"a,""b"""')
assert.equal(csvField('=SUM(A1)'), "'=SUM(A1)")
assert.equal(csvField(5), '5')
const csv = toCsv([{ ...item('2026-12-01', 12), name: 'Fridge, "XL"' }], today)
assert.ok(csv.startsWith('name,room,category,serial,value,purchased,warranty_months,warranty_ends,status\r\n'))
assert.ok(csv.includes('"Fridge, ""XL"""'))
assert.ok(csv.includes('2027-12-01'))
assert.equal(totalValue([item('2026-01-01', 0), item('2026-01-01', 0)]), 1000)

// gardencalc: 4 x 2 x 1 ft bed = 8 ft3; 8 x 1.1 / 1.5 = 5.87 -> 6 bags; 1 m3 = 35.31 ft3
near(bedVolumeFt3(4, 2, 1, 'ft'), 8, 1e-9)
near(bedVolumeFt3(1, 1, 1, 'm'), 35.3147, 0.001)
assert.equal(bagsNeeded(8, 1.5), 6)
assert.equal(bagsNeeded(0, 1.5), 0)
assert.equal(plantsFor('carrot', 10), 160)
assert.equal(plantsFor('tomato', 3), 3)
assert.equal(companion('basil', 'tomato'), 'good')
assert.equal(companion('onion', 'bean'), 'avoid')
assert.equal(companion('lettuce', 'tomato'), 'neutral')
assert.equal(companion('tomato', 'tomato'), 'same')

console.log('OK')
