/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { gifSize, countColors, medianCut, indexFrame, encodeGif } from '../src/lib/image/gif.ts'
import { clampSize, clampPad, fitRect, shadowRect, studioName } from '../src/lib/marketing/studio.ts'
import { newSession, sealVault, openVault, parseVaultText, toVaultFile, VaultError } from '../src/lib/security/vault.ts'

// ---- GIF: independent decoder for structure and LZW round trip ----
function lzwDecode(data, m) {
  const clear = 1 << m, eoi = clear + 1
  let codeSize = m + 1, next = eoi + 1, prev = -1
  const table = []
  const expand = (c) => (c < clear ? [c] : table[c])
  const out = []
  let bitPos = 0
  const readCode = () => {
    let v = 0
    for (let i = 0; i < codeSize; i++, bitPos++) v |= ((data[bitPos >> 3] >> (bitPos & 7)) & 1) << i
    return v
  }
  for (;;) {
    const c = readCode()
    if (c === clear) { codeSize = m + 1; next = eoi + 1; prev = -1; table.length = 0; continue }
    if (c === eoi) break
    let entry
    if (c < next && (c < clear || table[c])) entry = expand(c)
    else if (c === next && prev >= 0) entry = [...expand(prev), expand(prev)[0]]
    else throw new Error('bad LZW code ' + c)
    out.push(...entry)
    if (prev >= 0 && next < 4096) {
      table[next++] = [...expand(prev), entry[0]]
      if (next === 1 << codeSize && codeSize < 12) codeSize++
    }
    prev = c
  }
  return out
}

function parseGif(b) {
  const u16 = (p) => b[p] | (b[p + 1] << 8)
  const sig = String.fromCharCode(...b.slice(0, 6))
  const packed = b[10]
  let p = 13
  if (packed & 0x80) p += 3 * (1 << ((packed & 7) + 1))
  const frames = []
  const delays = []
  let loop = null
  const subBlocks = (q) => {
    const parts = []
    while (b[q] !== 0) { parts.push(b.slice(q + 1, q + 1 + b[q])); q += 1 + b[q] }
    return { data: Uint8Array.from(parts.flatMap((x) => [...x])), next: q + 1 }
  }
  while (p < b.length) {
    const tag = b[p]
    if (tag === 0x3b) return { sig, w: u16(6), h: u16(8), frames, delays, loop, trailerAt: p, length: b.length }
    if (tag === 0x21) {
      const label = b[p + 1]
      if (label === 0xf9) { delays.push(u16(p + 4)); p += 2 + 1 + b[p + 2] + 1 }
      else if (label === 0xff) {
        const name = String.fromCharCode(...b.slice(p + 3, p + 14))
        const r = subBlocks(p + 14)
        if (name === 'NETSCAPE2.0') loop = r.data[1] | (r.data[2] << 8)
        p = r.next
      } else throw new Error('unknown extension')
    } else if (tag === 0x2c) {
      const fw = u16(p + 5), fh = u16(p + 7)
      const minCode = b[p + 10]
      const r = subBlocks(p + 11)
      frames.push({ w: fw, h: fh, minCode, indexes: lzwDecode(r.data, minCode) })
      p = r.next
    } else throw new Error('bad block at ' + p)
  }
  throw new Error('no trailer')
}

// GIF size helper
assert.deepEqual(gifSize(1000, 500), { w: 800, h: 400 })
assert.deepEqual(gifSize(300, 200), { w: 300, h: 200 })
assert.deepEqual(gifSize(0, 0), { w: 1, h: 1 })

// palette: few colours come back exact
const fewPx = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 0, 0, 255])
assert.deepEqual(medianCut(countColors([fewPx]), 256).length, 3)
// many colours are capped
const noise = new Uint8ClampedArray(64 * 64 * 4)
let seed = 12345
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
for (let i = 0; i < noise.length; i++) noise[i] = i % 4 === 3 ? 255 : Math.floor(rnd() * 256)
const pal = medianCut(countColors([noise]), 16)
assert.ok(pal.length <= 16 && pal.length >= 8, 'median cut respects cap: ' + pal.length)
const idx = indexFrame(noise, pal)
assert.equal(idx.length, 64 * 64)
assert.ok(idx.every((v) => v < pal.length))

