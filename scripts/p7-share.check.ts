/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { encodeState, decodeState, MAX_SHARE_LENGTH } from '../src/lib/share/state.ts'

// Round trip: nested objects, arrays, unicode, escapes, numbers, booleans, null.
const sample = {
  text: 'Halo dunia, café, 日本語, emoji 🎉',
  nested: { list: [1, 2.5, -3, true, null, { deep: 'ü"\\\n' }], empty: {} },
  id: 'Pengaturan ✓',
}
const enc = encodeState(sample)
assert.equal(enc.ok, true)
assert.match(enc.value, /^[A-Za-z0-9_-]+$/)
assert.deepEqual(decodeState(enc.value), sample)

// Empty object and every byte-length remainder (1, 2, 3 mod 3).
for (const s of ['', 'a', 'ab', 'abc', 'abcd', 'é', 'é!']) {
  const r = encodeState({ s })
  assert.deepEqual(decodeState(r.value), { s })
}
assert.deepEqual(decodeState(encodeState({}).value), {})

// Known vector: {"a":1} -> base64url of the UTF-8 bytes.
assert.equal(encodeState({ a: 1 }).value, 'eyJhIjoxfQ')
assert.deepEqual(decodeState('eyJhIjoxfQ'), { a: 1 })

// Malformed input returns null.
for (const bad of [null, undefined, 42, '', '!!!', 'a', 'eyJhIjox', 'eyJhIjoxfQ=', 'eyJhIjox fQ', '%%%', 'W10', 'MTIz', '/w', '_w', 'eyJhIjoxfX0']) {
  assert.equal(decodeState(bad), null, `expected null for ${String(bad)}`)
}
// Valid base64url but not a JSON object.
assert.equal(decodeState('MQ'), null) // "1"
assert.equal(decodeState('WzFd'), null) // "[1]"
assert.equal(decodeState('bnVsbA'), null) // "null"
// Invalid UTF-8 bytes (0xff) decode to null.
assert.equal(decodeState('_w'), null)
assert.equal(decodeState('eyJhIjoi_w'), null)
// Over-long input is rejected before decoding.
assert.equal(decodeState('e'.repeat(MAX_SHARE_LENGTH + 1)), null)

// Size guard: encoded length above 4000 is too-large; exactly 4000 is ok.
const big = encodeState({ x: 'a'.repeat(3000) })
assert.deepEqual(big, { ok: false, reason: 'too-large' })
const fits = encodeState({ x: 'a'.repeat(2000) })
assert.equal(fits.ok, true)
assert.ok(fits.value.length <= MAX_SHARE_LENGTH)

// Non-serialisable input is invalid, never throws.
const cyc = {}
cyc.self = cyc
assert.deepEqual(encodeState(cyc), { ok: false, reason: 'invalid' })

console.log('OK')
