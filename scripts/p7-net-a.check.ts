/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { testRobots, normalisePath, patternToRegex } from '../src/lib/network/robots-test.ts'
import { traceRedirects } from '../src/lib/network/redirect-trace.ts'
import { parseRateHeaders, nextAllowed, backoffSchedule, backoffError, mulberry32 } from '../src/lib/network/ratelimit.ts'
import { aggregate, ipToInt, rangeToCidrs, intToIp } from '../src/lib/network/aggregate.ts'
import { computeMtu } from '../src/lib/network/mtu.ts'

// ---- robots (RFC 9309) ----
const R = 'User-agent: *\nDisallow: /private\nAllow: /private/x\nDisallow: /*.pdf$\n\nUser-agent: Googlebot\nCrawl-delay: 10\nDisallow: /tmp/\n'
assert.equal(testRobots(R, '/private/x', '*').allowed, true, 'Allow longer than Disallow wins')
assert.equal(testRobots(R, '/private/y', '*').allowed, false, 'prefix Disallow blocks')
assert.equal(testRobots(R, '/files/report.pdf', '*').allowed, false, 'wildcard and $ block')
assert.equal(testRobots(R, '/files/report.pdf?x=1', '*').allowed, true, '$ anchor is end of URL')
assert.equal(testRobots('User-agent: *\nDisallow: /x\nAllow: /x\n', '/x', '*').allowed, true, 'Allow wins a tie')
assert.equal(testRobots(R, '/tmp/a', 'Googlebot').allowed, false, 'Googlebot group used')
assert.equal(testRobots(R, '/tmp/a', 'Bingbot').allowed, true, 'Bingbot falls back to * group')
assert.equal(testRobots(R, '/x', 'Googlebot').crawlDelayIgnored, true, 'Googlebot ignores Crawl-delay')
assert.equal(normalisePath('https://example.com/a/b?c=1'), '/a/b?c=1')
assert.equal(normalisePath('docs'), '/docs')
assert.equal(patternToRegex('/a*b$').test('/aXb'), true)
assert.equal(patternToRegex('/a*b$').test('/aXbY'), false)

// ---- redirect chain ----
const CHAIN = [
  'URL: http://ex.com/a', 'HTTP/1.1 301 Moved Permanently', 'Location: https://ex.com/a', '',
  'HTTP/2 301', 'location: /b/', '',
  'HTTP/2 302', 'Location: https://www.ex.com/b/', '',
  'HTTP/2 200',
].join('\n')
const c = traceRedirects(CHAIN)
assert.equal(c.redirectCount, 3)
assert.equal(c.finalUrl, 'https://www.ex.com/b/')
assert.equal(c.finalStatus, 200)
assert.equal(c.loop, null)
assert.equal(c.httpToHttps, 1)
assert.equal(c.tooManyHops, false)
const LOOP = 'URL: https://example.com/x\nHTTP/1.1 302\nLocation: /y\n\nHTTP/1.1 302\nLocation: /x\n\nHTTP/1.1 302\nLocation: /y'
const l = traceRedirects(LOOP)
assert.ok(l.loop, 'loop detected')
assert.equal(l.loop.url, 'https://example.com/x')
const SIX = Array.from({ length: 6 }, (_, i) => `HTTP/1.1 301\nLocation: https://e.com/p${i}`).join('\n\n') + '\n\nHTTP/1.1 200'
assert.equal(traceRedirects(SIX).tooManyHops, true, 'more than 5 hops warns')
const META = traceRedirects('URL: https://e.com/\nHTTP/1.1 200\n<meta http-equiv="refresh" content="0; url=https://e.com/new">')
assert.equal(META.hops[0].kind, 'meta')
assert.equal(META.finalUrl, 'https://e.com/new')

