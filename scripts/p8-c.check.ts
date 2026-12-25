/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { encodeWav } from '../src/lib/media/wav.ts'
import { pickMimeType, formatElapsed, SCREEN_MIME_TYPES } from '../src/lib/media/recorder.ts'
import { computePeaks, fadeGain, cutWithFade } from '../src/lib/media/peaks.ts'

const w = encodeWav([new Float32Array(100)], 44100)
assert.equal(w.length, 44 + 200)
const txt = (o, n) => String.fromCharCode(...w.slice(o, o + n))
assert.equal(txt(0, 4), 'RIFF'); assert.equal(txt(8, 4), 'WAVE'); assert.equal(txt(12, 4), 'fmt '); assert.equal(txt(36, 4), 'data')
const dv = new DataView(w.buffer)
assert.equal(dv.getUint32(40, true), 200); assert.equal(dv.getUint32(4, true), 36 + 200); assert.equal(dv.getUint32(24, true), 44100)
const s = encodeWav([Float32Array.of(1, -1), Float32Array.of(0, 0.5)], 8000)
assert.equal(s.length, 44 + 8); assert.equal(new DataView(s.buffer).getInt16(44, true), 32767); assert.equal(new DataView(s.buffer).getInt16(48, true), -32768)

assert.equal(pickMimeType(() => true), SCREEN_MIME_TYPES[0])
assert.equal(pickMimeType((t) => t === 'video/webm'), 'video/webm')
assert.equal(pickMimeType((t) => t.includes('vp8')), 'video/webm;codecs=vp8,opus')
assert.equal(pickMimeType(() => false), '')
assert.equal(formatElapsed(65), '01:05'); assert.equal(formatElapsed(3725), '1:02:05'); assert.equal(formatElapsed(-3), '00:00'); assert.equal(formatElapsed(NaN), '00:00')

const p = computePeaks(Float32Array.of(0, 1, -1, 0.5, 0.2, -0.4, 0, 0), 4)
assert.deepEqual([...p.max], [1, 0.5, 0.2, 0].map(Math.fround)); assert.deepEqual([...p.min], [0, -1, -0.4, 0].map(Math.fround))
assert.equal(fadeGain(0, 10, 2, 2), 0); assert.equal(fadeGain(1, 10, 2, 2), 0.5); assert.equal(fadeGain(5, 10, 2, 2), 1)
assert.equal(fadeGain(9, 10, 2, 2), 0.5); assert.equal(fadeGain(10, 10, 2, 2), 0); assert.equal(fadeGain(3, 10, 0, 0), 1)
const cut = cutWithFade([new Float32Array(10).fill(1)], 10, 0, 1, 0.5, 0)
assert.equal(cut[0].length, 10); assert.equal(cut[0][0], 0); assert.ok(Math.abs(cut[0][2] - 0.4) < 1e-6); assert.equal(cut[0][9], 1)
console.log('OK')
