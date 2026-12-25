/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { searchPorts } from '../src/lib/network/ports.ts'
import { data as portData } from '../src/data/ports.ts'
import { parsePcap, buildPcap, ethernet, ipv4, tcp, udp, sampleCapture, endpoint } from '../src/lib/network/pcap.ts'
import { checkZone, isIPv4, isIPv6, parseTtl, txtBytes } from '../src/lib/network/zone.ts'
import { checkChain, expiryState, analyseBundle } from '../src/lib/security/x509chain.ts'
import { parseDer, decodeOid, decodeText, decodeTime, decodeInteger } from '../src/lib/security/asn1.ts'

const cat = (...parts) => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0))
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}
const v6 = (groups) => {
  const out = new Uint8Array(16)
  groups.forEach((g, i) => { out[2 * i] = g >> 8; out[2 * i + 1] = g & 0xff })
  return out
}

// ---- ports ----
const ports = portData.values.ports
assert.ok(ports.length >= 40, 'port table has at least 40 rows')
assert.equal(new Set(ports.map((p) => `${p.port}/${p.proto}`)).size, ports.length, 'no duplicate port/proto rows')
assert.equal(portData.status, 'draft')
assert.equal(searchPorts(ports, '443')[0].service, 'https')
assert.equal(searchPorts(ports, 'ssh')[0].port, 22)
assert.equal(searchPorts(ports, '  SSH ')[0].port, 22, 'text search trims and ignores case')
assert.deepEqual(searchPorts(ports, '4444'), [], 'unknown port gives no rows')
assert.equal(searchPorts(ports, '')[0].port, 20, 'empty query lists everything, sorted by port')
const mail = searchPorts(ports, 'mail').map((p) => p.port)
assert.ok(mail.includes(25) && mail.includes(587), 'text search reaches descriptions')

// ---- pcap: hand-built two-packet capture, little-endian microseconds ----
const tcpPkt = ethernet(0x0800, ipv4('10.0.0.1', '93.184.216.34', 6, tcp(44321, 443, 0x02)))
const udpPkt = ethernet(0x0800, ipv4('192.168.1.5', '224.0.0.251', 17, udp(5353, 5353, new Uint8Array(10))))
assert.equal(tcpPkt.length, 54)
assert.equal(udpPkt.length, 52)
const two = buildPcap([{ time: 1700000000.5, data: tcpPkt }, { time: 1700000001.25, data: udpPkt }])
const s2 = parsePcap(two.buffer)
assert.equal(s2.byteOrder, 'little')
assert.equal(s2.precision, 'microseconds')
assert.equal(s2.linkType, 1)
assert.equal(s2.packets.length, 2)
assert.equal(s2.truncated, false)
const [p1, p2] = s2.packets
assert.equal(p1.proto, 'TCP')
assert.equal(p1.src, '10.0.0.1')
assert.equal(p1.dst, '93.184.216.34')
assert.equal(p1.sport, 44321)
assert.equal(p1.dport, 443)
assert.equal(p1.origLen, 54)
assert.equal(p1.info, 'SYN')
assert.ok(Math.abs(p1.time - 1700000000.5) < 1e-6)
assert.equal(p2.proto, 'UDP')
assert.equal(p2.dst, '224.0.0.251')
assert.equal(p2.sport, 5353)
assert.equal(p2.origLen, 52)
assert.equal(p2.info, 'length 18')
assert.deepEqual(s2.protocols, { TCP: 1, UDP: 1 })
assert.ok(Math.abs(s2.last - s2.first - 0.75) < 1e-6, 'time span is 0.75 s')
assert.equal(s2.flows.length, 2)
assert.equal(s2.flows[0].proto, 'TCP', 'flows sorted by bytes, largest first')
assert.equal(s2.flows[0].bytes, 54)

// ---- pcap: big-endian, nanosecond magic (bytes a1 b2 3c 4d) ----
function pcapBigEndianNano(list) {
  const total = 24 + list.reduce((s, p) => s + 16 + p.data.length, 0)
  const out = new Uint8Array(total)
  const v = new DataView(out.buffer)
  v.setUint32(0, 0xa1b23c4d, false)
  v.setUint16(4, 2, false)
  v.setUint16(6, 4, false)
  v.setUint32(16, 65535, false)
  v.setUint32(20, 1, false)
  let off = 24
  for (const p of list) {
    const sec = Math.floor(p.time)
    v.setUint32(off, sec, false)
    v.setUint32(off + 4, Math.round((p.time - sec) * 1e9), false)
    v.setUint32(off + 8, p.data.length, false)
    v.setUint32(off + 12, p.data.length, false)
    out.set(p.data, off + 16)
    off += 16 + p.data.length
  }
  return out
}
const be = parsePcap(pcapBigEndianNano([{ time: 1700000000.5, data: tcpPkt }, { time: 1700000001.25, data: udpPkt }]).buffer)
assert.equal(be.byteOrder, 'big')
assert.equal(be.precision, 'nanoseconds')
assert.equal(be.packets[1].dport, 5353)
assert.ok(Math.abs(be.packets[0].time - 1700000000.5) < 1e-6)