// ---- rate limit ----
const now0 = Date.parse('Wed, 21 Oct 2015 07:28:00 GMT')
const ra = parseRateHeaders('Retry-After: 120', now0)
assert.equal(ra.retryAfterSeconds, 120)
assert.deepEqual(nextAllowed(ra), { waitSeconds: 120, source: 'Retry-After' })
assert.equal(parseRateHeaders('Retry-After: Wed, 21 Oct 2015 07:28:30 GMT', now0).retryAfterSeconds, 30)
const epoch = parseRateHeaders('X-RateLimit-Remaining: 0\nX-RateLimit-Reset: 1798761600', (1798761600 - 30) * 1000)
assert.equal(epoch.resetSeconds, 30)
assert.equal(nextAllowed(epoch).waitSeconds, 30)
const draft = parseRateHeaders('RateLimit-Policy: 100;w=60\nRateLimit: limit=100, remaining=0, reset=42', 0)
assert.equal(draft.limit, 100)
assert.equal(draft.resetSeconds, 42)
assert.deepEqual(draft.policies, [{ quota: 100, windowSeconds: 60 }])
assert.deepEqual(backoffSchedule({ base: 1, cap: 30, attempts: 6, jitter: false, seed: 1 }), [1, 2, 4, 8, 16, 30])
const j1 = backoffSchedule({ base: 1, cap: 30, attempts: 6, jitter: true, seed: 7 })
assert.deepEqual(j1, backoffSchedule({ base: 1, cap: 30, attempts: 6, jitter: true, seed: 7 }), 'seeded jitter reproducible')
j1.forEach((d, i) => assert.ok(d >= 0 && d <= Math.min(30, 2 ** i), 'full jitter within ceiling'))
const rnd = mulberry32(1)
assert.equal(rnd(), mulberry32(1)(), 'PRNG deterministic')
assert.notEqual(backoffError(0, 30, 3), null)
assert.notEqual(backoffError(1, 0.5, 3), null)

// ---- route aggregation ----
const ip = (s) => ipToInt(s)
assert.equal(ip('192.168.1.1'), 3232235777)
assert.equal(intToIp(3232235777), '192.168.1.1')
const a1 = aggregate('10.0.0.0/25\n10.0.0.128/25')
assert.deepEqual(a1.exact, ['10.0.0.0/24'])
assert.equal(a1.single.extra, 0)
const a2 = aggregate('10.0.0.0/24\n10.0.1.0/24')
assert.deepEqual(a2.exact, ['10.0.0.0/23'])
const a3 = aggregate('10.0.0.0/25\n10.0.1.0/25')
assert.deepEqual(a3.exact, ['10.0.0.0/25', '10.0.1.0/25'])
assert.equal(a3.single.cidr, '10.0.0.0/23')
assert.equal(a3.single.extra, 256, 'gap adds 256 addresses')
const a4 = aggregate('10.0.0.0/8\n10.1.0.0/16')
assert.deepEqual(a4.redundant, [{ cidr: '10.1.0.0/16', by: '10.0.0.0/8' }])
assert.deepEqual(rangeToCidrs(1, 6), [{ start: 1, len: 32 }, { start: 2, len: 31 }, { start: 4, len: 31 }, { start: 6, len: 32 }])
assert.equal(aggregate('10.0.0.256/24').errors.length, 1)
assert.equal(aggregate('10.0.0.1').prefixes[0].cidr, '10.0.0.1/32')

// ---- MTU / tunnel overhead ----
const base = { linkMtu: 1500, encap: 'none', outerIp: 4, innerIp: 4, espBytes: 73, customBytes: 0 }
const m = (o) => computeMtu({ ...base, ...o })
const wg4 = m({ encap: 'wireguard', outerIp: 4 })
assert.equal(wg4.overhead, 60)
assert.equal(wg4.innerMtu, 1440)
assert.equal(wg4.mss, 1400)
const wg6 = m({ encap: 'wireguard', outerIp: 6 })
assert.equal(wg6.overhead, 80)
assert.equal(wg6.innerMtu, 1420, 'WireGuard over IPv6 underlay gives 1420')
assert.equal(m({ encap: 'vxlan', outerIp: 4 }).innerMtu, 1450)
assert.equal(m({ encap: 'gre', outerIp: 4 }).innerMtu, 1476)
assert.equal(m({ encap: 'pppoe' }).innerMtu, 1492)
assert.equal(m({ encap: 'pppoe' }).mss, 1452)
assert.equal(m({ encap: 'ipsec-esp' }).innerMtu, 1427)
const none6 = m({ innerIp: 6 })
assert.equal(none6.innerMtu, 1500)
assert.equal(none6.mss, 1440, 'IPv6 TCP MSS is MTU minus 60')
assert.ok(m({ linkMtu: 1500.5 }).error)
assert.ok(m({ linkMtu: 576, encap: 'custom', customBytes: 600 }).error)

console.log('OK')
