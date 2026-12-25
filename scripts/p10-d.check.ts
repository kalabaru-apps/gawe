/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import * as M from '../src/lib/education/mindmap.ts'
import * as T from '../src/lib/education/typing.ts'

let n = 0
const id = () => 'i' + n++

// ---- outline
const r = M.parseOutline('A\n  B\n    C\n  D', id)
assert.equal(r.text, 'A'); assert.equal(r.children.length, 2)
assert.equal(r.children[0].children[0].text, 'C')
assert.equal(M.toOutline(r), 'A\n  B\n    C\n  D')
assert.equal(M.toMarkdown(r), '# A\n- B\n  - C\n- D')
const multi = M.parseOutline('- x\n- y', id)
assert.equal(multi.text, 'Mind map'); assert.equal(multi.children.length, 2)
assert.equal(M.parseOutline('  \n', id), null)
assert.equal(M.toOutline(M.parseOutline(M.toOutline(r), id)), M.toOutline(r))

// ---- ops
let t = M.mk('r', 'Root')
t = M.addChild(t, 'r', 'a', 'A'); t = M.addChild(t, 'r', 'b', 'B'); t = M.addChild(t, 'a', 'a1', 'A1')
t = M.addSibling(t, 'a', 'm', 'M')
assert.deepEqual(t.children.map((c) => c.id), ['a', 'm', 'b'])
assert.equal(M.deleteNode(t, 'r'), t)
assert.equal(M.find(M.deleteNode(t, 'a'), 'a1'), null)
const mv = M.moveNode(t, 'a1', 'b')
assert.equal(M.parentOf(mv, 'a1').parent.id, 'b')
assert.equal(M.moveNode(t, 'a', 'a1'), t) // into own subtree refused
assert.equal(M.moveNode(t, 'r', 'a'), t)
const col = M.toggleCollapse(t, 'a')
assert.equal(M.find(col, 'a').collapsed, true)
assert.equal(M.layout(col, 'lr').some((p) => p.id === 'a1'), false)
assert.equal(M.layout(t, 'lr').some((p) => p.id === 'a1'), true)
assert.equal(M.navigate(t, 'a', 'next'), 'm'); assert.equal(M.navigate(t, 'a', 'parent'), 'r')
assert.equal(M.navigate(t, 'a', 'child'), 'a1'); assert.equal(M.navigate(t, 'b', 'next'), 'b')

// ---- layout hand values: A(B(C),D) -> C y0, D y52, B y0, A y26
const L = M.layout(r, 'lr')
const by = Object.fromEntries(L.map((p) => [p.text, p]))
assert.equal(by.C.y, 0); assert.equal(by.D.y, 52); assert.equal(by.B.y, 0); assert.equal(by.A.y, 26)
assert.ok(by.A.x < by.B.x && by.B.x < by.C.x)
function noDup(ps) {
  const s = new Set(ps.map((p) => Math.round(p.x) + ',' + Math.round(p.y)))
  assert.equal(s.size, ps.length)
}
let big = M.mk('r', 'R')
for (let i = 0; i < 6; i++) { big = M.addChild(big, 'r', 'c' + i, 'C' + i); for (let j = 0; j < 4; j++) big = M.addChild(big, 'c' + i, `c${i}_${j}`, 'x') }
for (const mode of ['lr', 'radial']) { const ps = M.layout(big, mode); assert.equal(ps.length, 31); noDup(ps) }
// siblings in lr never overlap vertically
const lp = M.layout(big, 'lr')
for (const a of lp) for (const b of lp) if (a !== b && a.depth === b.depth) assert.ok(Math.abs(a.y - b.y) >= 52)
// offsets accumulate to children
const off = M.setOffset(r, r.children[0].id, 10, 5)
const lo = Object.fromEntries(M.layout(off, 'lr').map((p) => [p.text, p]))
assert.equal(lo.B.x, by.B.x + 10); assert.equal(lo.C.x, by.C.x + 10); assert.equal(lo.C.y, 5); assert.equal(lo.D.y, 52)
assert.equal(M.layout(M.clearOffsets(off), 'lr').find((p) => p.text === 'C').y, 0)

