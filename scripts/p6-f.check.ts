/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
// Check for p6-f (security tools). Run: node scripts/p6-f.check.ts  -> prints OK
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { bytesToBase64, base64ToBytes, base64urlEncode, base64urlDecode, toPem, fromPem } from '../src/lib/security/pem.ts'
import { hmac, toHex, constantTimeEqual, parseSignatureHeader, verifySignature } from '../src/lib/security/hmac.ts'
import { parseDer, decodeOid, decodeIntegerHex, decodeTime, encodeOid, derTlv, decodeCertificate, validityState, fingerprintSha256 } from '../src/lib/security/asn1.ts'
import { jwkToPem, pemToJwk, pkcs1PublicToSpki, spkiToPkcs1, pkcs1PrivateToPkcs8, pkcs8ToPkcs1 } from '../src/lib/security/jwkpem.ts'
import { gfMul, gfInv, splitBytes, interpolateAt0, splitText, combineText, parseShare } from '../src/lib/security/shamir.ts'
import { scanText, findLookalikes } from '../src/lib/security/unicode-scan.ts'
import { parsePublicKey, parseKnownHosts } from '../src/lib/security/ssh.ts'

const enc = new TextEncoder()
const hex = (s) => Uint8Array.from(s.match(/../g), (h) => parseInt(h, 16))

// ---- pem / base64url ----
{
  const der = Uint8Array.from({ length: 100 }, (_, i) => i)
  const pem = toPem('TEST KEY', der)
  assert.ok(pem.startsWith('-----BEGIN TEST KEY-----\n'))
  assert.ok(pem.endsWith('-----END TEST KEY-----\n'))
  const lines = pem.split('\n').slice(1, -2)
  assert.ok(lines.every((l) => l.length <= 64))
  assert.equal(lines[0].length, 64)
  assert.deepEqual(fromPem(pem)[0].der, der)
  assert.equal(base64urlEncode(hex('fbff')), '-_8')
  assert.deepEqual(base64urlDecode('-_8'), hex('fbff'))
  assert.deepEqual(base64urlDecode(base64urlEncode(der)), der)
  assert.throws(() => base64urlDecode('ab+/'))
  assert.throws(() => base64ToBytes('@@@@'))
  assert.equal(bytesToBase64(enc.encode('Man')), 'TWFu')
}

// ---- HMAC: RFC 4231 test case 1 and GitHub / Stripe style headers ----
{
  const key = new Uint8Array(20).fill(0x0b)
  const out = await hmac('SHA-256', key, 'Hi There')
  assert.equal(toHex(out), 'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7')
  const ref512 = crypto.createHmac('sha512', 'secret').update('payload').digest('hex')
  assert.equal(toHex(await hmac('SHA-512', 'secret', 'payload')), ref512)
  assert.ok(constantTimeEqual('abc', 'abc') && !constantTimeEqual('abc', 'abd') && !constantTimeEqual('ab', 'abc'))

  const body = '{"ok":true}'
  const sig = crypto.createHmac('sha256', 'whsec').update(body).digest('hex')
  const good = await verifySignature({ alg: 'SHA-256', secret: 'whsec', payload: body, header: 'sha256=' + sig, scheme: 'prefix', prefix: 'sha256=' })
  assert.equal(good.ok, true)
  const bad = await verifySignature({ alg: 'SHA-256', secret: 'whsec', payload: body + ' ', header: 'sha256=' + sig, scheme: 'prefix', prefix: 'sha256=' })
  assert.equal(bad.ok, false)

  const ts = '1700000000'
  const v1 = crypto.createHmac('sha256', 'whsec').update(`${ts}.${body}`).digest('hex')
  const stripe = await verifySignature({ alg: 'SHA-256', secret: 'whsec', payload: body, header: `t=${ts},v1=00ff,v1=${v1}`, scheme: 'stripe' })
  assert.equal(stripe.ok, true)
  const stripeOld = await verifySignature({ alg: 'SHA-256', secret: 'whsec', payload: body, header: `t=1600000000,v1=${v1}`, scheme: 'stripe' })
  assert.equal(stripeOld.ok, false)
  assert.deepEqual(parseSignatureHeader('t=5,v1=AB', 'stripe').candidates, ['ab'])
}

