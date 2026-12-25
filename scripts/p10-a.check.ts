/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { syllablesEn, syllablesId, sentences, words, detectLang, analyze, fleschEn, gradeEn } from '../src/lib/text/readability.ts'
import { frequency, keywordDensity, tokenize, toCsv } from '../src/lib/text/frequency.ts'
import { extract, extractAll } from '../src/lib/text/extract.ts'
import { applyRules, newRule, parseRules, serializeRules, MAX_INPUT } from '../src/lib/text/multireplace.ts'

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`)

// ---- readability
for (const [w, n] of [['the', 1], ['cat', 1], ['make', 1], ['table', 2], ['reading', 2], ['syllable', 3], ['beautiful', 3], ['wanted', 2], ['jumped', 1], ['banana', 3], ['computer', 3], ['information', 4]]) {
  assert.equal(syllablesEn(w), n, w)
}
for (const [w, n] of [['makan', 2], ['pulau', 2], ['sampai', 2], ['air', 2], ['membaca', 3], ['bahasa', 3], ['kalimat', 3], ['buku', 2], ['kerbau', 2]]) {
  assert.equal(syllablesId(w), n, w)
}
const cat = analyze('The cat sat on the mat.', 'en')
assert.equal(cat.words, 6); assert.equal(cat.sentences, 1); assert.equal(cat.syllables, 6)
near(cat.score, 206.835 - 1.015 * 6 - 84.6, 1e-9)
near(cat.score, 116.145, 1e-9)
near(cat.grade, 0.39 * 6 + 11.8 - 15.59, 1e-9)
near(cat.fog, 2.4, 1e-9)
near(fleschEn(10, 1.5), 206.835 - 10.15 - 126.9, 1e-9)
near(gradeEn(10, 1.5), 3.9 + 17.7 - 15.59, 1e-9)
const idr = analyze('Saya makan nasi.', 'id')
assert.equal(idr.syllables, 6)
near(idr.score, 206.835 - 3.045 - (84.6 * 2) / 1.7, 1e-9)
assert.equal(idr.grade, null)
assert.equal(sentences('Dr. Budi went home. He slept!').length, 2)
assert.equal(sentences('Version 3.5 is out. OK.').length, 2)
assert.deepEqual(words("Don't stop-gap 42"), ["Don't", 'stop-gap', '42'])
assert.equal(analyze(Array(26).fill('word').join(' ') + '.', 'en').longSentences.length, 1)
assert.equal(analyze(Array(25).fill('word').join(' ') + '.', 'en').longSentences.length, 0)
assert.equal(analyze(Array(23).fill('kata').join(' ') + '.', 'id').longSentences.length, 1)
assert.equal(analyze(Array(22).fill('kata').join(' ') + '.', 'id').longSentences.length, 0)
assert.deepEqual(analyze('The window was broken. We walked home.', 'en').passive, ['was broken'])
assert.deepEqual(analyze('Surat itu dibaca oleh dia. Dia diam.', 'id').passive, ['dibaca'])
assert.deepEqual(analyze('He quickly and quietly left. Only family.', 'en').adverbs.map((a) => a.word).sort(), ['quickly', 'quietly'])
assert.equal(analyze('It is really very good, and in order to win we just try.', 'en').fillers.length, 4)
assert.equal(analyze('Dia sangat pandai sekali, dalam rangka belajar.', 'id').fillers.length, 3)
assert.deepEqual(analyze('We ran. We hid. We won. They left.', 'en').repeatedStarts, [{ word: 'we', run: 3 }])
assert.equal(analyze('Hey! Gonna grab lunch, you wanna come? It\'s gonna be great!', 'en').tone.label, 'casual')
assert.equal(analyze('The committee will review the proposal and publish its findings.', 'en').tone.label, 'formal')
assert.equal(analyze('Gue nggak tau sih, banget deh!', 'id').tone.label, 'casual')
assert.equal(analyze("We can't go and they won't.", 'en').tone.contractions, 2)
assert.equal(detectLang('The cat is on the mat and it is in the house').lang, 'en')
assert.equal(detectLang('Saya pergi ke pasar dan membeli buah yang segar').lang, 'id')
const empty = analyze('', 'en')
assert.equal(empty.words, 0); assert.equal(empty.score, 0); assert.ok(Number.isFinite(empty.asl))
near(analyze(Array(200).fill('go').join(' ') + '.', 'en').readMinutes, 1)

// ---- frequency
const f1 = frequency('a b a b a')
assert.deepEqual(f1.words[0], { term: 'a', count: 3, density: 60 })
const f2 = frequency('The cat and the dog and the bird')
assert.equal(f2.total, 8)
assert.deepEqual(f2.words[0], { term: 'the', count: 3, density: 37.5 })
assert.deepEqual(f2.bigrams[0], { term: 'and the', count: 2, density: 25 })
const f3 = frequency('The cat and the dog and the bird', { stop: 'en' })
assert.deepEqual(f3.words.map((w) => w.term), ['bird', 'cat', 'dog'])
assert.equal(f3.bigrams.length, 0)
assert.deepEqual(frequency('a bb ccc', { minLen: 2 }).words.map((w) => w.term), ['bb', 'ccc'])
assert.equal(frequency('A a', { caseFold: false }).words.length, 2)
assert.equal(frequency('A a').words.length, 1)
assert.equal(frequency('yang dan di rumah rumah', { stop: 'id' }).words[0].term, 'rumah')
const k1 = keywordDensity('Seo tips and seo tricks for seo', 'SEO')
assert.equal(k1.count, 3); near(k1.density, (3 / 7) * 100); assert.equal(k1.warn, true)
assert.equal(keywordDensity('Seo tips and seo tricks for seo', 'seo tips').count, 1)
assert.equal(keywordDensity('x '.repeat(97) + 'kw kw kw', 'kw').warn, false)
assert.equal(keywordDensity('x '.repeat(96) + 'kw kw kw kw', 'kw').warn, true)
assert.equal(keywordDensity('', 'kw').density, 0)
assert.deepEqual(tokenize("Don't STOP"), ["don't", 'stop'])
assert.ok(toCsv(f2).startsWith('type,term,count,density_percent\nword,the,3,37.5000'))

// ---- extract
const T = 'Mail budi@example.co.id or Ann.Lee@Mail.com; see https://gawe.app/tools?x=1). Call +62 812-3456-7890 or 0812 3456 7890 or 021-5551234. ' +
  'Dates: 2024-03-15, 17/08/2025, 5 Agustus 2024, March 3, 2025. Bayar Rp 1.250.000 atau $1,200.50 atau 1.5 juta. #gawe #Tools @budi_01 IP 192.168.1.1 and 999.1.1.1. NIK 3174012345678901. 06-12-2024'
const o = { dedupe: false, sort: 'order' }
const all = extractAll(T, o)
assert.deepEqual(all.emails, ['budi@example.co.id', 'Ann.Lee@Mail.com'])
assert.deepEqual(all.urls, ['https://gawe.app/tools?x=1'])
assert.deepEqual(all.phones, ['+62 812-3456-7890', '0812 3456 7890', '021-5551234'])
assert.deepEqual(all.dates, ['2024-03-15', '17/08/2025', '5 Agustus 2024', 'March 3, 2025', '06-12-2024'])
assert.deepEqual(all.money, ['Rp 1.250.000', '$1,200.50', '1.5 juta'])
assert.deepEqual(all.hashtags, ['#gawe', '#Tools'])
assert.deepEqual(all.mentions, ['@budi_01'])
assert.deepEqual(all.ips, ['192.168.1.1'])
assert.deepEqual(all.niks, ['3174012345678901'])
assert.deepEqual(extract('A@b.com a@B.com', 'emails', { dedupe: true, sort: 'order' }), ['A@b.com'])
assert.equal(extract('0812 3456 7890 and 081234567890', 'phones', { dedupe: true, sort: 'order' }).length, 1)
assert.deepEqual(extract('#b #a #b', 'hashtags', { dedupe: true, sort: 'az' }), ['#a', '#b'])
assert.deepEqual(extract('#b #a', 'hashtags', { dedupe: false, sort: 'za' }), ['#b', '#a'])
assert.deepEqual(extract('31 Desember 2025 and 32/13/2025', 'dates', o), ['31 Desember 2025'])
assert.deepEqual(extract('', 'emails', o), [])

// ---- multireplace
const R = (p) => newRule(p)
assert.equal(applyRules('aab', [R({ find: 'a', replace: 'b' }), R({ find: 'b', replace: 'c' })]).output, 'ccc')
assert.equal(applyRules('aab', [R({ find: 'b', replace: 'c' }), R({ find: 'a', replace: 'b' })]).output, 'bbc')
assert.equal(applyRules('hello world', [R({ find: '(\\w+) (\\w+)', replace: '$2 $1', regex: true })]).output, 'world hello')
assert.equal(applyRules('abc', [R({ find: 'b', replace: '[$&]', regex: true })]).output, 'a[b]c')
const ww = applyRules('cat concat cat.', [R({ find: 'cat', replace: 'dog', wholeWord: true })])
assert.equal(ww.output, 'dog concat dog.'); assert.equal(ww.results[0].count, 2)
assert.equal(applyRules('cat CAT', [R({ find: 'cat', replace: 'x' })]).output, 'x x')
assert.equal(applyRules('cat CAT', [R({ find: 'cat', replace: 'x', caseSensitive: true })]).output, 'x CAT')
assert.equal(applyRules('a', [R({ find: 'a', replace: '$1' })]).output, '$1')
assert.equal(applyRules('a.b', [R({ find: '.', replace: '-' })]).output, 'a-b')
assert.equal(applyRules('abc', [R({ find: 'b', replace: 'X', enabled: false })]).output, 'abc')
assert.equal(applyRules('abc', [R({ find: '(', replace: 'X', regex: true })]).results[0].error?.startsWith('Invalid'), true)
assert.ok(applyRules('abc', [R({ find: 'a'.repeat(201), replace: 'X' })]).results[0].error.includes('200'))
assert.ok(applyRules('aaaa', [R({ find: '(a+)+$', replace: 'X', regex: true })]).results[0].error.includes('nested'))
assert.ok(applyRules('x'.repeat(MAX_INPUT + 1), [R({ find: 'x', replace: 'y' })]).error)
const many = applyRules('a '.repeat(60), [R({ find: 'a', replace: 'b' })])
assert.equal(many.changes.length, 50); assert.equal(many.results[0].count, 60)
assert.equal(many.changes[0].before, 'a'); assert.equal(many.changes[0].after, 'b')
const rt = parseRules(serializeRules([R({ find: 'x', replace: 'y', regex: true })]))
assert.equal(rt.rules[0].regex, true); assert.equal(rt.rules[0].find, 'x')
assert.ok(parseRules('nope').error)
assert.ok(parseRules('{"a":1}').error)

// bug fixes: phones, dates, CRLF
{
  const o = { dedupe: false, sort: 'order' as const }
  assert.deepEqual(extract('call (415) 555-2671 or 415-555-2671 or +1 415 555 2671', 'phones', o), ['(415) 555-2671', '415-555-2671', '+1 415 555 2671'])
  assert.deepEqual(extract('on 2025-02-28 pay 12.500.000.000 id 1234567890', 'phones', o), [])
  assert.deepEqual(extract('2025-02-30 and 2024-02-29 and 31/04/2025 and 29/02/2023 and 29/02/2024 and 31 April 2025 and 29 Februari 2024', 'dates', o), ['2024-02-29', '29/02/2024', '29 Februari 2024'])
  const r = applyRules('a  \r\nb\r\n', [newRule({ find: ' +$', replace: '', regex: true })])
  assert.equal(r.output, 'a\r\nb\r\n')
  assert.equal(applyRules('a \r\nb \n', [newRule({ find: ' $', replace: '', regex: true })]).output, 'a\nb\n')
}
console.log('OK')
