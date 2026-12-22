/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- run directly by Node (type stripping); tsconfig disallows .ts import extensions.
// Run: node scripts/pdf-n2.check.ts
// Covers: DER reader, PDF date parsing, ByteRange coverage, CMS parse + digest + RSA verify (real WebCrypto keys),
// text assembly, word diff, pixel diff, report. NOT covered: real-world signer files (Adobe, CAdES, ECDSA), pdfjs rendering, the React UI.
import assert from 'node:assert/strict'
import { readNode, children, oidOf, parseTime, parseName, decodeOid, intHex } from '../src/lib/pdf/der.ts'
import { parsePdfDate, findSignatures, analyzeCoverage, inspectPdf, summaryLines, buildReport } from '../src/lib/pdf/signatures.ts'
import { assembleText, comparePageTexts, summarizePages, pixelDiffPercent, buildCompareReport, summarizeParts, diffPageText } from '../src/lib/pdf/compare.ts'

// ---- tiny DER encoder ----
const enc = new TextEncoder()
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length } return o }
const lenB = (n) => (n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255])
const tlv = (tag, ...c) => { const body = cat(...c); return cat(Uint8Array.from([tag, ...lenB(body.length)]), body) }
const seq = (...c) => tlv(0x30, ...c)
const set = (...c) => tlv(0x31, ...c)
const octet = (b) => tlv(0x04, b)
const nul = () => Uint8Array.from([5, 0])
const int = (n) => tlv(0x02, Uint8Array.from(n))
const utf8 = (s) => tlv(0x0c, enc.encode(s))
const prt = (s) => tlv(0x13, enc.encode(s))
const utc = (s) => tlv(0x17, enc.encode(s))
const oid = (s) => {
  const p = s.split('.').map(Number)
  const out = [p[0] * 40 + p[1]]
  for (const v of p.slice(2)) { const t = [v & 127]; let x = v >> 7; while (x) { t.unshift((x & 127) | 128); x >>= 7 } out.push(...t) }
  return tlv(0x06, Uint8Array.from(out))
}
const rdn = (o, v) => set(seq(oid(o), v))
const name = (cn, org) => seq(rdn('2.5.4.6', prt('ID')), rdn('2.5.4.10', utf8(org)), rdn('2.5.4.3', utf8(cn)))
const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')

// ---- DER reader ----
{
  const big = octet(new Uint8Array(300).fill(7))
  const n = readNode(big)
  assert.equal(n.tag, 4); assert.equal(n.len, 300); assert.equal(n.hdr, 4); assert.equal(n.end, big.length)
  const s = readNode(seq(oid('1.2.840.113549.1.9.4'), int([0, 0x81])))
  const ch = children(s)
  assert.equal(oidOf(ch[0]), '1.2.840.113549.1.9.4')
  assert.equal(intHex(ch[1]), '81')
  assert.equal(decodeOid(Uint8Array.from([0x55, 0x04, 0x03])), '2.5.4.3')
  assert.equal(parseTime(readNode(utc('260312031500Z'))).toISOString(), '2026-03-12T03:15:00.000Z')
  assert.equal(parseTime(readNode(tlv(0x18, enc.encode('20990101000000Z')))).getUTCFullYear(), 2099)
  assert.equal(parseTime(readNode(utc('500101000000Z'))).getUTCFullYear(), 1950)
  assert.deepEqual(parseName(readNode(name('Jane Doe', 'Acme'))), [['C', 'ID'], ['O', 'Acme'], ['CN', 'Jane Doe']])
  assert.throws(() => readNode(Uint8Array.from([0x30, 0x05, 1])))
  // indefinite length
  const ind = readNode(Uint8Array.from([0x30, 0x80, 0x02, 0x01, 0x05, 0, 0]))
  assert.equal(children(ind).length, 1); assert.equal(ind.end, 7)
}

// ---- PDF dates ----
{
  const d = parsePdfDate("D:20260312101500+07'00'")
  assert.equal(d.date.toISOString(), '2026-03-12T03:15:00.000Z')
  assert.equal(d.text, '12 Mar 2026, 10:15 (UTC+07:00)')
  assert.equal(parsePdfDate('D:2026').date.getUTCMonth(), 0)
  assert.equal(parsePdfDate('garbage'), null)
}

