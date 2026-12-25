/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { bitOp, toSigned, parseBig, hexOf, bitsOf, encodeFloat, decodeFloat, floatParts, roundingError, parseHexBits } from '../src/lib/dev/bits.ts'
import { parseV6, compressV6, expandV6, parseV6Cidr, rangeV6, splitV6, classifyV6 } from '../src/lib/dev/ipv6.ts'
import { planVlsm } from '../src/lib/dev/vlsm.ts'
import { parseRegex, astString, explainRegex, toRailroad } from '../src/lib/dev/regex-parse.ts'
import { buildJwt, verifyJwt, signHs, b64urlDecode, b64urlEncode } from '../src/lib/security/jwt-build.ts'

// ---- bits
assert.equal(encodeFloat(0.1, 'f32'), 0x3dcccccdn)
assert.equal(encodeFloat(0.1, 'f32').toString(16), '3dcccccd')
assert.equal(encodeFloat(1, 'f64'), 0x3ff0000000000000n)
assert.equal(bitOp('ushr', -1n, 0n, 32), 4294967295n)
assert.equal(bitOp('ushr', -1n, 1n, 32), 2147483647n)
assert.equal(bitOp('not', 0x0fn, 0n, 8), 0xf0n)
assert.equal(hexOf(bitOp('not', 0x0fn, 0n, 8), 8), '0xF0')
assert.equal(toSigned(0xf0n, 8), -16n)
assert.equal(bitOp('shr', 0xf0n, 2n, 8), 0xfcn) // arithmetic keeps sign
assert.equal(bitOp('ushr', 0xf0n, 2n, 8), 0x3cn)
assert.equal(bitOp('shl', 0xf0n, 1n, 8), 0xe0n)
assert.equal(bitOp('xor', 0xffn, 0x0fn, 8), 0xf0n)
assert.equal(bitOp('and', parseBig('0b1100'), parseBig('0xA'), 8), 8n)
assert.equal(bitOp('or', 1n << 63n, 1n, 64), (1n << 63n) | 1n)
assert.equal(bitsOf(5n, 8), '00000101')
assert.equal(parseBig('-1'), -1n)
assert.equal(parseBig('0xZZ'), null)
let p = floatParts(encodeFloat(0.1, 'f32'), 'f32')
assert.equal(p.expBits, '01111011'); assert.equal(p.manBits, '10011001100110011001101'); assert.equal(p.cls, 'normal')
assert.equal(p.exact, '0.100000001490116119384765625')
assert.equal(roundingError('0.1', encodeFloat(0.1, 'f32'), 'f32'), '+0.000000001490116119384765625')
p = floatParts(encodeFloat(0.1, 'f64'), 'f64')
assert.equal(p.exact, '0.1000000000000000055511151231257827021181583404541015625')
assert.equal(decodeFloat(0x4009_21fb_5444_2d18n, 'f64'), Math.PI)
assert.equal(floatParts(0x7f800000n, 'f32').cls, 'infinity')
assert.equal(floatParts(0x7fc00000n, 'f32').cls, 'nan')
assert.equal(floatParts(0x00000001n, 'f32').cls, 'subnormal')
assert.equal(floatParts(0x00000001n, 'f32').exact.startsWith('0.00000000000000000000000000000000000000000000140129846'), true)
assert.equal(floatParts(0x80000000n, 'f32').exact, '-0')
assert.equal(parseHexBits('0x3F800000', 'f32'), 0x3f800000n)
assert.equal(decodeFloat(0x3f800000n, 'f32'), 1)

// ---- ipv6
assert.equal(rangeV6(parseV6('2001:db8::'), 32).total, 2n ** 96n)
assert.equal(classifyV6(parseV6('::1')), 'loopback')
assert.equal(classifyV6(parseV6('fe80::1')), 'link-local')
assert.equal(classifyV6(parseV6('fd12:3456::1')), 'unique-local')
assert.equal(classifyV6(parseV6('ff02::1')), 'multicast')
assert.equal(classifyV6(parseV6('2001:db8::1')), 'documentation')
assert.equal(classifyV6(parseV6('2606:4700::1111')), 'global-unicast')
assert.equal(compressV6(parseV6('2001:0db8:0000:0000:0000:0000:0000:0001')), '2001:db8::1')
assert.equal(expandV6(parseV6('::1')), '0000:0000:0000:0000:0000:0000:0000:0001')
assert.equal(compressV6(parseV6('1:0:0:2:0:0:0:3')), '1:0:0:2::3')
assert.equal(compressV6(parseV6('::ffff:1.2.3.4')), '::ffff:102:304')
assert.equal(parseV6('1::2::3'), null)
assert.equal(parseV6('12345::'), null)
const c = parseV6Cidr('2001:db8::/32')
const sp = splitV6(c.addr, c.prefix, 34)
assert.equal(sp.count, 4n)
assert.deepEqual(sp.subnets.map(compressV6), ['2001:db8::', '2001:db8:4000::', '2001:db8:8000::', '2001:db8:c000::'])
assert.equal(compressV6(rangeV6(parseV6('2001:db8::'), 32).last), '2001:db8:ffff:ffff:ffff:ffff:ffff:ffff')