// ---- ASN.1 DER reader and writer ----
{
  const seq = parseDer(Uint8Array.of(0x30, 0x03, 0x02, 0x01, 0x05))
  assert.equal(seq.children.length, 1)
  assert.equal(decodeIntegerHex(seq.children[0].value), '05')
  assert.equal(decodeOid(hex('06092a864886f70d01010b').subarray(2)), '1.2.840.113549.1.1.11')
  assert.deepEqual(encodeOid('1.2.840.113549.1.1.11'), hex('06092a864886f70d01010b'))
  const long = new Uint8Array(131)
  long[0] = 0x04; long[1] = 0x81; long[2] = 0x80
  assert.equal(parseDer(long.subarray(0, 131)).value.length, 128)
  assert.throws(() => parseDer(Uint8Array.of(0x30, 0x05, 0x02, 0x01)))
  assert.throws(() => parseDer(Uint8Array.of(0x30, 0x80, 0x00, 0x00)))
  assert.equal(decodeTime(0x17, enc.encode('230101000000Z')).getTime(), Date.UTC(2023, 0, 1))
  assert.equal(decodeTime(0x17, enc.encode('490101000000Z')).getUTCFullYear(), 2049)
  assert.equal(decodeTime(0x17, enc.encode('500101000000Z')).getUTCFullYear(), 1950)
  assert.equal(decodeTime(0x18, enc.encode('20500101120000Z')).toISOString(), '2050-01-01T12:00:00.000Z')
  assert.deepEqual(derTlv(0x30, Uint8Array.of(0x02, 0x01, 0x05)), Uint8Array.of(0x30, 0x03, 0x02, 0x01, 0x05))
}

// ---- X.509 decode on an openssl-generated self-signed P-256 certificate ----
const CERT_PEM = `-----BEGIN CERTIFICATE-----
MIICDzCCAbSgAwIBAgIUUqn5yW1b1gbbUB+qSQT7Dj7wIj0wCgYIKoZIzj0EAwIw
PDEcMBoGA1UEAwwTY29udG9oLmV4YW1wbGUudGVzdDEPMA0GA1UECgwGQ29udG9o
MQswCQYDVQQGEwJJRDAeFw0yNjEyMjUwNzEzNTNaFw0zNjEyMjIwNzEzNTNaMDwx
HDAaBgNVBAMME2NvbnRvaC5leGFtcGxlLnRlc3QxDzANBgNVBAoMBkNvbnRvaDEL
MAkGA1UEBhMCSUQwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAAQri/9Y76WjGRAj
XGAtxOBQOyT4ePqeBA9x7RQGXwNp66C3/9OPUUG1DZN5o5tZ5SUKom6BGrX8b9Cp
rjh3mrDeo4GTMIGQMB0GA1UdDgQWBBQvneKNgqiH195QGBMx4xbePowdvDAfBgNV
HSMEGDAWgBQvneKNgqiH195QGBMx4xbePowdvDAPBgNVHRMBAf8EBTADAQH/MD0G
A1UdEQQ2MDSCE2NvbnRvaC5leGFtcGxlLnRlc3SCF3d3dy5jb250b2guZXhhbXBs
ZS50ZXN0hwTAAAIBMAoGCCqGSM49BAMCA0kAMEYCIQCO2pg0g7GHzha/9OmjzDil
D3O5XpqHi8iFkfHlp/td4wIhALUPiAU7BHXBPh8uv6WAdkwvXFB620g3Id+cBeSk
O3Ue
-----END CERTIFICATE-----
`
{
  const der = fromPem(CERT_PEM)[0].der
  const c = decodeCertificate(der)
  assert.equal(c.version, 3)
  assert.equal(c.serialHex, '52a9f9c96d5bd606db501faa4904fb0e3ef0223d')
  assert.equal(c.subject, 'CN=contoh.example.test, O=Contoh, C=ID')
  assert.equal(c.issuer, c.subject)
  assert.equal(c.selfSigned, true)
  assert.equal(c.signatureAlg, 'ECDSA-SHA256')
  assert.equal(c.publicKeyAlg, 'ECDSA P-256')
  assert.deepEqual(c.sans, ['DNS:contoh.example.test', 'DNS:www.contoh.example.test', 'IP:192.0.2.1'])
  assert.equal(c.basicConstraints, 'CA: yes')
  assert.equal(c.notBefore.getTime(), Date.UTC(2026, 11, 25, 7, 13, 53))
  assert.equal(c.notAfter.getTime(), Date.UTC(2036, 11, 22, 7, 13, 53))
  assert.equal(await fingerprintSha256(der), '4C:9B:24:82:6B:3F:A5:2D:FB:C8:2A:26:D4:EA:4F:77:DB:B4:24:A7:43:B6:61:11:11:AE:D7:00:F2:20:E2:71')
  assert.equal(validityState(c, new Date(Date.UTC(2027, 0, 1))), 'valid')
  assert.equal(validityState(c, new Date(Date.UTC(2040, 0, 1))), 'expired')
  assert.equal(validityState(c, new Date(Date.UTC(2000, 0, 1))), 'not-yet-valid')
  assert.throws(() => decodeCertificate(hex('3003020105')))
}

