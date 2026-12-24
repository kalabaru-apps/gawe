/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import { matchesAccept, filesFor } from '../src/lib/paste-files.ts'

const png = { name: 'shot.png', type: 'image/png' }
const pdf = { name: 'a.PDF', type: 'application/pdf' }
const csv = { name: 'x.csv', type: '' } // some OSes give no MIME
assert(matchesAccept(png, 'image/*') && !matchesAccept(png, 'application/pdf'))
assert(matchesAccept(pdf, 'application/pdf') && matchesAccept(pdf, '.pdf'))
assert(matchesAccept(csv, '.csv,text/csv') && !matchesAccept(csv, 'image/*'))
assert(matchesAccept(png, '')) // no accept = anything
assert.strictEqual(filesFor([png, pdf], 'image/*', true).length, 1)
assert.strictEqual(filesFor([png, png], 'image/*', false).length, 1)
assert.strictEqual(filesFor([png, png], 'image/*', true).length, 2)
console.log('OK')
