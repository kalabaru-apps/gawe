/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { terbilang, rupiahWords } from '../src/lib/letters/terbilang.ts'

assert.equal(terbilang(0), 'nol')
assert.equal(terbilang(1), 'satu')
assert.equal(terbilang(10), 'sepuluh')
assert.equal(terbilang(11), 'sebelas')
assert.equal(terbilang(19), 'sembilan belas')
assert.equal(terbilang(21), 'dua puluh satu')
assert.equal(terbilang(100), 'seratus')
assert.equal(terbilang(110), 'seratus sepuluh')
assert.equal(terbilang(1000), 'seribu')
assert.equal(terbilang(1234), 'seribu dua ratus tiga puluh empat')
assert.equal(terbilang(2000), 'dua ribu')
assert.equal(terbilang(1000000), 'satu juta')
assert.equal(terbilang(1500000), 'satu juta lima ratus ribu')
assert.equal(terbilang(2000000000), 'dua miliar')
assert.equal(terbilang(1000001), 'satu juta satu')
assert.equal(rupiahWords(25000), 'dua puluh lima ribu rupiah')
assert.throws(() => terbilang(-1))
assert.throws(() => terbilang(1.5))
console.log('OK')
