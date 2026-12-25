/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import * as ty from '../src/lib/text/typography.ts'
import * as tr from '../src/lib/text/transcript.ts'
import * as si from '../src/lib/text/similarity.ts'
import * as ch from '../src/lib/text/chunker.ts'
import * as ts from '../src/lib/text/tts-split.ts'
import * as md from '../src/lib/text/md-audit.ts'

const src = '# Title\n\n## Setup\n\n```\n# not a heading\n```\n\nIntro\n=====\n\n#### Deep\n\n## Setup\n\n## Ünï & Co.!\n\n[a](#setup) [b](#nope) [c][zz] ![](x.png) ![ok](y.png)\n'
const hs = md.parseHeadings(src)
assert.deepEqual(hs.map((h) => h.slug), ['title', 'setup', 'intro', 'deep', 'setup-1', 'ünï--co'])
assert.equal(hs[2].level, 1)
assert.equal(md.slugify('Hello, World!'), 'hello-world')
assert.equal(md.slugify('`code` and *em*'), 'code-and-em')
const codes = md.audit(src).map((i) => i.code)
for (const c of ['skipped-level', 'multiple-h1', 'duplicate-heading', 'broken-anchor', 'missing-reference', 'image-no-alt', 'trailing-punctuation']) assert.ok(codes.includes(c), c)
assert.equal(md.audit(src).filter((i) => i.code === 'broken-anchor').length, 1)
assert.equal(md.buildToc(hs.slice(0, 2)), '- [Title](#title)\n  - [Setup](#setup)')
const ins = md.insertToc('# T\n\n## A\n', '- x')
assert.equal(ins.where, 'auto')
assert.ok(ins.text.startsWith('# T\n\n<!-- toc -->\n- x\n<!-- tocstop -->'))
assert.equal(md.insertToc('a\n<!-- toc -->\n- old\n<!-- tocstop -->\nb', '- new').text, 'a\n<!-- toc -->\n- new\n<!-- tocstop -->\nb')
assert.equal(md.fixLevels('# A\n#### B\n## C'), '# A\n## B\n## C')

const O = { ...ty.DEFAULTS }
assert.equal(ty.typography('He said "hi" and it\'s fine', O).text, 'He said \u201chi\u201d and it\u2019s fine')
assert.equal(ty.typography("'quoted' and '90s and dogs'", O).text, '\u2018quoted\u2019 and \u201990s and dogs\u2019')
assert.equal(ty.typography('a -- b---c d--e... ok', O).text, 'a \u2013 b\u2014c d\u2014e\u2026 ok')
assert.equal(ty.typography('"hi"', { ...O, profile: 'de' }).text, '\u201ehi\u201c')
assert.equal(ty.typography('"hi"', { ...O, profile: 'fr' }).text, '\u00ab\u202fhi\u202f\u00bb')
assert.equal(ty.typography('"hi"', { ...O, profile: 'plain' }).text, '"hi"')
const z = ty.typography('a\u200bb\u00adc\ufeffd\u2060e', O)
assert.equal(z.text, 'abcde'); assert.equal(z.counts.zeroWidth, 4)
assert.equal(ty.typography('a  b   c  \nx\t', { ...O, tabs: 2 }).text, 'a b c\nx')
assert.equal(ty.typography('10-20 and 5 km 50 % a-b', { ...O, ranges: true, nbspUnits: true }).text, '10\u201320 and 5\u00a0km 50\u00a0% a-b')
assert.equal(ty.typography('a\r\nb\rc', O).text, 'a\nb\nc')
assert.equal(ty.typography('\ufb01', { ...O, normalize: 'NFKC' }).text, 'fi')
assert.equal(ty.typography('go to a shop', { ...O, nbspShort: true }).text, 'go\u00a0to\u00a0a\u00a0shop')

const srt = '1\n00:00:01,000 --> 00:00:03,000\nUm, so the the plan is\n\n2\n00:00:03,200 --> 00:00:05,000\nto ship it. you know\n\n3\n00:00:09,000 --> 00:00:10,000\n[Music]\n\n4\n00:00:10,000 --> 00:00:12,000\nAnu, kita mulai.\n'
const TO = { ...tr.DEFAULTS }
const R = { timestamps: false, markdown: false }
const a = tr.transcriptClean(srt, TO, R)
assert.equal(a.text, 'So the plan is to ship it.\n\nKita mulai.')
assert.equal(a.removed.fillers, 3); assert.equal(a.removed.repeats, 1)
assert.equal(tr.transcriptClean(srt, TO, { timestamps: true, markdown: false }).text.split('\n\n')[1], '[00:00:10] Kita mulai.')
const vtt = 'WEBVTT\n\n00:00:00.000 --> 00:00:02.000\n<v Alice>hello there</v>\n\n00:00:02.000 --> 00:00:04.000\n<v Bob>hi alice</v>\n\n00:00:04.000 --> 00:00:05.000\n<v Bob>how are you</v>\n'
const v = tr.transcriptClean(vtt, TO, { timestamps: false, markdown: true })
assert.equal(v.text, '**Alice:** Hello there\n\n**Bob:** Hi alice how are you')
assert.equal(tr.transcriptClean(vtt, { ...TO, speakers: 'number' }, R).text, 'Speaker 1: Hello there\n\nSpeaker 2: Hi alice how are you')
const yt = 'WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nline one\n\n00:00:02.000 --> 00:00:04.000\nline one\nline two\n'
assert.equal(tr.parseTranscript(yt).map((x) => x.text).join('|'), 'line one|line two')
const zoom = '[Dana] 00:01:05\nI think we agree\n\n[Eko] 00:01:09\nya setuju'
assert.deepEqual(tr.parseTranscript(zoom).map((x) => [x.speaker, x.start]), [['Dana', 65000], ['Eko', 69000]])
assert.equal(tr.removeFillers('Well, um, I think, uh.', { fillers: 'light', fillerLang: 'en' }).text, 'Well, I think.')
assert.equal(tr.removeFillers('ya itu gitu ya', { fillers: 'strong', fillerLang: 'id' }).text, 'itu')
assert.equal(tr.removeFillers('uh-huh yes', { fillers: 'light', fillerLang: 'en' }).text, 'uh-huh yes')
assert.equal(tr.capitalize("hello. i think i'm ok! yes"), "Hello. I think I'm ok! Yes")
assert.equal(tr.removeRepeats('kupu-kupu is is a a-a').text, 'kupu-kupu is a a-a')

