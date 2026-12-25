/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { convertArgs, outputName, scaleFilter } from '../src/lib/media/convert.ts'

assert.equal(outputName('holiday.MOV', 'mp4'), 'holiday-converted.mp4')
assert.equal(outputName('a.b.c.avi', 'webm'), 'a.b.c-converted.webm')
assert.equal(outputName('noext', 'mp4'), 'noext-converted.mp4')
assert.equal(scaleFilter('original'), null)
assert.equal(scaleFilter('720'), 'scale=-2:720')
const a = convertArgs('in.mov', 'out.mp4', 'mp4', '720', 28)
assert.deepEqual(a.slice(0, 4), ['-i', 'in.mov', '-vf', 'scale=-2:720'])
assert.ok(a.includes('libx264') && a.includes('28') && a.at(-1) === 'out.mp4')
const w = convertArgs('in.mp4', 'out.webm', 'webm', 'original', 32)
assert.ok(!w.includes('-vf') && w.includes('libvpx-vp9') && w.includes('libopus'))
console.log('OK')
