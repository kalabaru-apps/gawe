/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { parseList, setOps } from '../src/lib/text/sets.ts'
import { htmlToMarkdown, decodeEntities } from '../src/lib/text/html-to-md.ts'
import { STYLES, unfancy, searchSymbols, SYMBOLS } from '../src/lib/text/fancy.ts'
import { estimateTokens, contextUse, cost } from '../src/lib/dev/llm-tokens.ts'
import { findVars, expandOne, parseTable, toJsonl } from '../src/lib/text/prompt-expand.ts'
import { data } from '../src/data/llm-models.ts'

const O = { sep: 'line', trim: true, ignoreCase: false, ignoreEmpty: true }
// sets
let r = setOps('a\nb\nc\nb', 'b\nc\nd', O)
assert.deepEqual(r.union, ['a', 'b', 'c', 'd'])
assert.deepEqual(r.intersection, ['b', 'c'])
assert.deepEqual(r.aMinusB, ['a'])
assert.deepEqual(r.bMinusA, ['d'])
assert.deepEqual(r.symmetric, ['a', 'd'])
assert.deepEqual(r.dupA, [{ item: 'b', count: 2 }])
assert.equal(r.countA, 3)
r = setOps('Apple, pear', 'APPLE,fig', { ...O, sep: 'comma', ignoreCase: true })
assert.deepEqual(r.intersection, ['Apple'])
assert.deepEqual(parseList('a\n\n b ', { ...O, ignoreEmpty: false }), ['a', '', 'b'])

// html to markdown
assert.equal(decodeEntities('&amp;&#65;&#x42;&nbsp;&bogus;'), '&AB &bogus;')
assert.equal(htmlToMarkdown('<h1>Title</h1><p>Hello <b>bold</b> and <i>it</i> <a href="https://x.io/a b">link</a></p>'), '# Title\n\nHello **bold** and *it* [link](https://x.io/a%20b)\n')
assert.equal(htmlToMarkdown('<ul><li>one<ul><li>nested</li></ul></li><li>two</li></ul>'), '- one\n  - nested\n- two\n')
assert.equal(htmlToMarkdown('<ol><li><p>a</p></li><li><p>b</p></li></ol>'), '1. a\n2. b\n')
assert.equal(htmlToMarkdown('<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>x|y</td></tr></tbody></table>'), '| A | B |\n| --- | --- |\n| 1 | x\\|y |\n')
assert.equal(htmlToMarkdown('<pre><code class="language-js">let a = 1;\n</code></pre><blockquote><p>q</p></blockquote>'), '```js\nlet a = 1;\n```\n\n> q\n')
assert.equal(htmlToMarkdown('<img src="a.png" alt="pic"><script>alert(1)</script><p>x</p>'), '![pic](a.png)\n\nx\n')
// Word cruft and Docs wrappers
assert.equal(htmlToMarkdown('<!--[if gte mso 9]><xml>junk</xml><![endif]--><p class=MsoNormal style="mso-margin-top-alt:auto">Hi<o:p></o:p></p>'), 'Hi\n')
assert.equal(htmlToMarkdown('<b style="font-weight:normal;" id="docs-internal-guid-1"><p><span style="font-weight:700">Bold</span> plain</p></b>'), '**Bold** plain\n')
const word = '<p class=MsoListParagraph style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">·<span>&nbsp;&nbsp;</span></span>First</p><p class=MsoListParagraph style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">o<span>&nbsp;</span></span>Sub</p><p class=MsoListParagraph style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">·</span>Second</p>'
assert.equal(htmlToMarkdown(word), '- First\n  - Sub\n- Second\n')
assert.equal(htmlToMarkdown('<p>a<br>b</p><hr>'), 'a  \nb\n\n---\n')
assert.equal(htmlToMarkdown('<p>2 * 3 [x]</p>'), '2 \\* 3 \\[x\\]\n')

