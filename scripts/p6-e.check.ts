/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { buildCors, formatRaw, formatNginx, formatExpress, CHROME_MAX_AGE } from '../src/lib/network/cors.ts'
import { parseUa } from '../src/lib/network/ua.ts'
import { digestHex, parseExpected, matches, hashAll, manifestText, ALGOS } from '../src/lib/security/checksum.ts'
import { analyze, crackText } from '../src/lib/security/strength.ts'
import { encryptFile, decryptFile, CryptError, FAIL_MESSAGE } from '../src/lib/security/filecrypt.ts'
import { sealNote, openNote, needsPassphrase, b64urlEncode, b64urlDecode, NoteError, OPEN_FAIL } from '../src/lib/security/notelink.ts'

const base = { origins: ['https://app.example.id'], methods: ['get', 'post'], headers: ['Content-Type', 'Authorization'], exposeHeaders: [], credentials: false, maxAge: 600, cachePolicy: '' }

// cors: single origin, methods upper-cased, Vary, Max-Age
{
  const r = buildCors(base)
  assert.deepEqual(r.errors, [])
  assert.equal(r.allowOrigin, 'https://app.example.id')
  assert.deepEqual(r.headers, [
    ['Vary', 'Origin'],
    ['Access-Control-Allow-Methods', 'GET, POST'],
    ['Access-Control-Allow-Headers', 'Content-Type, Authorization'],
    ['Access-Control-Max-Age', '600'],
  ])
  assert.equal(formatRaw(r).split('\n')[0], 'Access-Control-Allow-Origin: https://app.example.id')
  assert.ok(formatNginx(r).includes('add_header Access-Control-Allow-Methods "GET, POST" always;'))
}

// cors: credentials with wildcard origin is invalid, no headers produced
{
  const r = buildCors({ ...base, origins: ['*'], credentials: true })
  assert.ok(r.errors.some((e) => e.en.includes('Credentials with * is invalid')))
  assert.deepEqual(r.headers, [])
  assert.equal(r.allowOrigin, '')
}

// cors: wildcard without credentials has no Vary and allows any origin
{
  const r = buildCors({ ...base, origins: ['*'], cachePolicy: 'private, no-store' })
  assert.deepEqual(r.errors, [])
  assert.equal(r.allowOrigin, '*')
  assert.ok(r.headers.some(([k, v]) => k === 'Cache-Control' && v === 'private, no-store'))
  assert.ok(!r.headers.some(([k]) => k === 'Vary'))
}

// cors: origin with a path is rejected; several origins become a dynamic echo with a map in nginx
{
  assert.ok(buildCors({ ...base, origins: ['https://a.example.id/app'] }).errors.length > 0)
  const r = buildCors({ ...base, origins: ['https://a.example.id', 'https://b.example.id'] })
  assert.deepEqual(r.allowList, ['https://a.example.id', 'https://b.example.id'])
  assert.equal(r.allowOrigin, '')
  const ng = formatNginx(r)
  assert.ok(ng.includes('map $http_origin $cors_origin {'))
  assert.ok(ng.includes('add_header Access-Control-Allow-Origin $cors_origin always;'))
  assert.ok(formatExpress(r).includes('ALLOWED.includes(origin)'))
}

// cors: max-age above Chrome cap warns; negative max-age errors; express preflight answers 204
{
  const r = buildCors({ ...base, maxAge: 9999 })
  assert.equal(r.warnings.length, 1)
  assert.ok(r.headers.some(([k, v]) => k === 'Access-Control-Max-Age' && v === '9999'))
  assert.equal(CHROME_MAX_AGE, 7200)
  assert.ok(buildCors({ ...base, maxAge: -1 }).errors.length > 0)
  assert.ok(formatExpress(buildCors(base)).includes('res.sendStatus(204)'))
}

// user-agent: five real strings
{
  const chrome = parseUa('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36')
  assert.deepEqual(chrome, { browser: 'Chrome', browserVersion: '120.0.0.0', engine: 'Blink', os: 'Windows', osVersion: '10 or 11', device: 'desktop' })
  const iphone = parseUa('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')
  assert.deepEqual(iphone, { browser: 'Safari', browserVersion: '17.0', engine: 'WebKit', os: 'iOS', osVersion: '17.0', device: 'phone' })
  const ff = parseUa('Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0')
  assert.deepEqual(ff, { browser: 'Firefox', browserVersion: '121.0', engine: 'Gecko', os: 'Ubuntu', osVersion: '', device: 'desktop' })
  const edge = parseUa('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0')
  assert.deepEqual(edge, { browser: 'Edge', browserVersion: '120.0.0.0', engine: 'Blink', os: 'Windows', osVersion: '10 or 11', device: 'desktop' })
  const android = parseUa('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36')
  assert.deepEqual(android, { browser: 'Chrome', browserVersion: '120.0.0.0', engine: 'Blink', os: 'Android', osVersion: '10', device: 'phone' })
  assert.equal(parseUa('').browser, 'Unknown')
}

