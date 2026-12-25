/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import * as bw from '../src/lib/network/bandwidth.ts'
import * as oa from '../src/lib/network/oauth.ts'

// bandwidth
{
  const bits = bw.sizeToBits(1, 'GiB')
  assert.equal(bits, 8589934592)
  const s = bw.transferSeconds(bits, bw.speedToBps(100, 'Mbps'), 1)
  assert.ok(Math.abs(s - 85.899) < 0.001)
  assert.ok(Math.abs(bw.transferSeconds(bits, 100e6, 0.9) - 95.4437) < 0.001)
  assert.equal(bw.speedToBps(1, 'MB/s'), 8e6)
  assert.equal(bw.speedNeeded(8e6, 1, 1), 8e6)
  assert.equal(bw.sizeIn(8e6, 10, 0.5), 4e7)
  assert.ok(Number.isNaN(bw.transferSeconds(1, 0)))
  assert.equal(bw.formatDuration(3725), '1 h 2 min 5 s')
  assert.equal(bw.formatDuration(90061), '1 d 1 h 1 min 1 s')
  assert.equal(bw.sizeForms(8e9).decimal, '1 GB')
}

// oauth: RFC 7636 Appendix B
{
  const v = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
  assert.equal(await oa.challengeS256(v), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  for (const n of [43, 64, 128]) { const g = oa.generateVerifier(n); assert.equal(g.length, n); assert.equal(oa.verifierProblem(g), null) }
  assert.equal(oa.generateVerifier(10).length, 43)
  assert.equal(oa.verifierProblem('abc'), 'short')
  assert.equal(oa.verifierProblem('a'.repeat(43) + '!'), 'chars')
  assert.ok(oa.randomToken(16).length >= 21)
  const p = { endpoint: 'https://idp.example/authorize', clientId: 'c 1', redirectUri: 'https://app.example/cb?x=1', scope: 'openid profile', responseType: 'code', state: 'st', nonce: '', challenge: 'CH', method: 'S256', extra: 'prompt=login' }
  const url = oa.buildAuthUrl(p)
  const u = new URL(url)
  assert.equal(u.searchParams.get('client_id'), 'c 1')
  assert.equal(u.searchParams.get('redirect_uri'), 'https://app.example/cb?x=1')
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256')
  assert.equal(u.searchParams.get('prompt'), 'login')
  assert.ok(url.includes('scope=openid+profile'))
  assert.equal(oa.buildAuthUrl({ ...p, endpoint: 'nope' }), null)
  const q = oa.parseCallback('https://app.example/cb?code=abc&state=st')
  assert.equal(q.code, 'abc'); assert.equal(q.where, 'query')
  const f = oa.parseCallback('https://app.example/cb#access_token=t&state=st&token_type=bearer')
  assert.equal(f.where, 'fragment'); assert.equal(f.accessToken, true)
  const e = oa.parseCallback('https://app.example/cb?error=access_denied&error_description=no')
  assert.equal(e.error, 'access_denied'); assert.equal(e.errorDescription, 'no')
  assert.equal(oa.parseCallback('x'), null)
  const req = { tokenEndpoint: 'https://idp.example/token', clientId: 'c', clientSecret: '', redirectUri: 'https://a/cb', code: 'abc', verifier: v }
  assert.ok(oa.tokenBody(req).includes('code_verifier=' + v))
  assert.ok(oa.tokenCurl(req).startsWith("curl -X POST 'https://idp.example/token'"))
  const keys = oa.checklist({ ...p, responseType: 'token', method: 'plain' }, { sentState: 'st', cbState: 'zz' }).map((c) => c.key)
  assert.ok(keys.includes('flowImplicit') && keys.includes('pkcePlain') && keys.includes('stateMismatch') && keys.includes('nonceMissing'))
}

// sla
{
  const sl = await import('../src/lib/network/sla.ts')
  assert.ok(Math.abs(sl.downtimeMinutes(99.9, 525600) - 525.6) < 1e-9)
  assert.ok(Math.abs(sl.downtimeMinutes(99, 1440) - 14.4) < 1e-9)
  assert.ok(Math.abs(sl.downtimeMinutes(99.99, 43200) - 4.32) < 1e-9)
  assert.ok(Math.abs(sl.uptimeFromDowntime(525.6, 525600) - 99.9) < 1e-9)
  assert.ok(Math.abs(sl.serialAvailability([99.9, 99.9]) - 99.8001) < 1e-9)
  assert.ok(Math.abs(sl.parallelAvailability([99, 99]) - 99.99) < 1e-9)
  assert.ok(Number.isNaN(sl.downtimeMinutes(101, 10)))
  assert.equal(sl.formatMinutes(525.6), '8 h 45 min')
  const b = sl.errorBudget(99.9, 43200, [20, 10])
  assert.ok(Math.abs(b.budget - 43.2) < 1e-9 && b.burned === 30 && !b.exhausted)
  assert.ok(Math.abs(sl.burnRate(99.9, 0.72, 60) - 12) < 1e-9)
  const rows = sl.burnAlertRows(30, 99.9)
  assert.ok(Math.abs(rows[0].budgetPct - 2) < 1e-9 && Math.abs(rows[1].budgetPct - 5) < 1e-9 && Math.abs(rows[3].budgetPct - 10) < 1e-9)
  assert.equal(sl.creditFor(99.5, [{ belowPct: 99.9, creditPct: 10 }, { belowPct: 99, creditPct: 25 }]), 10)
  assert.equal(sl.creditFor(98, [{ belowPct: 99.9, creditPct: 10 }, { belowPct: 99, creditPct: 25 }]), 25)
  assert.equal(sl.creditFor(100, [{ belowPct: 99.9, creditPct: 10 }]), 0)
}

{
  const h = await import('../src/lib/network/hreflang.ts')
  assert.deepEqual(h.checkCode('id-ID'), [])
  assert.deepEqual(h.checkCode('x-default'), [])
  assert.deepEqual(h.checkCode('zh-Hant-TW'), [])
  assert.equal(h.checkCode('en_US')[0].key, 'codeSyntax')
  assert.equal(h.checkCode('en-UK')[0].key, 'ukCode')
  assert.equal(h.checkCode('xx-ID')[0].key, 'langUnknown')
  assert.equal(h.checkCode('id-id')[0].key, 'codeCase')
  const alts = [{ code: 'id-ID', url: 'https://e.com/id/' }, { code: 'en', url: '/en' }, { code: 'id-id', url: 'https://e.com/id/' }]
  const keys = h.lintSet(alts).map((i) => i.key)
  for (const k of ['urlRelative', 'urlDuplicate', 'noDefault']) assert.ok(keys.includes(k), k)
  assert.ok(h.lintSet([{ code: 'a', url: 'https://e.com/a/' }, { code: 'b', url: 'https://e.com/b' }]).some((i) => i.key === 'slashMixed'))
  const set = h.PRESETS.idEn
  assert.equal(h.lintSet(set).filter((i) => i.level === 'error').length, 0)
  assert.equal(h.htmlTags(set).split('\n').length, 3)
  assert.ok(h.htmlTags(set).startsWith('<link rel="alternate" hreflang="id-ID" href="https://example.com/id/" />'))
  assert.ok(h.httpHeader(set).startsWith('Link: <https://example.com/id/>; rel="alternate"; hreflang="id-ID", '))
  const xml = h.sitemapXml(set)
  assert.equal(xml.match(/<url>/g).length, 2); assert.equal(xml.match(/xhtml:link/g).length, 6)
  assert.deepEqual(h.parseTags(h.htmlTags(set)), set.map((a) => a))
  assert.equal(h.checkReciprocity([{ url: 'https://e.com/a', alts: [{ code: 'a', url: 'https://e.com/a' }, { code: 'b', url: 'https://e.com/b' }] }, { url: 'https://e.com/b', alts: [{ code: 'b', url: 'https://e.com/b' }] }]).map((i) => i.key).join(), 'notReturned')
  assert.equal(h.checkCanonical('https://e.com/a', 'https://e.com/b')[0].key, 'canonNotSelf')
  assert.equal(h.checkCanonical('https://e.com/a', 'a')[0].key, 'canonRelative')
}

{
  const c = await import('../src/lib/security/checksums.ts')
  assert.equal(c.luhn('79927398713').valid, true)
  assert.equal(c.luhn('79927398710').valid, false)
  assert.equal(c.luhn('7992 7398 713').steps.at(-1), 'sum = 70, 70 mod 10 = 0')
  assert.equal(c.luhn('4111 1111 1111 1111').valid, true)
  assert.equal(c.luhn('79927398710').expected, '3')
  assert.equal(c.luhn('12a').problem, 'chars')
  assert.equal(c.iban('GB82 WEST 1234 5698 7654 32').valid, true)
  assert.equal(c.iban('GB82 WEST 1234 5698 7654 33').valid, false)
  assert.equal(c.isbn13('978-3-16-148410-0').valid, true)
  assert.equal(c.isbn13('978-3-16-148410-1').valid, false)
  assert.equal(c.isbn10('0-306-40615-2').valid, true)
  assert.equal(c.isbn10('0-306-40615-3').expected, '2')
  assert.equal(c.ean13('4006381333931').valid, true)
  assert.equal(c.ean13('4006381333932').valid, false)
  assert.equal(c.upcA('036000291452').valid, true)
  assert.equal(c.ean8('96385074').valid, true)
  assert.equal(c.issn('0378-5955').valid, true)
  assert.equal(c.issn('0378-5956').expected, '5')
  assert.equal(c.verhoeff('2363').valid, true)
  assert.equal(c.verhoeff('2364').valid, false)
  assert.equal(c.verhoeff('123451').valid, true)
  assert.equal(c.damm('5724').valid, true)
  assert.equal(c.damm('5723').valid, false)
  assert.equal(c.vin('1M8GDM9AXKP042788').valid, true)
  assert.equal(c.vin('1M8GDM9A1KP042788').valid, false)
  assert.equal(c.vin('1M8GDM9AXKP04278I').problem, 'chars')
  assert.equal(c.npwpFormat('01.234.567.8-901.234').valid, true)
  assert.equal(c.generate('luhn', '7992739871'), '79927398713')
  assert.equal(c.generate('ean13', '400638133393'), '4006381333931')
  assert.equal(c.generate('isbn13', '978316148410'), '9783161484100')
  assert.equal(c.generate('isbn10', '030640615'), '0306406152')
  assert.equal(c.generate('upca', '03600029145'), '036000291452')
  assert.equal(c.generate('ean13', '123'), null)
}

{
  const k = await import('../src/lib/security/csr.ts')
  const a = await import('../src/lib/security/asn1.ts')
  const { fromPem } = await import('../src/lib/security/pem.ts')
  const subtle = globalThis.crypto.subtle
  const subject = { cn: 'example.test', o: 'Acme', ou: 'Dev', c: 'ID', st: 'Jawa Barat', l: 'Bandung', email: 'a@example.test' }
  const sans = k.parseSans('example.test, www.example.test 10.0.0.1 ::1').ok
  assert.equal(sans.length, 4)
  assert.deepEqual(k.parseSans('bad_name! a..b').bad, ['bad_name!', 'a..b'])
  assert.deepEqual([...k.parseIp('2001:db8::1')], [32, 1, 13, 184, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1])
  assert.equal(k.parseIp('300.1.1.1'), null)
  // r = 0x80 0x01 (needs a 0x00 pad), s = 0x00 0x02 (leading zero stripped)
  assert.deepEqual([...k.ecdsaRawToDer(Uint8Array.from([0x80, 1, 0, 2]))], [0x30, 8, 2, 3, 0, 0x80, 1, 2, 1, 2])
  assert.deepEqual([...k.ecdsaDerToRaw(k.ecdsaRawToDer(Uint8Array.from([0x80, 1, 0, 2])), 2)], [0x80, 1, 0, 2])

  const names = (n) => n.children.map((rdn) => [a.oidName(a.decodeOid(rdn.children[0].children[0].value)), a.decodeText(rdn.children[0].children[1].tag, rdn.children[0].children[1].value)])
  for (const kind of ['ec-p256', 'rsa-2048', 'ec-p384']) {
    const kp = await k.generateKeyPair(kind)
    const ec = kind.startsWith('ec')
    const verify = async (der, signed, sigBits) => {
      const sig = sigBits.subarray(1)
      if (ec) {
        const size = kind === 'ec-p256' ? 32 : 48
        return subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kp.publicKey, k.ecdsaDerToRaw(sig, size), signed)
      }
      return subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, kp.publicKey, sig, signed)
    }
    // CSR
    const csr = await k.buildCsr(kp, subject, sans)
    const pem = fromPem(csr.pem)
    assert.equal(pem[0].label, 'CERTIFICATE REQUEST')
    const root = a.parseDer(pem[0].der)
    assert.equal(root.children.length, 3)
    const info = root.children[0]
    assert.equal(a.decodeInteger(info.children[0].value), 0)
    const got = names(info.children[1]).map(([, v]) => v).join('|')
    assert.equal(got, 'ID|Jawa Barat|Bandung|Acme|Dev|example.test|a@example.test')
    const attrs = info.children[3]
    assert.equal(attrs.tag, 0xa0)
    assert.equal(a.decodeOid(attrs.children[0].children[0].value), '1.2.840.113549.1.9.14')
    const exts = attrs.children[0].children[1].children[0].children
    const san = a.parseDer(exts[0].children[1].value)
    assert.equal(san.children.length, 4)
    assert.equal(a.decodeText(0x16, san.children[0].value), 'example.test')
    assert.deepEqual([...san.children[2].value], [10, 0, 0, 1])
    assert.equal(san.children[3].value.length, 16)
    assert.ok(await verify(csr.der, csr.signed, root.children[2].value), kind + ' csr signature')
    assert.equal(a.parseDer(csr.signed).children.length, 4)
    // certificate
    const now = new Date('2026-01-01T00:00:00Z')
    const cert = await k.buildSelfSigned(kp, subject, sans, { days: 365, isCa: false, now })
    const info2 = a.decodeCertificate(cert.der)
    assert.equal(info2.version, 3)
    assert.equal(info2.selfSigned, true)
    assert.ok(info2.subject.includes('example.test'))
    assert.deepEqual(info2.sans, ['DNS:example.test', 'DNS:www.example.test', 'IP:10.0.0.1', 'IP:IPv6'])
    assert.equal(info2.basicConstraints, 'CA: no')
    assert.equal(info2.notAfter.toISOString(), '2027-01-01T00:00:00.000Z')
    assert.ok(info2.publicKeyAlg.startsWith(ec ? 'ECDSA' : 'RSA 2048'))
    const croot = a.parseDer(cert.der)
    assert.ok(await verify(cert.der, cert.signed, croot.children[2].value), kind + ' cert signature')
    const ca = a.decodeCertificate((await k.buildSelfSigned(kp, { cn: 'Dev CA' }, [], { days: 30, isCa: true, now })).der)
    assert.equal(ca.basicConstraints, 'CA: yes')
    assert.deepEqual(ca.sans, [])
    if (kind === 'ec-p256') {
      const pk = await k.privateKeyPem(kp)
      assert.ok(pk.startsWith('-----BEGIN PRIVATE KEY-----'))
    }
  }
  assert.deepEqual(k.validateInput({ cn: '', c: 'IDN' }, 'a..b'), ['cnMissing', 'countryLen', 'sanBad'])
}

console.log('OK')