// ---- colour contrast, svg, json
assert.equal(M.textColorFor('#1d4ed8'), '#ffffff'); assert.equal(M.textColorFor('#bae6fd'), '#111827')
for (const p of M.PALETTE) assert.ok(M.contrast(p.hex, M.textColorFor(p.hex)) >= 4.5, p.name)
assert.ok(M.buildSvg(M.layout(M.setText(r, r.id, '<b>&'), 'lr'), 'lr').includes('&lt;b&gt;&amp;'))
assert.equal(M.toOutline(M.fromJson(M.toJson(r))), M.toOutline(r))
assert.equal(M.fromJson('nope'), null)

// ---- history
let h = M.hist(1); h = M.push(h, 2); h = M.push(h, 3)
assert.equal(M.undo(M.undo(h)).present, 1); assert.equal(M.redo(M.undo(h)).present, 3)
assert.equal(M.undo(M.hist(1)).present, 1); assert.equal(M.push(M.undo(h), 9).future.length, 0)

// ---- typing
const c = T.compare('cat', 'cbt')
assert.deepEqual(c.states, ['correct', 'wrong', 'correct']); assert.equal(c.correct, 2); assert.equal(c.wrong, 1)
assert.deepEqual(T.compare('cat', 'c').states, ['correct', 'current', 'pending'])
assert.equal(T.wpm(50, 60000), 10)           // 50 chars = 10 words in 1 min
assert.equal(T.wpm(25, 30000), 10)
assert.equal(T.wpm(5, 0), 0)
assert.equal(T.accuracy(9, 10), 90); assert.equal(T.accuracy(0, 0), 100)
let s = T.initStats()
s = T.applyInput(s, 'cat', 'c', true)
s = T.applyInput(s, 'cat', 'cx', true)
assert.equal(s.presses, 2); assert.equal(s.errors, 1); assert.equal(s.keys.a.misses, 1); assert.equal(s.keys.a.hits, 0)
assert.equal(T.applyInput(s, 'cat', 'c', true).typed, 'c') // backspace allowed
assert.equal(T.applyInput(s, 'cat', 'c', false).typed, 'cx') // forbidden
assert.equal(T.applyInput(s, 'cat', 'cxzzzz', true).typed, 'cxz') // capped at target length
s = T.applyInput(s, 'cat', 'c', true)
s = T.applyInput(s, 'cat', 'cat', true)
assert.equal(s.typed, 'cat'); assert.equal(s.presses, 4); assert.equal(s.errors, 1)
assert.equal(s.keys.t.hits, 1); assert.equal(s.keys.a.hits, 1); assert.equal(s.keys.a.misses, 1)
assert.equal(T.applyInput(s, 'cat', 'Xat', true).typed, 'cat') // not an append/prefix: ignored
assert.deepEqual(T.problemKeys(s).map((k) => k.key), ['a'])
assert.equal(T.normalizeText(' a \n\n b\tc '), 'a b c')
assert.ok(T.fillTarget('ab cd', 12).length >= 12)
for (const p of T.PRACTICE_SETS) assert.ok(p.text.length > 50 && p.text === T.normalizeText(p.text), p.id)
const res = T.summarize('hello', 'hello', s, 60000)
assert.equal(res.wpm, 1)

{
  let n = 0
  const id = () => 'n' + n++
  const t = M.parseOutline('A\n\tB\n\t\tC\n\tD', id)!
  assert.deepEqual(t.children.map((c) => c.text), ['B', 'D'])
  assert.equal(t.children[0].children[0].text, 'C')
  const u = M.parseOutline('A\n    B\n        C\n    D', id)!
  assert.deepEqual(u.children.map((c) => c.text), ['B', 'D'])
  assert.equal(u.children[0].children[0].text, 'C')
}
console.log('OK')
