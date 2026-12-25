/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { normalizeUtm, buildUtmUrl, parseUtmUrl, lintUtm, EMPTY_UTM } from '../src/lib/network/utm.ts'

const v = (o) => ({ ...EMPTY_UTM, ...o })

// normalize: trim, lowercase, underscores for inner whitespace
assert.equal(normalizeUtm('  Email Newsletter  '), 'email_newsletter')
assert.equal(normalizeUtm('Promo  Akhir\tTahun'), 'promo_akhir_tahun')

// build: key order source, medium, campaign, term, content; empty term skipped; space -> %20
assert.deepEqual(
  buildUtmUrl('https://example.com/landing', v({ source: 'newsletter', medium: 'email', campaign: 'promo_akhir_tahun', content: 'header button' })),
  { ok: true, url: 'https://example.com/landing?utm_source=newsletter&utm_medium=email&utm_campaign=promo_akhir_tahun&utm_content=header%20button' },
)

// build: keeps other params and fragment, replaces old utm_* tags
assert.deepEqual(
  buildUtmUrl('https://shop.example.id/p?id=5&utm_source=old&ref=x#top', v({ source: 'ig', medium: 'social', campaign: 'c' })),
  { ok: true, url: 'https://shop.example.id/p?id=5&ref=x&utm_source=ig&utm_medium=social&utm_campaign=c#top' },
)

// build: reserved characters are percent-encoded
assert.deepEqual(
  buildUtmUrl('https://example.com', v({ source: 'a', medium: 'b', campaign: 'a&b=c#d' })),
  { ok: true, url: 'https://example.com?utm_source=a&utm_medium=b&utm_campaign=a%26b%3Dc%23d' },
)

// build: errors (missing required, empty, bad URL, wrong scheme)
const missing = buildUtmUrl('https://example.com', v({ source: 'a', medium: 'b' }))
assert.equal(missing.ok, false)
assert.ok(missing.error.includes('utm_campaign'))
assert.equal(buildUtmUrl('   ', v({ source: 'a', medium: 'b', campaign: 'c' })).ok, false)
assert.equal(buildUtmUrl('example.com', v({ source: 'a', medium: 'b', campaign: 'c' })).ok, false)
assert.equal(buildUtmUrl('ftp://example.com', v({ source: 'a', medium: 'b', campaign: 'c' })).ok, false)

// parse: plus is a space, %20 is a space, unknown utm key kept apart, duplicates flagged, other params kept
const p = parseUtmUrl('https://a.com/?ref=1&utm_source=Google+Ads&utm_medium=cpc&utm_campaign=jan%202027&utm_id=7#x')
assert.equal(p.ok, true)
assert.equal(p.parsed.values.source, 'Google Ads')
assert.equal(p.parsed.values.campaign, 'jan 2027')
assert.equal(p.parsed.values.term, '')
assert.deepEqual(p.parsed.unknown, ['utm_id'])
assert.deepEqual(p.parsed.other, [['ref', '1']])
assert.equal(p.parsed.hash, '#x')
assert.equal(p.parsed.issues.length, 3) // source: uppercase + spaces; campaign: spaces
assert.ok(p.parsed.issues.some((i) => i.startsWith('utm_source has uppercase')))

const dup = parseUtmUrl('https://a.com/?utm_source=a&utm_source=b&utm_medium=cpc&utm_campaign=c')
assert.ok(dup.parsed.issues.some((i) => i.includes('more than once')))
assert.equal(dup.parsed.values.source, 'b')

// parse: no query -> all required flagged
const bare = parseUtmUrl('https://a.com')
assert.equal(bare.parsed.issues.filter((i) => i.endsWith('is required')).length, 3)

// parse: broken percent-encoding -> error, not throw
assert.equal(parseUtmUrl('https://a.com/?utm_source=%E0%A4%A').ok, false)

// round trip: build then parse returns the same values
const built = buildUtmUrl('https://a.com/x', v({ source: 'wa', medium: 'sms', campaign: 'a+b&c', term: 'promo 2', content: 'cta' }))
const back = parseUtmUrl(built.url)
assert.deepEqual(back.parsed.values, { source: 'wa', medium: 'sms', campaign: 'a+b&c', term: 'promo 2', content: 'cta' })

// lint
assert.deepEqual(lintUtm(v({ source: 'newsletter', medium: 'email', campaign: 'x' })), [])
assert.ok(lintUtm(v({ source: 'newsletter', campaign: 'x' })).includes('utm_medium is required'))
assert.ok(lintUtm(v({ source: 'news!', medium: 'email', campaign: 'x' })).some((i) => i.startsWith('utm_source has symbols')))

console.log('OK')
