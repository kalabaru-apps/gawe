/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/pdf-core.check.ts
import assert from 'node:assert/strict'
import { parsePageRanges, formatPageRanges } from '../src/lib/pdf/ranges.ts'
import { withSuffix, formatBytes } from '../src/lib/pdf/pdfjs.ts'

assert.deepEqual(parsePageRanges('1-3, 5, 8-', 10).pages, [0, 1, 2, 4, 7, 8, 9])
assert.deepEqual(parsePageRanges('-2', 5).pages, [0, 1])
assert.deepEqual(parsePageRanges('3,1,3', 5).pages, [2, 0])
assert.deepEqual(parsePageRanges('', 5), { pages: [], error: '' })
assert.ok(parsePageRanges('0', 5).error)
assert.ok(parsePageRanges('6', 5).error.includes('5 pages'))
assert.ok(parsePageRanges('4-2', 5).error.includes('backwards'))
assert.ok(parsePageRanges('a', 5).error)
assert.equal(formatPageRanges([0, 1, 2, 4, 7, 8]), '1-3, 5, 8-9')
assert.equal(withSuffix('report.final.pdf', '-redacted'), 'report.final-redacted.pdf')
assert.equal(formatBytes(1536), '1.5 KB')
console.log('pdf-core OK')