const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, `${x} vs ${y}`)
const A = 'The cat sat on the mat', B = 'the cat lay on the mat'
const wa = si.tokenize(A).map((t) => t.w), wb = si.tokenize(B).map((t) => t.w)
near(si.jaccard(si.ngrams(wa, 1), si.ngrams(wb, 1)), 4 / 6)
near(si.jaccard(si.ngrams(wa, 2), si.ngrams(wb, 2)), 3 / 7)
near(si.cosineTF(wa, wb), 7 / 8)
near(si.overlap(wa, wb), 0.8)
assert.equal(si.levenshtein('kitten', 'sitting'), 3)
near(si.charSimilarity(A, B), 1 - 3 / 22)
const sh = si.sharedPassages(A, B, 2)
assert.equal(sh.longest, 3)
assert.equal(sh.passages[0].text, 'on the mat')
assert.deepEqual(sh.ranges[0].map((r) => A.slice(r.start, r.end)), ['The cat', 'on the mat'])
const c = si.compare(A, B, 1)
assert.equal(c.verdict, 'high')
assert.equal(si.compare('alpha beta gamma', 'delta epsilon zeta', 1).verdict, 'low')

const base = { unit: 'chars', size: 10, overlap: 0, boundary: 'none', markdown: false }
const txt = 'abcdefghijklmnopqrstuvwxyz0123456789'
let cs = ch.chunkText(txt, base)
assert.equal(cs.map((c) => c.text).join(''), txt)
assert.deepEqual(cs.map((c) => c.text.length), [10, 10, 10, 6])
cs = ch.chunkText(txt, { ...base, overlap: 3 })
assert.ok(cs.every((c) => c.text.length <= 10))
for (let i = 1; i < cs.length; i++) assert.equal(cs[i].start, cs[i - 1].end - 3)
assert.equal(cs[cs.length - 1].end, txt.length)
cs = ch.chunkText('x'.repeat(100), { ...base, unit: 'tokens', size: 5 })
assert.equal(cs.length, 5); assert.equal(cs[0].text.length, 20); assert.equal(cs[0].tokens_est, 5)
const para = 'First paragraph here.\n\nSecond paragraph is a bit longer. It has two sentences.\n\nThird.'
cs = ch.chunkText(para, { unit: 'chars', size: 40, overlap: 0, boundary: 'paragraph', markdown: false })
assert.ok(cs.every((c) => c.text.length <= 40)); assert.equal(cs.map((c) => c.text).join(''), para)
assert.equal(cs[0].text, 'First paragraph here.\n\n')
cs = ch.chunkText('one two three four five six seven', { unit: 'words', size: 3, overlap: 1, boundary: 'none', markdown: false })
assert.deepEqual(cs.map((c) => c.text.trim()), ['one two three', 'three four five', 'five six seven'])
const mdt = '# Guide\n\nintro text\n\n## Setup\n\nsetup text\n\n### Deep\n\ndeep text\n\n## Use\n\nuse text\n'
cs = ch.chunkText(mdt, { unit: 'chars', size: 500, overlap: 0, boundary: 'paragraph', markdown: true })
assert.deepEqual(cs.map((c) => c.heading_path), [['Guide'], ['Guide', 'Setup'], ['Guide', 'Setup', 'Deep'], ['Guide', 'Use']])
assert.equal(cs.map((c) => c.text).join(''), mdt)
assert.equal(ch.toJsonl(cs).split('\n').length, 4)

const sp = ts.splitForSpeech('Hello world. Dr. Smith is here! Is it? Yes\n\nNew line item')
assert.deepEqual(sp.map((p) => p.text), ['Hello world.', 'Dr. Smith is here!', 'Is it?', 'Yes', 'New line item'])
assert.ok(sp.every((p) => 'Hello world. Dr. Smith is here! Is it? Yes\n\nNew line item'.slice(p.start, p.end) === p.text))
const long = ('word '.repeat(100)).trim() + '.'
const lp = ts.splitForSpeech(long, 100)
assert.ok(lp.length >= 5 && lp.every((p) => p.text.length <= 100))
assert.equal(lp.map((p) => p.text).join(' '), long)
{
  const o = { ...tr.DEFAULTS, fillers: 'off' as const, soundCues: false, repeats: false, speakers: 'keep' as const }
  const res = tr.transcriptClean('[Dana] 00:01:05\nI think so.', o, { timestamps: true, markdown: false })
  assert.equal(res.text, '[00:01:05] Dana: I think so.')
  assert.equal(tr.bodyWords(res.paragraphs), 3)
}
console.log('OK')
