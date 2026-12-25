/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { parseSubtitles, shiftCues, toVtt, toSrt, toLrc, validateCues, splitCue, mergeCues, scaleCues, scaleFactor, replaceAll, formatTime } from '../src/lib/media/subtitles.ts'
import { parseChapters, validateChapters, formatStamp, parseStamp, chaptersToText } from '../src/lib/media/chapters.ts'
import { scrollSpeedPxPerSec, estimatedReadTime } from '../src/lib/media/teleprompter.ts'

const srt = '1\r\n00:00:01,000 --> 00:00:03,500\r\nHello\r\nworld\r\n\r\n2\r\n00:00:03,000 --> 00:00:05,000\r\nOverlap\r\n'
const s = parseSubtitles(srt)
assert.equal(s.format, 'srt'); assert.equal(s.cues.length, 2)
assert.deepEqual(s.cues[0], { start: 1000, end: 3500, text: 'Hello\nworld' })
const v = parseSubtitles('WEBVTT\n\nNOTE x\n\nintro\n00:01.000 --> 00:02.500 align:start position:0%\nHi\n\n00:00:03.000 --> 00:00:04.000\nBye\n')
assert.equal(v.format, 'vtt'); assert.equal(v.cues.length, 2)
assert.deepEqual(v.cues[0], { start: 1000, end: 2500, text: 'Hi' })
assert.equal(formatTime(shiftCues([{ start: 1000, end: 2000, text: 'a' }], 1500)[0].start), '00:00:02,500')
assert.equal(validateCues(s.cues).some((i) => i.code === 'overlap' && i.index === 1), true)
assert.equal(validateCues([{ start: 0, end: 8000, text: 'x'.repeat(43) + '\na\nb' }]).map((i) => i.code).sort().join(), 'line-too-long,too-long,too-many-lines')
assert.equal(validateCues([{ start: 5, end: 5, text: 'x' }])[0].code, 'end-before-start')
assert.ok(toVtt(s.cues).startsWith('WEBVTT'))
assert.ok(toVtt(s.cues).includes('00:00:01.000 --> 00:00:03.500'))
assert.ok(toSrt(v.cues).startsWith('1\n00:00:01,000 --> 00:00:02,500'))
assert.equal(toLrc([{ start: 65430, end: 70000, text: 'Line' }]).trim(), '[01:05.43]Line')
const l = parseSubtitles('[00:01.50]One\n[00:04.00]Two')
assert.equal(l.format, 'lrc'); assert.deepEqual(l.cues[0], { start: 1500, end: 4000, text: 'One' })
assert.equal(splitCue([{ start: 0, end: 4000, text: 'a b c d' }], 0).map((c) => c.text + c.end).join('|'), 'a b2000|c d4000')
assert.deepEqual(mergeCues([{ start: 0, end: 1, text: 'a' }, { start: 1, end: 2, text: 'b' }], 0), [{ start: 0, end: 2, text: 'a\nb' }])
assert.equal(scaleCues([{ start: 1000, end: 2000, text: '' }], scaleFactor(23.976, 25))[0].start, 959)
assert.equal(replaceAll([{ start: 0, end: 1, text: 'Cat cat' }], 'cat', 'dog').count, 2)

const ch = parseChapters('Intro text\n0:00 Intro\n1:30 - Main\n10:05 Outro\n1:02:03 Late')
assert.deepEqual(ch.map((c) => c.time), [0, 90, 605, 3723]); assert.equal(ch[1].title, 'Main')
assert.deepEqual(validateChapters(ch), [])
assert.ok(validateChapters(parseChapters('0:05 a\n1:00 b\n2:00 c')).some((i) => i.code === 'first-not-zero'))
assert.ok(validateChapters(parseChapters('0:00 a\n0:05 b\n2:00 c')).some((i) => i.code === 'too-short' && i.index === 0))
assert.ok(validateChapters(parseChapters('0:00 a\n1:00 b')).some((i) => i.code === 'too-few'))
assert.ok(validateChapters(parseChapters('0:00 a\n1:00 b\n2:00 c'), 125).some((i) => i.code === 'too-short' && i.index === 2))
assert.equal(formatStamp(3725), '1:02:05'); assert.equal(parseStamp('1:02:03'), 3723)
assert.equal(chaptersToText(ch.slice(0, 2)), '0:00 Intro\n1:30 Main')

assert.equal(scrollSpeedPxPerSec(150, 10, 40), 10)
assert.equal(estimatedReadTime(300, 150), 2)
assert.equal(scrollSpeedPxPerSec(0, 10, 40), 0)
console.log('OK')