// fancy
const bold = STYLES.find((s) => s.id === 'bold').fn
assert.equal(bold('Az0'), '\u{1D400}\u{1D433}\u{1D7CE}')
assert.equal(STYLES.find((s) => s.id === 'italic').fn('h'), '\u210e')
assert.equal(STYLES.find((s) => s.id === 'script').fn('B'), '\u212c')
assert.equal(STYLES.find((s) => s.id === 'double-struck').fn('R1'), '\u211d\u{1D7D9}')
assert.equal(STYLES.find((s) => s.id === 'circled').fn('Aa1'), '\u24b6\u24d0\u2460')
assert.equal(STYLES.find((s) => s.id === 'fullwidth').fn('A b'), '\uff21\u3000\uff42')
assert.equal(STYLES.find((s) => s.id === 'small-caps').fn('abc'), 'ᴀʙᴄ')
assert.equal(STYLES.find((s) => s.id === 'superscript').fn('x2'), 'ˣ²')
assert.equal(STYLES.find((s) => s.id === 'upside-down').fn('abc'), 'ɔqɐ')
assert.equal(STYLES.find((s) => s.id === 'strike').fn('ab'), 'a\u0336b\u0336')
assert.ok(STYLES.length >= 20)
for (const s of STYLES) assert.ok(s.fn('Hello 123') !== '' && s.name && s.nameId)
for (const id of ['bold', 'italic', 'bold-italic', 'script', 'bold-script', 'fraktur', 'bold-fraktur', 'double-struck', 'monospace', 'sans', 'sans-bold', 'sans-italic', 'circled', 'fullwidth', 'strike', 'underline']) {
  const st = STYLES.find((s) => s.id === id)
  const src = id === 'circled' || id === 'fullwidth' || id.includes('italic') || id.includes('script') || id.includes('fraktur') ? 'Hello World' : 'Hello World 123'
  assert.equal(unfancy(st.fn(src)), src, id)
}
assert.ok(searchSymbols('euro').some(([c]) => c === '€'))
assert.ok(SYMBOLS.every((c) => c.items.length > 5))

// tokens
const e = estimateTokens('hello world')
assert.equal(e.mid, 3)
assert.equal(e.chars, 11); assert.equal(e.words, 2); assert.equal(e.lines, 1)
assert.ok(e.low <= e.mid && e.mid <= e.high)
assert.equal(estimateTokens('a'.repeat(400)).mid, 100)
assert.equal(estimateTokens('日本語').mid, 3)
assert.equal(estimateTokens('').mid, 0)
assert.equal(contextUse(500, 1000), 0.5)
assert.equal(contextUse(5, 0), 0)
const c = cost({ inTokens: 1000, outTokens: 500, priceIn: 2, priceOut: 10, requests: 10 })
assert.ok(Math.abs(c.input - 0.02) < 1e-12 && Math.abs(c.output - 0.05) < 1e-12 && Math.abs(c.total - 0.07) < 1e-12)
assert.equal(data.status, 'draft'); assert.equal(data.asOf, '2026-12-25'); assert.ok(data.values.length >= 5)

// prompt expander
const tpl = 'Write about {{topic}} in {{tone|neutral}} tone.\n?audience For {{audience}} readers.\n?extra Note: {{extra}}'
assert.deepEqual(findVars(tpl).map((v) => v.name), ['audience', 'extra', 'topic', 'tone'])
let x = expandOne(tpl, { topic: 'cats', audience: 'kids' })
assert.equal(x.prompt, 'Write about cats in neutral tone.\nFor kids readers.')
assert.deepEqual(x.missing, [])
x = expandOne(tpl, { tone: 'warm' })
assert.equal(x.prompt, 'Write about {{topic}} in warm tone.')
assert.deepEqual(x.missing, ['topic'])
let t = parseTable('name,city\n"Doe, J",Jakarta\nAni,"Bandung ""BDG"""')
assert.deepEqual(t.headers, ['name', 'city'])
assert.equal(t.rows[0].name, 'Doe, J'); assert.equal(t.rows[1].city, 'Bandung "BDG"')
t = parseTable('a\tb\n1\t2')
assert.deepEqual(t.rows, [{ a: '1', b: '2' }])
t = parseTable('[{"a":1,"b":"x"},{"a":2}]')
assert.deepEqual(t.rows, [{ a: '1', b: 'x' }, { a: '2' }])
assert.equal(parseTable('[1').error !== undefined, true)
assert.equal(toJsonl([{ prompt: 'p', row: { a: '1' } }]), '{"prompt":"p","row":{"a":"1"}}')
{
  const bold = STYLES.find((x) => x.id === 'bold')!
  assert.equal(bold.fn('\u00e9'), '\u{1d41e}\u0301')
}
console.log('OK')