// checksum: textbook digests of 'abc'
{
  const abc = new TextEncoder().encode('abc')
  assert.equal(await digestHex(abc, 'SHA-256'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  assert.equal(await digestHex(abc, 'SHA-1'), 'a9993e364706816aba3e25717850c26c9cd0d89d')
  const all = await hashAll(abc)
  assert.equal(all['SHA-384'].length, 96)
  assert.equal(all['SHA-512'].length, 128)
  assert.deepEqual(ALGOS, ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'])
}

// checksum: pasted formats
{
  const h = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  assert.deepEqual(parseExpected(`ba78 16bf 8f01 cfea 4141 40de 5dae 2223 b003 61a3 9617 7a9c b410 ff61 f200 15ad`).expected.hex, h)
  assert.equal(parseExpected(`${h}  abc.txt`).expected.algo, 'SHA-256')
  assert.equal(parseExpected(`${h} *abc.txt`).expected.name, 'abc.txt')
  assert.equal(parseExpected(`SHA256 (abc.txt) = ${h}`).expected.algo, 'SHA-256')
  const multi = `${'a'.repeat(64)}  other.bin\n${h}  abc.txt\n`
  assert.equal(parseExpected(multi, 'abc.txt').expected.hex, h)
  assert.ok(parseExpected(multi, 'nope.bin').error)
  assert.ok(parseExpected('not a hash').error)
  assert.ok(matches(h.toUpperCase(), h))
  assert.match(manifestText('abc.txt', 3, all3(h), 'x'), /SHA-256: ba78/)
}

function all3(h) {
  return { 'SHA-1': 'a'.repeat(40), 'SHA-256': h, 'SHA-384': 'b'.repeat(96), 'SHA-512': 'c'.repeat(128) }
}

// password: common, repeats, sequence, entropy, crack text
{
  const pw = analyze('password')
  assert.ok(pw.flags.includes('common'))
  assert.equal(pw.score, 0)
  const rep = analyze('aaaaaaaa')
  assert.ok(rep.flags.includes('repeats'))
  assert.equal(rep.score, 0)
  assert.ok(analyze('1234abcd').flags.includes('sequence'))
  const lower8 = analyze('abcdefgh')
  assert.ok(Math.abs(lower8.rawBits - 8 * Math.log2(26)) < 1e-9)
  assert.equal(analyze('Tr0ub4dor&3xK!pQ9').flags.length, 0)
  assert.equal(analyze('Tr0ub4dor&3xK!pQ9').score, 4)
  assert.equal(analyze('').score, 0)
  assert.equal(crackText(0).en, 'under a second')
  assert.equal(crackText(100).en, 'over a million years')
}

// base64url
{
  assert.equal(b64urlEncode(Uint8Array.of(0xfb, 0xff)), '-_8')
  assert.deepEqual([...b64urlDecode('-_8')], [0xfb, 0xff])
  assert.throws(() => b64urlDecode('ab+/'), NoteError)
}

// file encryption: round trip, wrong passphrase, tamper, not a file
{
  const data = new TextEncoder().encode('isi berkas rahasia')
  const enc = await encryptFile(data, { name: 'kontrak.txt', type: 'text/plain', size: data.length }, 'correct horse')
  assert.equal(String.fromCharCode(...enc.slice(0, 4)), 'GAWE')
  const out = await decryptFile(enc, 'correct horse')
  assert.deepEqual([...out.data], [...data])
  assert.equal(out.meta.name, 'kontrak.txt')

  const fail = async (p) => { try { await p; return 'no error' } catch (e) { assert.ok(e instanceof CryptError); return e.message } }
  assert.equal(await fail(decryptFile(enc, 'wrong')), FAIL_MESSAGE.en)

  const cut = enc.slice()
  cut[cut.length - 1] ^= 1
  assert.equal(await fail(decryptFile(cut, 'correct horse')), FAIL_MESSAGE.en)

  const meta = enc.slice()
  meta[41] ^= 0x20
  assert.equal(await fail(decryptFile(meta, 'correct horse')), FAIL_MESSAGE.en)

  assert.equal(await fail(decryptFile(new Uint8Array(60), 'x')), 'This is not a .gawe file.')
}

// note link: key mode and passphrase mode round trip, tamper, wrong passphrase
{
  const frag = await sealNote('Catatan rahasia: rapat Senin 09.00')
  assert.match(frag, /^k\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/)
  assert.equal(needsPassphrase(frag), false)
  assert.equal(await openNote('#' + frag), 'Catatan rahasia: rapat Senin 09.00')

  const changed = frag.slice(0, 5) + (frag[5] === 'A' ? 'B' : 'A') + frag.slice(6)
  await assert.rejects(openNote(changed), (e) => e instanceof NoteError && e.message === OPEN_FAIL.en)
  await assert.rejects(openNote('zz'), (e) => e.message === OPEN_FAIL.en)

  const pfrag = await sealNote('rahasia 2', 'kata sandi')
  assert.match(pfrag, /^p\.[A-Za-z0-9_-]+$/)
  assert.equal(needsPassphrase(pfrag), true)
  assert.equal(await openNote('#' + pfrag, 'kata sandi'), 'rahasia 2')
  await assert.rejects(openNote(pfrag, 'salah'), (e) => e.message === OPEN_FAIL.en)

  await assert.rejects(sealNote('   '), NoteError)
  await assert.rejects(sealNote('x'.repeat(20001)), NoteError)
}

console.log('OK')
