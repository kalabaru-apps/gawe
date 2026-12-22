/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/check-toolkit.ts   (Node 22.6+ strips types natively)
import assert from 'node:assert/strict'
import { subnetInfo, morseEncode, morseDecode, parseFraction, fractionOp, octalToSymbolic, symbolicToOctal, amortize, splitBill } from '../src/lib/toolkit.ts'

// Subnet
const s24 = subnetInfo('192.168.1.10/24')
assert.equal(s24.network, '192.168.1.0')
assert.equal(s24.broadcast, '192.168.1.255')
assert.equal(s24.netmask, '255.255.255.0')
assert.equal(s24.firstHost, '192.168.1.1')
assert.equal(s24.lastHost, '192.168.1.254')
assert.equal(s24.usableHosts, 254)
assert.equal(subnetInfo('10.0.0.1/0').netmask, '0.0.0.0')
assert.equal(subnetInfo('10.0.0.1/0').usableHosts, 4294967294)
assert.equal(subnetInfo('10.1.2.3/31').usableHosts, 2)
assert.equal(subnetInfo('10.1.2.3/32').firstHost, '10.1.2.3')
assert.equal(subnetInfo('172.16.5.9 255.255.255.192').network, '172.16.5.0')
assert.equal(subnetInfo('172.16.5.9 255.255.255.192').wildcard, '0.0.0.63')
assert.throws(() => subnetInfo('256.1.1.1/24'))
assert.throws(() => subnetInfo('10.0.0.1 255.0.255.0'))

// Morse
assert.equal(morseEncode('SOS'), '... --- ...')
assert.equal(morseEncode('hi there'), '.... .. / - .... . .-. .')
assert.equal(morseDecode('... --- ...'), 'SOS')
assert.equal(morseDecode('.... .. / - .... . .-. .'), 'HI THERE')

// Fractions
assert.deepEqual(parseFraction('2/4'), { num: 1, den: 2 })
assert.deepEqual(parseFraction('0.75'), { num: 3, den: 4 })
assert.deepEqual(fractionOp({ num: 1, den: 2 }, '+', { num: 1, den: 3 }), { num: 5, den: 6 })
assert.deepEqual(fractionOp({ num: 1, den: 2 }, '/', { num: 2, den: 1 }), { num: 1, den: 4 })
assert.throws(() => fractionOp({ num: 1, den: 2 }, '/', { num: 0, den: 1 }))
assert.throws(() => parseFraction('1/0'))

// Chmod
assert.equal(octalToSymbolic('755'), 'rwxr-xr-x')
assert.equal(octalToSymbolic('640'), 'rw-r-----')
assert.equal(symbolicToOctal('rwxr-xr-x'), '755')
assert.equal(symbolicToOctal('rw-r-----'), '640')

// Loan: 100,000 at 12% for 12 months → payment ≈ 8884.88
const loan = amortize(100000, 12, 12)
assert.ok(Math.abs(loan.monthlyPayment - 8884.88) < 0.01)
assert.ok(Math.abs(loan.schedule.at(-1)!.balance) < 1e-6)
assert.ok(Math.abs(loan.totalInterest - (loan.totalPaid - 100000)) < 1e-6)
assert.equal(amortize(1200, 0, 12).monthlyPayment, 100)

// Bill split: 300k bill, 10% tip, 3 people → 110k each
assert.equal(splitBill(300000, 10, 3).perPerson, 110000)

console.log('toolkit checks OK')