// ---- coverage on synthetic range lists ----
{
  const mk = (br, gapOk = true) => ({ byteRange: br, gapOk, contents: new Uint8Array(0), filter: '', subFilter: '', name: '', reason: '', location: '', contactInfo: '', m: '' })
  const whole = analyzeCoverage([mk([0, 10, 20, 80])], 100)[0]
  assert.ok(whole.wholeFile); assert.equal(whole.trailing, 0)
  const trail = analyzeCoverage([mk([0, 10, 20, 50])], 100)[0]
  assert.equal(trail.trailing, 30); assert.equal(trail.laterCovers, false)
  assert.ok(trail.findings.some((f) => f.level === 'warn'))
  const two = analyzeCoverage([mk([0, 10, 40, 60]), mk([0, 10, 20, 30])], 100)
  assert.equal(two[1].revision, 1); assert.equal(two[0].revision, 2)
  assert.equal(two[1].laterCovers, true)
  assert.ok(!two[1].findings.some((f) => f.level !== 'ok'))
  assert.ok(analyzeCoverage([mk([5, 10, 20, 80])], 105)[0].findings.some((f) => f.level === 'bad'))
  assert.ok(analyzeCoverage([mk([0, 30, 20, 50])], 70)[0].findings.some((f) => f.text.includes('overlap')))
  assert.ok(analyzeCoverage([mk([0, 10, 20, 80], false)], 100)[0].findings.some((f) => f.text.includes('gap')))
  assert.ok(analyzeCoverage([mk([0, 10, 20, 900])], 100)[0].findings.some((f) => f.text.includes('past the end')))
}

// ---- end-to-end: synthetic signed PDF with a real RSA key ----
const HEXLEN = 8192
async function buildSigned({ badSig = false } = {}) {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey))
  const issuer = name('Test CA', 'Acme')
  const serial = int([0x01, 0x23])
  const cert = seq(
    seq(tlv(0xa0, int([2])), serial, seq(oid('1.2.840.113549.1.1.11'), nul()), issuer,
      seq(utc('250101000000Z'), utc('301231235959Z')), name('Jane Doe', 'Acme'), spki),
    seq(oid('1.2.840.113549.1.1.11'), nul()), tlv(0x03, Uint8Array.from([0, 1, 2, 3])),
  )
  const pre = "%PDF-1.7\n1 0 obj\n<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /adbe.pkcs7.detached /Name (Jane \\(J\\) Doe) /Reason (I approve) /Location (Jakarta) /M (D:20260312101500+07'00') /ByteRange [0 0000000000 0000000000 0000000000] /Contents "
  const post = ' >>\nendobj\n%%EOF\n'
  const hexStart = pre.length
  const hexEnd = hexStart + HEXLEN + 2
  const br = `[0 ${String(hexStart).padStart(10, '0')} ${String(hexEnd).padStart(10, '0')} ${String(post.length).padStart(10, '0')}]`
  const head = pre.replace('[0 0000000000 0000000000 0000000000]', br)
  const signed = enc.encode(head + post.slice(0, 0))
  const tail = enc.encode(post)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', cat(signed, tail)))
  const attr = (o, v) => seq(oid(o), set(v))
  const attrs = [attr('1.2.840.113549.1.9.3', oid('1.2.840.113549.1.7.1')), attr('1.2.840.113549.1.9.5', utc('260312031500Z')), attr('1.2.840.113549.1.9.4', octet(digest))]
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, set(...attrs)))
  const signerInfo = seq(int([1]), seq(issuer, serial), seq(oid('2.16.840.1.101.3.4.2.1'), nul()), tlv(0xa0, ...attrs),
    seq(oid('1.2.840.113549.1.1.1'), nul()), octet(badSig ? sig.map((x) => x ^ 1) : sig))
  const signedData = seq(int([1]), set(seq(oid('2.16.840.1.101.3.4.2.1'), nul())), seq(oid('1.2.840.113549.1.7.1')), tlv(0xa0, cert), set(signerInfo))
  const cms = seq(oid('1.2.840.113549.1.7.2'), tlv(0xa0, signedData))
  const hexStr = (toHex(cms) + '0'.repeat(HEXLEN)).slice(0, HEXLEN)
  const pdf = cat(signed, enc.encode('<' + hexStr + '>'), tail)
  assert.equal(pdf.length, hexEnd + post.length)
  return pdf
}

