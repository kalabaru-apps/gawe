/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { encodeSignal, decodeSignal } from '../src/lib/devices/codec.ts'
import { splitFile, encodeChunk, decodeChunk, joinChunks, sha256Hex, parseControl, encodeControl, chunkCount } from '../src/lib/devices/framing.ts'
import { verificationCode, fingerprints } from '../src/lib/devices/sas.ts'

const fp = (hex) => hex.match(/../g).join(':')
const sdp = (hex, ice) => [
  'v=0', 'o=- 4611731400430051336 2 IN IP4 127.0.0.1', 's=-', 't=0 0',
  'a=group:BUNDLE 0', 'a=msid-semantic: WMS',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
  `a=ice-ufrag:${ice}`, `a=ice-pwd:${ice}${ice}${ice}${ice}`,
  'a=ice-options:trickle', `a=fingerprint:sha-256 ${fp(hex)}`, 'a=setup:actpass',
  'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144',
  'a=candidate:1 1 udp 2130706431 192.168.1.20 54321 typ host', 'a=end-of-candidates', '',
].join('\r\n')

const HEX_A = 'AB'.repeat(32)
const HEX_B = '12'.repeat(32)
const SDP_A = sdp(HEX_A, 'uA01')
const SDP_B = sdp(HEX_B, 'uB02')
const SDP_C = sdp('EE'.repeat(32), 'uC03')

async function main() {
  // codec: raw and compressed paths both round trip
  const offer = { kind: 'offer', sdp: SDP_A }
  const rawText = await encodeSignal(offer, false)
  assert.ok(rawText.startsWith('AX'), 'raw version byte 1 expected')
  assert.deepEqual(await decodeSignal(rawText), offer)
  const zText = await encodeSignal(offer, true)
  assert.ok(zText.length < rawText.length, 'compressed should be shorter for repetitive SDP')
  assert.deepEqual(await decodeSignal(zText), offer)
  assert.deepEqual(await decodeSignal(' ' + zText.slice(0, 20) + '\n' + zText.slice(20) + ' '), offer)
  const ans = await decodeSignal(await encodeSignal({ kind: 'answer', sdp: SDP_B }, false))
  assert.equal(ans.kind, 'answer')
  await assert.rejects(decodeSignal('hello world!'), /Not a valid link code/)
  await assert.rejects(decodeSignal(''), /Not a valid link code/)

  // framing: split, shuffle, join
  const size = 50_000
  const bytes = new Uint8Array(size)
  let seed = 7
  for (let i = 0; i < size; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; bytes[i] = seed & 255 }
  const chunks = splitFile(bytes).map((c) => decodeChunk(encodeChunk(c)))
  assert.equal(chunks.length, chunkCount(size))
  assert.equal(chunks.length, 4)
  const shuffled = [chunks[2], chunks[0], chunks[3], chunks[1]]
  assert.deepEqual(joinChunks(shuffled, size), bytes)
  assert.throws(() => joinChunks([chunks[0], chunks[1], chunks[2]], size), /Missing chunks/)
  assert.deepEqual(joinChunks([], 0), new Uint8Array(0))

  // SHA-256 of 'abc'
  assert.equal(await sha256Hex(new TextEncoder().encode('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')

  // control messages: validated and name sanitised
  const ctl = parseControl(encodeControl({ k: 'file', name: '..\\evil:x.exe', size: 5, type: 'x', sha256: '0'.repeat(64), chunks: 1 }))
  assert.equal(ctl.name, '..evilx.exe')
  assert.equal(parseControl('{"k":"file","name":"a","size":5,"sha256":"00","chunks":1}'), null)
  assert.equal(parseControl('nope'), null)
  assert.deepEqual(parseControl(encodeControl({ k: 'confirm' })), { k: 'confirm' })

  // SAS: same for both orders, different for different fingerprints
  const ab = await verificationCode(SDP_A, SDP_B)
  const ba = await verificationCode(SDP_B, SDP_A)
  assert.equal(ab, ba)
  assert.match(ab, /^\d{3} \d{3}$/)
  const ac = await verificationCode(SDP_A, SDP_C)
  assert.notEqual(ab, ac)
  assert.deepEqual(fingerprints(SDP_A), ['SHA-256 ' + fp(HEX_A)])
  await assert.rejects(verificationCode('v=0', SDP_B), /No DTLS fingerprint/)

  console.log('OK')
}

main().catch((e) => { console.error(e); process.exit(1) })
