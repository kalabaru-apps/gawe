/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { supportedMimes, extForMime, webcamFilename, formatTimer, buildConstraints, mimeLabel, explainMediaError } from '../src/lib/media/webcam.ts'
import { integratedLufs, samplePeakDb, truePeakDb, normaliseGainDb, applyGain, dbToGain } from '../src/lib/media/loudness.ts'
import { mixClips, mixedLength, resampleLinear } from '../src/lib/media/mix.ts'
import { semitoneRatio, atempoChain, buildFilter, pitchArgs, pitchOutputName } from '../src/lib/media/pitch.ts'
import { windowDb, detectSilences, cutRanges, keepRanges, applyKeep, silencesCsv } from '../src/lib/media/silence.ts'
import { detectPitch, describeFreq, noteLabel, nearestString, midiToFreq, TUNINGS } from '../src/lib/media/pitch-detect.ts'
import { tapBpm, tickInfo, tickSeconds, clampBpm } from '../src/lib/media/metronome.ts'
import { seededRng, fillWhite, fillPink, fillBrown, dropletTimes, sleepGain, formatCountdown } from '../src/lib/media/ambient.ts'

const sine = (f, sr, sec, amp) => { const o = new Float32Array(Math.round(sr * sec)); for (let i = 0; i < o.length; i++) o[i] = amp * Math.sin((2 * Math.PI * f * i) / sr); return o }
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`)

// webcam
assert.deepEqual(supportedMimes((t) => t === 'video/webm' || t === 'video/mp4'), ['video/webm', 'video/mp4'])
assert.deepEqual(supportedMimes(() => { throw new Error('x') }), [])
assert.equal(extForMime('video/mp4;codecs=avc1'), 'mp4'); assert.equal(extForMime('video/webm;codecs=vp9'), 'webm')
assert.equal(webcamFilename('video', new Date(2026, 11, 25, 9, 5, 7), 'webm'), 'webcam-20261225-090507.webm')
assert.equal(webcamFilename('snapshot', new Date(2026, 0, 2, 3, 4, 5), '.png'), 'snapshot-20260102-030405.png')
assert.equal(formatTimer(65), '01:05'); assert.equal(formatTimer(3725), '1:02:05')
assert.equal(mimeLabel('video/webm;codecs=vp9,opus'), 'WEBM (vp9)')
const bc = buildConstraints({ video: true, audio: true, width: 1280, height: 720, videoId: 'cam1' })
assert.equal(bc.video.width.ideal, 1280); assert.equal(bc.video.deviceId.ideal, 'cam1'); assert.equal(bc.audio, true)
assert.equal(buildConstraints({ video: false, audio: true }).video, false)
assert.match(explainMediaError('NotAllowedError').en, /denied/)

// loudness: K-weighting gains +0.691 dB at 997 Hz, cancelling the -0.691 offset: a 997 Hz sine of peak 0.1 (-20 dBFS) reads 10log10(0.1^2/2) = -23.01 LUFS (BS.1770 reference: 0 dBFS sine = -3.01 LUFS)
const s997 = sine(997, 48000, 10, 0.1)
const expected = 10 * Math.log10(0.01 / 2)
close(expected, -23.01, 0.01, 'formula')
close(integratedLufs([s997], 48000), expected, 0.5, 'mono LUFS')
close(integratedLufs([s997, s997], 48000), expected + 3.0103, 0.5, 'stereo LUFS')
close(integratedLufs([s997], 44100), expected, 0.5, 'LUFS at 44.1k')
assert.equal(integratedLufs([new Float32Array(48000)], 48000), -Infinity)
assert.equal(integratedLufs([new Float32Array(100)], 48000), -Infinity)
close(samplePeakDb([s997]), -20, 0.01, 'peak')
assert.ok(truePeakDb([s997]) >= samplePeakDb([s997]) - 1e-9)
close(truePeakDb([sine(11025, 44100, 1, 1)]), 0, 0.5, 'true peak of fs/4 sine')
close(normaliseGainDb(-23.01, -16), 7.01, 1e-9, 'gain'); assert.equal(normaliseGainDb(-Infinity, -16), 0)
close(integratedLufs(applyGain([s997], dbToGain(7.01)), 48000), -16, 0.5, 'normalised')
// gated: quiet half does not drag down a loud half
const loud = sine(997, 48000, 5, 0.1), quiet = sine(997, 48000, 5, 0.001)
const both = new Float32Array(loud.length * 2); both.set(loud); both.set(quiet, loud.length)
close(integratedLufs([both], 48000), expected, 0.6, 'relative gate')

// mix
const A = { channels: [new Float32Array(100).fill(0.5)], sampleRate: 1000 }
const B = { channels: [new Float32Array(100).fill(0.5)], sampleRate: 1000 }
const g = mixClips([A, B], [{ mode: 'gap', seconds: 0.05 }], 1000)
assert.equal(g[0].length, 250); assert.equal(g[0][99], 0.5); assert.equal(g[0][100], 0); assert.equal(g[0][149], 0); assert.equal(g[0][150], 0.5); assert.equal(g[1].length, 250)
const x = mixClips([A, B], [{ mode: 'crossfade', seconds: 0.04 }], 1000)
assert.equal(x[0].length, 160); assert.equal(x[0][59], 0.5)
// equal-power on equal signals: mid sample = 0.5*(cos+sin) ~ 0.707 (>0.5)
close(x[0][80], 0.5 * (Math.cos(0.5 * Math.PI / 2) + Math.sin(0.5 * Math.PI / 2)), 0.02, 'crossfade mid')
assert.equal(mixedLength([100, 100, 100], [{ mode: 'gap', n: 10 }, { mode: 'crossfade', n: 30 }]), 100 + 10 + 100 + 70)
assert.equal(mixedLength([50, 50], [{ mode: 'crossfade', n: 500 }]), 50)
assert.equal(resampleLinear(Float32Array.from([0, 1, 2, 3]), 1000, 2000).length, 8)
const rs = mixClips([{ channels: [Float32Array.from([1, 1, 1, 1])], sampleRate: 1000 }], [], 2000)
assert.equal(rs[0].length, 8)

// pitch filters
close(semitoneRatio(12), 2, 1e-12, '+12'); close(semitoneRatio(-12), 0.5, 1e-12, '-12'); close(semitoneRatio(7), 1.498307, 1e-6, '+7')
assert.deepEqual(atempoChain(4), ['atempo=2', 'atempo=2'])
assert.deepEqual(atempoChain(0.25), ['atempo=0.5', 'atempo=0.5'])
assert.deepEqual(atempoChain(1.5), ['atempo=1.5'])
assert.deepEqual(atempoChain(3), ['atempo=2', 'atempo=1.5'])
assert.deepEqual(atempoChain(1), []); assert.deepEqual(atempoChain(0), [])
assert.equal(buildFilter('speed', 1), 'anull')
assert.equal(buildFilter('speed', 4), 'atempo=2,atempo=2')
assert.equal(pitchOutputName('song.mp3', 'pitch', 2, 'wav'), 'song-pitch+2.wav')
assert.equal(pitchOutputName('song.mp3', 'pitch', -3, 'wav'), 'song-pitch-3.wav')
assert.equal(pitchOutputName('song.mp3', 'speed', 1.25, 'wav'), 'song-speed1.25x.wav')
assert.equal(pitchOutputName('a.b.mp3', 'vari', 1.25, 'mp3'), 'a.b-tape1.25x.mp3')
assert.equal(pitchOutputName('.mp3', 'vari', 2, 'wav'), 'audio-tape2x.wav')
assert.equal(buildFilter('pitch', 12), 'aresample=44100,asetrate=88200,aresample=44100,atempo=0.5')
assert.equal(buildFilter('pitch', 24), 'aresample=44100,asetrate=176400,aresample=44100,atempo=0.5,atempo=0.5')
assert.equal(buildFilter('vari', 2), 'aresample=44100,asetrate=88200,aresample=44100')
assert.deepEqual(pitchArgs('in.mp3', 'out.wav', 'wav', 192, 'atempo=2').slice(0, 5), ['-i', 'in.mp3', '-vn', '-af', 'atempo=2'])

// silence: tone 0.5 s, silence 1 s, tone 0.5 s at 8 kHz
const sr = 8000
const sig = new Float32Array(16000)
sig.set(sine(440, sr, 0.5, 0.5), 0); sig.set(sine(440, sr, 0.5, 0.5), 12000)
const sil = detectSilences([sig], sr, -40, 0.3)
assert.deepEqual(sil, [{ start: 4000, end: 12000 }])
assert.deepEqual(detectSilences([sig], sr, -40, 1.5), [])
const wdb = windowDb([sig], sr); assert.equal(wdb.length, 200); assert.equal(wdb[60], -Infinity); close(wdb[10], 10 * Math.log10(0.125), 0.3, 'tone rms')
const cr = cutRanges(sil, sr, 'remove', 0.1, 0); assert.deepEqual(cr, [{ start: 4800, end: 11200 }])
assert.deepEqual(keepRanges(cr, 16000), [{ start: 0, end: 4800 }, { start: 11200, end: 16000 }])
assert.deepEqual(keepRanges(cutRanges(sil, sr, 'remove', 0, 0), 16000), [{ start: 0, end: 4000 }, { start: 12000, end: 16000 }])
assert.deepEqual(cutRanges(sil, sr, 'shorten', 0, 0.5), [{ start: 6000, end: 10000 }])
assert.deepEqual(cutRanges(sil, sr, 'shorten', 0, 2), [])
const kept = applyKeep([sig], keepRanges(cutRanges(sil, sr, 'remove', 0, 0), 16000))
assert.equal(kept[0].length, 8000); assert.equal(kept[0][4000], sig[12000])
assert.equal(silencesCsv(sil, sr), 'start_s,end_s,duration_s\n0.500,1.500,1.000')
const sil2 = detectSilences([sig], sr, -40, 0.3); assert.equal(sil2.length, 1)
// trailing silence runs to the end
const tail = new Float32Array(8000); tail.set(sine(440, sr, 0.25, 0.5), 0)
assert.deepEqual(detectSilences([tail], sr, -40, 0.3), [{ start: 2000, end: 8000 }])

// pitch detect
const d440 = detectPitch(sine(440, 44100, 0.2, 0.5).subarray(0, 4096), 44100)
assert.ok(d440); assert.equal(describeFreq(d440.freq).name, 'A'); assert.equal(describeFreq(d440.freq).octave, 4); close(describeFreq(d440.freq).cents, 0, 1, '440 cents')
const dE2 = detectPitch(sine(82.41, 44100, 0.3, 0.5).subarray(0, 4096), 44100)
assert.ok(dE2); assert.equal(noteLabel(describeFreq(dE2.freq).midi), 'E2'); close(describeFreq(dE2.freq).cents, 0, 1, 'E2 cents')
assert.equal(detectPitch(new Float32Array(4096), 44100), null)
const dA415 = describeFreq(415, 415); assert.equal(dA415.name, 'A'); close(dA415.cents, 0, 1e-9, 'A4=415')
close(describeFreq(452.89).cents, 50, 0.1, 'quarter-tone'); // 440*2^(0.5/12)=452.89
const sharp = describeFreq(440 * Math.pow(2, 20 / 1200)); close(sharp.cents, 20, 1e-6, 'cents')
assert.equal(describeFreq(0), null)
assert.equal(noteLabel(69), 'A4'); assert.equal(noteLabel(40), 'E2'); assert.equal(noteLabel(60), 'C4')
close(midiToFreq(40), 82.4069, 0.001, 'E2 Hz')
assert.deepEqual(TUNINGS.find((t) => t.id === 'guitar').notes.map(noteLabel), ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'])
assert.equal(nearestString(110, TUNINGS[0].notes).midi, 45)

// metronome
assert.equal(tapBpm([0]), null)
assert.equal(tapBpm([0, 500, 1000, 1500]), 120)
assert.equal(tapBpm([0, 500, 1000, 5000, 5400, 5800]), 150) // gap over 2 s restarts the run
assert.equal(tapBpm([0, 600, 1200], 2), 100)
assert.equal(clampBpm(1000), 300); assert.equal(clampBpm(5), 30)
close(tickSeconds(120, 1), 0.5, 1e-12, 'tick'); close(tickSeconds(60, 4), 0.25, 1e-12, 'sub tick')
assert.deepEqual(tickInfo(0, 4, 1), { beat: 0, sub: 0, accent: 'bar' })
assert.deepEqual(tickInfo(5, 4, 1), { beat: 1, sub: 0, accent: 'beat' })
assert.deepEqual(tickInfo(9, 3, 2), { beat: 1, sub: 1, accent: 'sub' })
assert.equal(tickInfo(12, 3, 2).accent, 'bar')

// ambient
const N = 1 << 18, SR = 44100
const bandDb = (x) => {
  const L = 1 << 13, acc = new Float64Array(L / 2)
  for (let s = 0; s + L <= x.length; s += L) {
    const re = new Float64Array(L), im = new Float64Array(L)
    for (let i = 0; i < L; i++) re[i] = x[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / L))
    for (let i = 1, j = 0; i < L; i++) { let bit = L >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] } }
    for (let len = 2; len <= L; len <<= 1) {
      const ang = (-2 * Math.PI) / len
      for (let i = 0; i < L; i += len) for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k), wi = Math.sin(ang * k)
        const ur = re[i + k], ui = im[i + k]
        const vr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi, vi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi
      }
    }
    for (let k = 0; k < L / 2; k++) acc[k] += re[k] * re[k] + im[k] * im[k]
  }
  const out = []
  for (let f = 400; f < 6400; f *= 2) {
    let p = 0
    for (let k = Math.round((f * L) / SR); k < Math.round((2 * f * L) / SR); k++) p += acc[k]
    out.push(10 * Math.log10(p))
  }
  return out
}
const slope = (b) => (b[b.length - 1] - b[0]) / (b.length - 1)
const white = fillWhite(new Float32Array(N), seededRng(1)), pink = fillPink(new Float32Array(N), seededRng(2)), brown = fillBrown(new Float32Array(N), seededRng(3))
close(slope(bandDb(white)), 3, 1, 'white slope per octave band')
close(slope(bandDb(pink)), 0, 1, 'pink slope per octave band')
close(slope(bandDb(brown)), -3, 1.2, 'brown slope per octave band')
assert.ok(white.every((v) => Math.abs(v) <= 0.5)); assert.ok(brown.every((v) => Math.abs(v) <= 1))
assert.ok(pink.every((v) => Math.abs(v) < 1.5))
const r1 = fillWhite(new Float32Array(10), seededRng(9)), r2 = fillWhite(new Float32Array(10), seededRng(9)); assert.deepEqual(r1, r2)
const drops = dropletTimes(seededRng(5), 100, 4)
assert.ok(drops.length > 300 && drops.length < 500); assert.ok(drops.every((t, i) => t >= 0 && t < 100 && (i === 0 || t >= drops[i - 1])))
assert.deepEqual(dropletTimes(seededRng(5), 10, 0), [])
assert.equal(sleepGain(0, 600, 30), 1); assert.equal(sleepGain(570, 600, 30), 1); close(sleepGain(585, 600, 30), 0.5, 1e-12, 'fade'); assert.equal(sleepGain(600, 600, 30), 0)
assert.equal(sleepGain(5, 10, 0), 1); close(sleepGain(5, 10, 100), 0.5, 1e-12, 'fade longer than timer')
assert.equal(formatCountdown(90), '1:30'); assert.equal(formatCountdown(0.2), '0:01'); assert.equal(formatCountdown(-3), '0:00')

console.log('OK')