// ---- pcap: VLAN tag skipped, raw IP linktype, IPv6 UDP and ICMPv6 ----
const eth12 = ethernet(0x0800, new Uint8Array(0)).subarray(0, 12)
const dnsOverVlan = cat(eth12, Uint8Array.from([0x81, 0x00, 0x00, 0x64, 0x08, 0x00]), ipv4('192.0.2.10', '192.0.2.1', 17, udp(40000, 53, new Uint8Array(4))))
const ip6udp = cat(Uint8Array.from([0x60, 0, 0, 0, 0, 8, 17, 64]), v6([0x2001, 0xdb8, 0, 0, 0, 0, 0, 1]), v6([0x2001, 0xdb8, 0, 0, 0, 0, 0, 2]), udp(1234, 546, new Uint8Array(0)))
const icmp6 = cat(Uint8Array.from([0x60, 0, 0, 0, 0, 4, 58, 64]), v6([0x2001, 0xdb8, 0, 0, 0, 0, 0, 1]), v6([0x2001, 0xdb8, 0, 0, 0, 0, 0, 2]), Uint8Array.from([128, 0, 0, 0]))
const mixed = parsePcap(buildPcap([
  { time: 1, data: dnsOverVlan },
  { time: 2, data: ethernet(0x86dd, ip6udp) },
  { time: 3, data: ethernet(0x86dd, icmp6) },
]).buffer)
assert.equal(mixed.packets[0].proto, 'UDP', 'VLAN tag skipped to reach inner IPv4')
assert.equal(mixed.packets[0].dport, 53)
assert.equal(mixed.packets[1].src, '2001:db8::1')
assert.equal(mixed.packets[1].dst, '2001:db8::2')
assert.equal(mixed.packets[1].dport, 546)
assert.equal(mixed.packets[2].proto, 'ICMPv6')
assert.equal(endpoint('2001:db8::1', 546), '[2001:db8::1]:546')

const raw = buildPcap([{ time: 1, data: ipv4('198.51.100.1', '198.51.100.2', 6, tcp(80, 8080, 0x12)) }])
raw[20] = 101
const rawSum = parsePcap(raw.buffer)
assert.equal(rawSum.linkType, 101)
assert.equal(rawSum.packets[0].info, 'SYN ACK')

// ---- pcap: sample capture and errors ----
const smp = parsePcap(sampleCapture().buffer)
assert.equal(smp.packets.length, 4)
assert.deepEqual(smp.protocols, { TCP: 2, UDP: 1, ARP: 1 })
assert.equal(smp.packets[3].src, '192.0.2.1')
assert.equal(smp.packets[3].info, 'request')

const trunc = parsePcap(two.slice(0, two.length - 5).buffer)
assert.equal(trunc.truncated, true)
assert.equal(trunc.packets.length, 1, 'packets before a cut record are still listed')

const ng = new Uint8Array(40)
ng.set([0x0a, 0x0d, 0x0d, 0x0a])
assert.throws(() => parsePcap(ng.buffer), /pcapng is not supported/)
assert.throws(() => parsePcap(new Uint8Array(30).buffer), /magic/)
assert.throws(() => parsePcap(new Uint8Array(10).buffer), /shorter/)
const link105 = buildPcap([{ time: 1, data: tcpPkt }])
link105[20] = 105
assert.throws(() => parsePcap(link105.buffer), /Link type 105/)