// ---- JWK <-> PEM ----
const EC_JWK = { kty: 'EC', x: '9t8BFUxp5-MNCptnoHUlELrxQQ5jjPeB9vf9oSwF7NY', y: 'uM5uAKElLsLg8q_lscQiKClB1Sbqvun63gIQ7ZyZuUQ', crv: 'P-256' }
const EC_SPKI_PEM = `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE9t8BFUxp5+MNCptnoHUlELrxQQ5j
jPeB9vf9oSwF7Na4zm4AoSUuwuDyr+WxxCIoKUHVJuq+6freAhDtnJm5RA==
-----END PUBLIC KEY-----
`
{
  const out = await jwkToPem(EC_JWK, 'public')
  assert.equal(out.pem, EC_SPKI_PEM)
  const back = await pemToJwk(EC_SPKI_PEM)
  assert.equal(back.jwk.x, EC_JWK.x)
  assert.equal(back.jwk.crv, 'P-256')
  assert.equal(back.keyType, 'EC')

  // RSA: PKCS#1 and PKCS#8 wrappers must equal what Node exports for the same key.
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 })
  const pk1 = publicKey.export({ format: 'der', type: 'pkcs1' })
  const spki = publicKey.export({ format: 'der', type: 'spki' })
  assert.deepEqual(Buffer.from(spkiToPkcs1(new Uint8Array(spki))), pk1)
  assert.deepEqual(Buffer.from(pkcs1PublicToSpki(new Uint8Array(pk1))), spki)
  const sk1 = privateKey.export({ format: 'der', type: 'pkcs1' })
  const sk8 = privateKey.export({ format: 'der', type: 'pkcs8' })
  assert.deepEqual(Buffer.from(pkcs1PrivateToPkcs8(new Uint8Array(sk1))), sk8)
  assert.deepEqual(Buffer.from(pkcs8ToPkcs1(new Uint8Array(sk8))), sk1)

  // RSA JWK round trip through PKCS#1 PEM.
  const rsaJwk = privateKey.export({ format: 'jwk' })
  const rsaPem = await jwkToPem(rsaJwk, 'private', 'pkcs1')
  assert.equal(rsaPem.label, 'RSA PRIVATE KEY')
  const rsaBack = await pemToJwk(rsaPem.pem)
  assert.equal(rsaBack.kind, 'private')
  assert.equal(rsaBack.jwk.n, rsaJwk.n)
  assert.equal(rsaBack.jwk.d, rsaJwk.d)

  await assert.rejects(jwkToPem({ kty: 'OKP', crv: 'Ed25519', x: 'AA' }, 'public'))
  await assert.rejects(jwkToPem(EC_JWK, 'private'))
  await assert.rejects(pemToJwk('no pem here'))
}

