/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { videoBitrate, compressArgs, sizeState, suffixName } from '../src/lib/media/compress.ts'
import { parseTime, formatTime, trimArgs, outExt } from '../src/lib/media/trim.ts'
import { gifFilter, gifGraph, gifArgs } from '../src/lib/media/gif.ts'

// 10 MiB * 8 * 0.95 / 60 - 128000
assert.equal(videoBitrate(10, 60), Math.floor((10 * 1048576 * 8 * 0.95) / 60 - 128000))
assert.ok(Math.abs(videoBitrate(10, 60) - 1_200_000) < 2000)
assert.equal(videoBitrate(0, 60), 0)
assert.equal(videoBitrate(1, 10000), 0)
assert.ok(compressArgs('i.mp4', 'o.mp4', 1_200_196).includes('1200k'))
assert.equal(sizeState(100), 'ok'); assert.equal(sizeState(600 * 1048576), 'warn'); assert.equal(sizeState(3 * 1024 ** 3), 'refuse')
assert.equal(suffixName('a.b.mov', 'compressed', 'mp4'), 'a.b-compressed.mp4')

assert.equal(parseTime('1:05.5'), 65.5)
assert.equal(parseTime('1:02:05.25'), 3725.25)
assert.equal(parseTime('abc'), null)
assert.equal(formatTime(3725.25), '1:02:05.25')
assert.equal(formatTime(65.5), '1:05.5')
assert.ok(trimArgs('i.mp4', 'o.mp4', 1, 5, 'fast').join(' ').includes('-c copy'))
assert.ok(!trimArgs('i.mp4', 'o.mp4', 1, 5, 'fast', { x: 0, y: 0, w: 100, h: 100 }).join(' ').includes('-c copy'))
assert.ok(trimArgs('i.mp4', 'o.mp4', 1, 5, 'precise', { x: 1, y: 2, w: 101, h: 99 }).includes('crop=100:98:1:2'))
assert.equal(outExt('x.MKV', false), 'mkv'); assert.equal(outExt('x.mkv', true), 'mp4')

assert.ok(gifFilter(12, 480).includes('fps=12,scale=480:-1:flags=lanczos'))
assert.ok(gifGraph(12, 480).includes('palettegen') && gifGraph(12, 480).includes('paletteuse'))
assert.ok(gifArgs('i.mp4', 'o.gif', 0, 99, 12, 480).includes('20.000'))
console.log('OK')