// ---- zone: six records, exactly two planted errors (bad A literal, MX pointing at a CNAME) ----
const planted = `$ORIGIN example.test.
$TTL 3600
@       IN SOA ns1.example.test. hostmaster.example.test. (
            2026122501 7200 3600 1209600 300 )
@       IN NS  ns1.example.test.
www     IN A   192.0.2.10
mail    IN A   192.0.2.256       ; planted: invalid IPv4
alias   IN CNAME www
@       IN MX  10 alias          ; planted: MX to CNAME
`
const z = checkZone(planted)
assert.equal(z.origin, 'example.test.')
assert.equal(z.records.length, 6)
assert.equal(z.records[2].owner, 'www.example.test.')
assert.equal(z.records[2].ttl, 3600)
assert.equal(z.records[0].data, 'ns1.example.test. hostmaster.example.test. 2026122501 7200 3600 1209600 300')
const errs = z.issues.filter((i) => i.level === 'error').map((i) => i.code).sort()
assert.deepEqual(errs, ['bad-ip', 'mx-cname'])
assert.equal(z.issues.filter((i) => i.level === 'warning').length, 0)
assert.equal(z.issues.find((i) => i.code === 'bad-ip').line, 7)
assert.ok(z.text.startsWith('$ORIGIN example.test.\n$TTL 3600\nexample.test.\t3600\tIN\tSOA'))
assert.ok(z.text.includes('www.example.test.\t3600\tIN\tA\t192.0.2.10'))

// zone: other rules
const cleanZone = checkZone('$ORIGIN example.test.\n@ IN SOA ns1.example.test. h.example.test. 1 2 3 4 5\n@ IN NS ns1.example.test.\n')
assert.equal(cleanZone.issues.length, 0, 'clean zone has no issues')
assert.equal(checkZone('$ORIGIN example.test.\n@ IN SOA ns1.example.test. h.example.test. 1 2 3 4 5\n').issues[0].code, 'no-apex-ns')
assert.ok(checkZone('$ORIGIN example.test.\nmail.example.test. IN MX 10 mx.example.test.\n').issues.some((i) => i.code === 'no-trailing-dot') === false)
const noDot = checkZone('$ORIGIN example.test.\n@ IN NS ns1.example.test.\nmail IN MX 10 mail.example.test\n')
assert.deepEqual(noDot.issues.map((i) => i.code), ['no-trailing-dot'])
assert.equal(noDot.records[1].data, '10 mail.example.test.example.test.', 'no trailing dot: name is read relative, which is what BIND does too')
const cname = checkZone('$ORIGIN example.test.\n@ IN NS ns1.example.test.\nwww IN CNAME a.example.test.\nwww IN A 192.0.2.1\n')
assert.ok(cname.issues.some((i) => i.code === 'cname-conflict' && i.level === 'error'))
const dupSoa = checkZone('$ORIGIN example.test.\n@ IN SOA ns1.example.test. h.example.test. 1 2 3 4 5\n@ IN SOA ns1.example.test. h.example.test. 2 2 3 4 5\n@ IN NS ns1.example.test.\n')
assert.ok(dupSoa.issues.some((i) => i.code === 'dup-soa'))
const longTxt = checkZone(`$ORIGIN example.test.\n@ IN NS ns1.example.test.\n@ IN TXT "${'a'.repeat(256)}"\n@ IN TXT "${'a'.repeat(255)}"\n`)
assert.deepEqual(longTxt.issues.map((i) => [i.code, i.line]), [['txt-too-long', 3]])
const txtSemi = checkZone('$ORIGIN example.test.\n@ IN NS ns1.example.test.\n@ IN TXT "v=spf1 ip4:192.0.2.0/24 ; not a comment" ; a comment\n')
assert.ok(txtSemi.records[1].data.includes('; not a comment'), 'semicolon inside quotes is data')
assert.equal(txtSemi.records[1].data.endsWith('"'), true)
const blankOwner = checkZone('$ORIGIN example.test.\n@ IN NS ns1.example.test.\n    IN A 192.0.2.5\n')
assert.equal(blankOwner.records[1].owner, 'example.test.', 'blank owner repeats the previous owner')
const ttlUnits = checkZone('$ORIGIN example.test.\n@ 1h30m IN NS ns1.example.test.\n')
assert.equal(ttlUnits.records[0].ttl, 5400)
assert.equal(parseTtl('3600'), 3600)
assert.equal(parseTtl('1h30m'), 5400)
assert.equal(txtBytes('"abc"'), 3)
assert.equal(txtBytes('"a\\"b"'), 3)

// ip literals
assert.equal(isIPv4('192.0.2.10'), true)
assert.equal(isIPv4('192.0.2.256'), false)
assert.equal(isIPv4('01.2.3.4'), false)
for (const ok of ['2001:db8::1', '::1', '::', '1:2:3:4:5:6:7:8', '::ffff:192.0.2.1', 'fe80::1:2']) assert.equal(isIPv6(ok), true, ok)
for (const bad of ['2001:db8:::1', '1::2::3', '1:2:3:4:5:6:7', '1:2:3:4:5:6:7:8:9', '2001:db8::zz', '::ffff:192.0.2.256']) assert.equal(isIPv6(bad), false, bad)