// ---- Shamir over GF(256) ----
{
  assert.equal(gfMul(0x57, 0x83), 0xc1) // FIPS-197 example
  assert.equal(gfInv(0x53), 0xca)
  const secret = enc.encode('secret')
  const shares = splitBytes(secret, 3, 5)
  const bytesOf = (idx) => idx.map((i) => shares[i - 1])
  assert.deepEqual(interpolateAt0(bytesOf([1, 3, 5])), secret)
  assert.deepEqual(interpolateAt0(bytesOf([2, 4, 5])), secret)
  assert.notDeepEqual(interpolateAt0(bytesOf([1, 2])), secret)

  const lines = splitText('secret', 3, 5)
  assert.equal(lines.length, 5)
  assert.equal(combineText([lines[0], lines[2], lines[4]]).text, 'secret')
  assert.throws(() => combineText([lines[0], lines[1]]), /Need 3/)
  const broken = lines[0].slice(0, -1) + (lines[0].endsWith('0') ? '1' : '0')
  assert.throws(() => parseShare(broken), /checksum/)
  assert.throws(() => splitBytes(secret, 1, 3))
}

// ---- Unicode scan ----
{
  const r = scanText('a\u200bb\u202eC')
  assert.deepEqual(r.zeroWidth.map((h) => [h.index, h.cp]), [[1, 0x200b]])
  assert.deepEqual(r.bidi.map((h) => [h.index, h.cp]), [[3, 0x202e]])
  assert.equal(r.sanitized, 'abC')
  assert.equal(scanText('\u{1F600}\u200b').zeroWidth[0].index, 2)
  const look = findLookalikes('pay p\u0430ypal hello \u043f\u0440\u0438\u0432\u0435\u0442')
  assert.deepEqual(look.map((w) => w.word), ['p\u0430ypal'])
  assert.deepEqual(look[0].scripts, ['Latin', 'Cyrillic'])
}

// ---- SSH keys and known_hosts ----
const SSH_LINE = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOVADFWMaeTxKT1utghj4S5MIv82el+Lt+A6lxmhJVN6 contoh@example.test'
{
  const k = await parsePublicKey(SSH_LINE)
  assert.equal(k.type, 'ssh-ed25519')
  assert.equal(k.bits, 256)
  assert.equal(k.comment, 'contoh@example.test')
  assert.equal(k.fingerprint, 'SHA256:El1M+dwiF+gDfzODxiQuND4k09L08FB/ZGt5aq9AyX4')
  const blob = Buffer.from(SSH_LINE.split(' ')[1], 'base64')
  assert.equal(k.fingerprint, 'SHA256:' + crypto.createHash('sha256').update(blob).digest('base64').replace(/=+$/, ''))

  const withOpts = await parsePublicKey('from="10.0.0.1" ' + SSH_LINE)
  assert.equal(withOpts.fingerprint, k.fingerprint)
  await assert.rejects(parsePublicKey('ssh-rsa AAAAC3NzaC1lZDI1NTE5AAAAIOVADFWMaeTxKT1utghj4S5MIv82el+Lt+A6lxmhJVN6'))

  const kh = await parseKnownHosts(`# comment\nexample.test,192.0.2.1 ${SSH_LINE}\n|1|c2FsdA==|aGFzaA== ${SSH_LINE}\n@revoked old.test ssh-ed25519 notbase64!\n`)
  assert.equal(kh.length, 3)
  assert.deepEqual(kh[0].hosts, ['example.test', '192.0.2.1'])
  assert.equal(kh[0].key.fingerprint, k.fingerprint)
  assert.equal(kh[1].hashed, true)
  assert.equal(kh[2].marker, '@revoked')
  assert.ok(kh[2].error)
}

// ---- Crypto-free sanity: WebCrypto ECDSA round trip with the JWK path ----
{
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-384' }, true, ['sign', 'verify'])
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const pem = await jwkToPem(jwk, 'private')
  const back = await pemToJwk(pem.pem)
  assert.equal(back.jwk.crv, 'P-384')
  assert.equal(back.jwk.d, jwk.d)
}

console.log('OK')