// encode a small 2-frame GIF and decode the structure
const tiny = (vals) => Uint8Array.from(vals)
const palette4 = [[0, 0, 0], [255, 0, 0], [0, 255, 0], [255, 255, 255]]
const gif = encodeGif(4, 3, palette4, [
  { index: tiny([0, 1, 2, 3, 3, 2, 1, 0, 0, 0, 1, 1]), delayMs: 100 },
  { index: tiny([3, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1]), delayMs: 250 },
], 0)
const g = parseGif(gif)
assert.equal(g.sig, 'GIF89a')
assert.equal(g.w, 4)
assert.equal(g.h, 3)
assert.equal(g.frames.length, 2)
assert.deepEqual(g.delays, [10, 25])
assert.equal(g.loop, 0)
assert.equal(g.trailerAt, gif.length - 1)
assert.equal(gif[gif.length - 1], 0x3b)
assert.deepEqual(g.frames[0].indexes, [0, 1, 2, 3, 3, 2, 1, 0, 0, 0, 1, 1])
assert.deepEqual(g.frames[1].indexes, [3, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1])

// long noisy frames force LZW table clears (more than 4096 codes)
const W = 300, H = 300
const big = new Uint8Array(W * H)
for (let i = 0; i < big.length; i++) big[i] = Math.floor(rnd() * 256)
const bigGif = encodeGif(W, H, Array.from({ length: 256 }, (_, i) => [i, i, i]), [{ index: big, delayMs: 20 }], 3)
const bg = parseGif(bigGif)
assert.equal(bg.loop, 3)
assert.equal(bg.frames[0].minCode, 8)
assert.deepEqual(Array.from(bg.frames[0].indexes), Array.from(big))

// repetitive frame: long dictionary entries
const rep = new Uint8Array(200 * 50).fill(7)
const repG = parseGif(encodeGif(200, 50, [[0, 0, 0], [1, 1, 1], [2, 2, 2], [3, 3, 3], [4, 4, 4], [5, 5, 5], [6, 6, 6], [7, 7, 7]], [{ index: rep, delayMs: 50 }]))
assert.deepEqual(Array.from(repG.frames[0].indexes), Array.from(rep))

assert.throws(() => encodeGif(2, 2, palette4, []), /No frames/)
assert.throws(() => encodeGif(2, 2, palette4, [{ index: new Uint8Array(3), delayMs: 10 }]), /does not match/)

// ---- Product photo studio: hand-computed values ----
assert.deepEqual(fitRect(1000, 500, 1000, 10), { x: 100, y: 300, w: 800, h: 400 })
assert.deepEqual(fitRect(500, 1000, 2000, 0), { x: 500, y: 0, w: 1000, h: 2000 })
assert.deepEqual(fitRect(0, 5, 1000, 10), { x: 0, y: 0, w: 0, h: 0 })
assert.deepEqual(shadowRect({ x: 100, y: 300, w: 800, h: 400 }), { x: 180, y: 684, w: 640, h: 32 })
assert.equal(clampSize(50), 100)
assert.equal(clampSize(9999), 4000)
assert.equal(clampSize(Number.NaN), 1000)
assert.equal(clampPad(60), 40)
assert.equal(clampPad(-5), 0)
assert.equal(studioName('shoe.final.jpg', 'jpg'), 'shoe.final-studio.jpg')
assert.equal(studioName('', 'png'), 'product-studio.png')

// ---- Vault: round trip, wrong passphrase, tampering ----
const PASS = 'correct horse battery'
const entries = [{ id: 'a1', title: 'Bank', username: 'kevin', secret: 'p@ss', note: 'hint' }]
const session = await newSession(PASS)
const file = await sealVault(session, entries)
const reloaded = parseVaultText(JSON.stringify(file))
assert.equal(reloaded.iterations, 600000)
const opened = await openVault(reloaded, PASS)
assert.deepEqual(opened.entries, entries)

await assert.rejects(openVault(reloaded, 'wrong passphrase'), (e) => e instanceof VaultError && /Wrong passphrase/.test(e.message))

const flipped = { ...reloaded, data: (reloaded.data[0] === 'A' ? 'B' : 'A') + reloaded.data.slice(1) }
await assert.rejects(openVault(flipped, PASS), (e) => e instanceof VaultError)

await assert.rejects(newSession(''), (e) => e instanceof VaultError)
assert.throws(() => toVaultFile({ ...reloaded, iterations: 1000 }), VaultError)
assert.throws(() => toVaultFile({ format: 'other' }), VaultError)
assert.throws(() => parseVaultText('not json'), VaultError)

// a second save uses a fresh IV, so the ciphertext differs
const again = await sealVault(session, entries)
assert.notEqual(again.iv, file.iv)
assert.notEqual(again.data, file.data)

console.log('OK')