{
  const pdf = await buildSigned()
  const raw = findSignatures(pdf)
  assert.equal(raw.length, 1)
  assert.equal(raw[0].subFilter, 'adbe.pkcs7.detached')
  assert.equal(raw[0].filter, 'Adobe.PPKLite')
  assert.equal(raw[0].name, 'Jane (J) Doe')
  assert.equal(raw[0].reason, 'I approve')
  assert.equal(raw[0].location, 'Jakarta')
  assert.ok(raw[0].gapOk)

  const r = await inspectPdf(pdf)
  assert.ok(r.isPdf); assert.equal(r.signatures.length, 1)
  const s = r.signatures[0]
  assert.equal(s.digest, 'match'); assert.equal(s.math, 'valid'); assert.equal(s.status, 'intact')
  assert.equal(s.signerName, 'Jane Doe')
  assert.equal(s.cms.signer.serial, '0123')
  assert.equal(s.cms.certs.length, 1)
  assert.equal(s.certValidAtSigning, true)
  assert.equal(s.signedAtSource, 'signed attribute')
  assert.ok(s.coverage.wholeFile)
  assert.ok(summaryLines(r)[1].includes('intact, signed by Jane Doe on 12 Mar 2026'))
  assert.ok(buildReport(r, 'x.pdf').includes('Document digest matches'))

  // bytes appended after signing, no later signature: warning
  const extra = cat(pdf, enc.encode('\n%edit\n'))
  const r2 = (await inspectPdf(extra)).signatures[0]
  assert.equal(r2.digest, 'match'); assert.equal(r2.status, 'warning'); assert.equal(r2.coverage.laterCovers, false)

  // content changed inside the signed range: digest mismatch
  const hacked = pdf.slice()
  const at = new TextDecoder().decode(hacked).indexOf('I approve')
  hacked[at] = 'X'.charCodeAt(0)
  const r3 = (await inspectPdf(hacked)).signatures[0]
  assert.equal(r3.digest, 'mismatch'); assert.equal(r3.status, 'changed')

  // forged ByteRange (gap no longer matches the hex string)
  const forged = new TextDecoder().decode(pdf).replace(/(\[0 \d{10} )(\d{10})/, (_, a, c) => a + String(Number(c) + 3).padStart(10, '0'))
  const r4 = (await inspectPdf(enc.encode(forged))).signatures[0]
  assert.equal(r4.status, 'warning'); assert.ok(r4.coverage.findings.some((f) => f.level === 'bad'))

  // wrong RSA signature: math invalid
  const bad = (await inspectPdf(await buildSigned({ badSig: true }))).signatures[0]
  assert.equal(bad.digest, 'match'); assert.equal(bad.math, 'invalid'); assert.equal(bad.status, 'changed')
}

// ---- no signature / not a pdf ----
{
  const plain = await inspectPdf(enc.encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF'))
  assert.ok(plain.isPdf); assert.equal(plain.signatures.length, 0)
  assert.equal(summaryLines(plain)[0], 'No digital signature found in this file.')
  assert.equal((await inspectPdf(enc.encode('hello'))).isPdf, false)
}

// ---- compare ----
{
  const text = assembleText([
    { str: 'Hello', x: 10, y: 100, width: 25, height: 10 },
    { str: 'world', x: 40, y: 100, width: 25, height: 10 },
    { str: 'Next', x: 10, y: 80, width: 20, height: 10 },
    { str: 'line', x: 30, y: 80, width: 15, height: 10 },
  ])
  assert.equal(text, 'Hello world\nNextline')
  const opts = { ignoreWhitespace: true, ignoreCase: false }
  const d = comparePageTexts(['The quick brown fox', 'same page'], ['The slow brown fox jumps', 'same\n page', 'extra words here'], opts)
  assert.equal(d.length, 3)
  assert.equal(d[0].status, 'changed'); assert.equal(d[0].added, 2); assert.equal(d[0].removed, 1)
  assert.equal(d[1].status, 'same')
  assert.equal(d[2].status, 'added-page'); assert.equal(d[2].added, 3)
  const sum = summarizePages(d)
  assert.deepEqual([sum.compared, sum.changedPages, sum.identicalPages, sum.added, sum.removed], [3, 2, 1, 5, 1])
  assert.equal(summarizeParts(diffPageText('A b', 'a b', { ignoreWhitespace: true, ignoreCase: true })).added, 0)
  assert.ok(summarizeParts(diffPageText('A b', 'a b', { ignoreWhitespace: true, ignoreCase: false })).added > 0)
  const rep = buildCompareReport('a.pdf', 'b.pdf', d)
  assert.ok(rep.includes('Page 1: +2 -1') && rep.includes('  + slow'))
  const mk = (w, h, v) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(v) })
  assert.equal(pixelDiffPercent(mk(10, 10, 255), mk(10, 10, 255)), 0)
  assert.equal(pixelDiffPercent(mk(10, 10, 255), mk(10, 10, 0)), 100)
  assert.equal(pixelDiffPercent(mk(10, 10, 255), mk(10, 10, 240)), 0)
  const half = mk(10, 10, 255)
  for (let i = 0; i < 50 * 4; i++) half.data[i] = 0
  assert.equal(pixelDiffPercent(mk(10, 10, 255), half), 50)
}

console.log('OK')
