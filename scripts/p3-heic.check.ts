/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { isHeicFile, outputDims, outputName, describeDims, HEIC_OUTPUTS } from '../src/lib/image/heic.ts'

// file detection by name and MIME
assert.equal(isHeicFile('IMG_0001.HEIC'), true)
assert.equal(isHeicFile('scan.heif'), true)
assert.equal(isHeicFile('photo.jpg'), false)
assert.equal(isHeicFile('noext', 'image/heic'), true)
assert.equal(isHeicFile('noext', 'image/heif-sequence'), true)
assert.equal(isHeicFile('photo.png', 'image/png'), false)

// output dimensions: unchanged when small, capped by the longer edge, never zero
assert.deepEqual(outputDims(4032, 3024), { w: 4032, h: 3024 })
assert.deepEqual(outputDims(20000, 10000), { w: 16384, h: 8192 })
assert.deepEqual(outputDims(30000, 1), { w: 16384, h: 1 })
assert.deepEqual(outputDims(3.6, 2.4), { w: 4, h: 2 })
assert.deepEqual(outputDims(0, 5), { w: 1, h: 1 })
assert.deepEqual(outputDims(Number.NaN, 3), { w: 1, h: 1 })

// output file names
assert.equal(outputName('IMG_0001.HEIC', 'jpeg'), 'IMG_0001.jpg')
assert.equal(outputName('holiday.trip.heic', 'png'), 'holiday.trip.png')
assert.equal(outputName('shot.heif', 'webp'), 'shot.webp')
assert.equal(outputName('   .heic', 'jpeg'), 'image.jpg')

// display line
assert.equal(describeDims(4032, 3024), '4032 × 3024 px (12 MP)')
assert.equal(describeDims(800, 600), '800 × 600 px (0.5 MP)')

// output table
assert.deepEqual(HEIC_OUTPUTS.map((o) => o.mime), ['image/jpeg', 'image/png', 'image/webp'])

console.log('OK')
