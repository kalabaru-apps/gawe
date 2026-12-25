/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { extractArgs, extractName, noAudioInLog, sizeCheck } from '../src/lib/media/extract.ts'
import { audioConvArgs, audioOutputName } from '../src/lib/media/audioconv.ts'
import { parseProbe } from '../src/lib/media/probe.ts'
import { evenTimes, gridPositions, gridSize, stamp } from '../src/lib/media/frames.ts'

assert.deepEqual(extractArgs('i.mp4', 'o.mp3', 'mp3', 256), ['-i', 'i.mp4', '-vn', '-c:a', 'libmp3lame', '-b:a', '256k', 'o.mp3'])
assert.deepEqual(extractArgs('i.mp4', 'o.wav', 'wav'), ['-i', 'i.mp4', '-vn', '-c:a', 'pcm_s16le', 'o.wav'])
assert.ok(extractArgs('i', 'o.m4a', 'm4a', 128).includes('aac'))
assert.ok(extractArgs('i', 'o.ogg', 'opus', 128).includes('libopus'))
assert.equal(extractName('clip.final.mp4', 'opus'), 'clip.final-audio.ogg')
assert.ok(noAudioInLog('Output file #0 does not contain any stream'))
assert.ok(!noAudioInLog('Stream #0:1: Audio: aac'))
assert.equal(sizeCheck(400 * 1024 ** 2), 'ok')
assert.equal(sizeCheck(600 * 1024 ** 2), 'warn')
assert.equal(sizeCheck(3 * 1024 ** 3), 'refuse')

assert.deepEqual(audioConvArgs('i.wav', 'o.ogg', 'ogg', 160, 44100, 1), ['-i', 'i.wav', '-vn', '-ar', '44100', '-ac', '1', '-c:a', 'libvorbis', '-b:a', '160k', 'o.ogg'])
assert.deepEqual(audioConvArgs('i.mp3', 'o.flac', 'flac', 192, 'original', 'original'), ['-i', 'i.mp3', '-vn', '-c:a', 'flac', 'o.flac'])
assert.equal(audioOutputName('a.b.mp3', 'wav'), 'a.b-converted.wav')

const log = `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'probe.mp4':
  Duration: 00:01:05.50, start: 0.000000, bitrate: 2500 kb/s
  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 1920x1080 [SAR 1:1 DAR 16:9], 2300 kb/s, 30 fps, 30 tbr, 15360 tbn (default)
  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706d), 48000 Hz, stereo, fltp, 128 kb/s (default)
At least one output file must be specified`
const p = parseProbe(log)
assert.equal(p.container, 'mov,mp4,m4a,3gp,3g2,mj2')
assert.equal(p.duration, 65.5)
assert.equal(p.kbps, 2500)
assert.equal(p.streams.length, 2)
assert.deepEqual(p.streams[0], { index: 0, type: 'video', codec: 'h264', kbps: 2300, width: 1920, height: 1080, fps: 30 })
assert.deepEqual(p.streams[1], { index: 1, type: 'audio', codec: 'aac', kbps: 128, sampleRate: 48000, channels: 'stereo' })

assert.deepEqual(evenTimes(60, 8).slice(0, 3), [3.75, 11.25, 18.75])
assert.equal(evenTimes(60, 8).length, 8)
assert.deepEqual(evenTimes(0, 4), [])
assert.deepEqual(gridPositions(6, 4, 100, 50, 10), [
  { x: 10, y: 10 }, { x: 120, y: 10 }, { x: 230, y: 10 }, { x: 340, y: 10 }, { x: 10, y: 70 }, { x: 120, y: 70 }])
assert.deepEqual(gridSize(6, 4, 100, 50, 10), { width: 450, height: 130 })
assert.equal(stamp(3725.25), '1:02:05.3')
assert.equal(stamp(65.5), '1:05.5')
console.log('OK')