// ---- vlsm
const r = planVlsm('192.168.1.0/24', [10, 50, 100, 20])
assert.ok(r.ok)
assert.deepEqual(r.allocs.map((a) => `${a.network}/${a.prefix}`), ['192.168.1.0/25', '192.168.1.128/26', '192.168.1.192/27', '192.168.1.224/28'])
assert.equal(r.allocs[0].first, '192.168.1.1'); assert.equal(r.allocs[0].last, '192.168.1.126'); assert.equal(r.allocs[0].broadcast, '192.168.1.127')
assert.equal(r.free, 16)
assert.equal(planVlsm('192.168.1.0/24', [200, 100]).ok, false)
assert.equal(planVlsm('10.0.0.0/24', [0]).ok, false)

// ---- regex
const ast = parseRegex('a(b|c)+d?')
assert.equal(astString(ast), 'a (b|c){1,} d{0,1}')
assert.deepEqual(ast.items[1], { t: 'rep', min: 1, max: Infinity, lazy: false, body: { t: 'group', kind: 'capture', name: undefined, n: 1, body: { t: 'alt', alts: [{ t: 'lit', v: 'b' }, { t: 'lit', v: 'c' }] } } })
const ex = explainRegex(parseRegex('\\d{3}-\\d{4}'))
assert.equal(ex.length, 3)
assert.equal(ex[0].token, '\\d{3}'); assert.equal(ex[0].en, 'a digit (0-9), exactly 3 times'); assert.ok(ex[0].id.includes('tepat 3 kali'))
assert.equal(ex[1].en, 'the character "-"'); assert.equal(ex[2].en, 'a digit (0-9), exactly 4 times')
assert.throws(() => parseRegex('(a'))
assert.throws(() => parseRegex('*a'))
for (const s of ['^(?<y>\\d{4})-(?:0[1-9]|1[0-2])$', '(?=a)b*?[^x-z]\\1', 'a|b|c', '']) {
  const rr = toRailroad(parseRegex(s))
  assert.ok(rr.width > 0 && rr.height > 0 && rr.shapes.length > 0)
}

// ---- jwt
const A1 = 'eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
const jwk = { kty: 'oct', k: 'AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow' }
assert.equal((await verifyJwt(A1, { jwk })).valid, true)
assert.equal((await verifyJwt(A1.slice(0, -2) + 'AA', { jwk })).valid, false)
assert.equal((await verifyJwt(A1, { secret: 'wrong' })).valid, false)
const built = await buildJwt('{"alg":"none"}', '{"sub":"1"}', 'HS384', 'correct horse battery staple')
assert.ok(built.ok)
assert.equal(JSON.parse(new TextDecoder().decode(b64urlDecode(built.token.split('.')[0]))).alg, 'HS384')
const v = await verifyJwt(built.token, { secret: 'correct horse battery staple' })
assert.equal(v.valid, true); assert.equal(v.alg, 'HS384')
assert.equal((await verifyJwt(built.token, { secret: 'nope' })).valid, false)
assert.equal((await buildJwt('{', '{}', 'HS256', 'x')).ok, false)
const none = b64urlEncode('{"alg":"none"}') + '.' + b64urlEncode('{}') + '.'
assert.equal((await verifyJwt(none, { secret: 'x' })).valid, false)
// ES256 round trip (raw P1363 signature)
const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const inp = b64urlEncode('{"alg":"ES256"}') + '.' + b64urlEncode('{"a":1}')
const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(inp)))
assert.equal(sig.length, 64)
const spki = new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey))
const pem = '-----BEGIN PUBLIC KEY-----\n' + Buffer.from(spki).toString('base64') + '\n-----END PUBLIC KEY-----'
assert.equal((await verifyJwt(inp + '.' + b64urlEncode(sig), { pem })).valid, true)
assert.equal((await verifyJwt(inp + '.' + b64urlEncode(sig), { jwk: await crypto.subtle.exportKey('jwk', kp.publicKey) })).valid, true)
// RS256
const rk = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
const rinp = b64urlEncode('{"alg":"RS256"}') + '.' + b64urlEncode('{}')
const rsig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', rk.privateKey, new TextEncoder().encode(rinp)))
const rpem = '-----BEGIN PUBLIC KEY-----' + Buffer.from(await crypto.subtle.exportKey('spki', rk.publicKey)).toString('base64') + '-----END PUBLIC KEY-----'
assert.equal((await verifyJwt(rinp + '.' + b64urlEncode(rsig), { pem: rpem })).valid, true)
assert.equal(await signHs('HS256', 'k', 'x'), await signHs('HS256', new TextEncoder().encode('k'), 'x'))

console.log('OK')