// ---- asn1 reader on hand-written DER ----
const int5 = parseDer(Uint8Array.from([0x02, 0x01, 0x05]))
assert.equal(int5.tag, 0x02)
assert.equal(decodeInteger(int5.value), 5)
const seq = parseDer(Uint8Array.from([0x30, 0x09, 0x06, 0x03, 0x55, 0x04, 0x03, 0x0c, 0x02, 0x43, 0x4e]))
assert.equal(seq.constructed, true)
assert.equal(seq.children.length, 2)
assert.equal(decodeOid(seq.children[0].value), '2.5.4.3')
assert.equal(decodeText(0x0c, seq.children[1].value), 'CN')
const longLen = parseDer(cat(Uint8Array.from([0x04, 0x81, 200]), new Uint8Array(200)))
assert.equal(longLen.value.length, 200)
assert.throws(() => parseDer(Uint8Array.from([0x02, 0x01, 0x05, 0x00])), /Extra bytes/)
assert.throws(() => parseDer(Uint8Array.from([0x30, 0x05, 0x02])), /ends early|runs past/)
assert.equal(decodeTime(0x17, new TextEncoder().encode('260101000000Z')).toISOString(), '2026-01-01T00:00:00.000Z')

// ---- certificate chain: expiry and order on fake decoded records ----
const d = (s) => new Date(s)
assert.equal(expiryState({ notBefore: d('2026-01-01'), notAfter: d('2026-12-31') }, d('2026-12-25')), 'expires-soon')
assert.equal(expiryState({ notBefore: d('2026-01-01'), notAfter: d('2027-12-31') }, d('2026-12-25')), 'ok')
assert.equal(expiryState({ notBefore: d('2026-01-01'), notAfter: d('2026-02-01') }, d('2026-12-25')), 'expired')
assert.equal(expiryState({ notBefore: d('2027-01-01'), notAfter: d('2028-01-01') }, d('2026-12-25')), 'not-yet-valid')

const leaf = { subject: 'CN=leaf', issuer: 'CN=int', isCa: false, selfSigned: false }
const int = { subject: 'CN=int', issuer: 'CN=root', isCa: true, selfSigned: false }
const root = { subject: 'CN=root', issuer: 'CN=root', isCa: true, selfSigned: true }
const errorsOf = (list) => checkChain(list).filter((f) => f.level === 'error').map((f) => f.en)

const good = checkChain([leaf, int, root])
assert.equal(errorsOf([leaf, int, root]).length, 0)
assert.ok(good.some((f) => f.en.includes('ends at a self-signed root')))
assert.equal(errorsOf([leaf, root, int]).length, 2)
assert.ok(errorsOf([leaf, root, int]).every((m) => m.includes('Wrong order')))
const noRoot = errorsOf([leaf, int])
assert.equal(noRoot.length, 1)
assert.ok(noRoot[0].includes('Missing root') && noRoot[0].includes('CN=root'))
const notCa = errorsOf([leaf, { ...int, isCa: false }, root])
assert.equal(notCa.length, 1)
assert.ok(notCa[0].includes('CA: yes'))
const broken = errorsOf([{ ...leaf, issuer: 'CN=int' }, { subject: 'CN=x', issuer: 'CN=root', isCa: true, selfSigned: false }, root])
assert.ok(broken.some((m) => m.includes('Chain break')))
assert.equal(errorsOf([]).length, 1, 'empty bundle is an error')

// ---- end to end on a real self-signed PEM (sample from the X.509 decoder page) ----
const SAMPLE = `-----BEGIN CERTIFICATE-----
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
-----END CERTIFICATE-----`
const bundle = await analyseBundle(SAMPLE, new Date('2026-12-25T12:00:00Z'))
assert.equal(bundle.certs.length, 1)
assert.equal(bundle.certs[0].selfSigned, true)
assert.equal(bundle.certs[0].expiry, 'ok')
assert.equal(bundle.certs[0].sha256.length, 95)
assert.equal(bundle.findings.filter((f) => f.level === 'error').length, 0)
const garbage = await analyseBundle('-----BEGIN CERTIFICATE-----\n!!!!\n-----END CERTIFICATE-----', new Date())
assert.equal(garbage.findings[0].level, 'error')
const none = await analyseBundle('hello', new Date())
assert.ok(none.findings.some((f) => f.en.includes('No CERTIFICATE')))

// ---- fingerprint of 'abc' (SHA-256 test vector) ----
const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('abc'))
assert.equal(Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 8), 'ba7816bf')

console.log('OK')
