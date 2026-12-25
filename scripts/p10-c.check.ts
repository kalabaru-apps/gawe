/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { PALETTE, SNIPPETS, FORMULAS, TABS, CARET, insertAt, buildStandaloneHtml as latexHtml } from '../src/lib/education/latex-snippets.ts'
import * as Z from '../src/lib/education/quiz.ts'

// ---- latex ----
assert.ok(PALETTE.length > 100)
for (const p of PALETTE) { assert.ok(p.latex.trim().length > 0, p.label); assert.ok(TABS.some((t) => t.id === p.tab)) }
for (const t of TABS) assert.ok(PALETTE.some((p) => p.tab === t.id), t.id)
for (const s of SNIPPETS) assert.ok(s.latex.length > 0)
assert.equal(SNIPPETS.length, 8); assert.equal(FORMULAS.length, 8)
assert.deepEqual(insertAt('abcd', 1, 3, 'X'), { text: 'aXd', caret: 2 })
assert.deepEqual(insertAt('', 0, 0, `\\frac{${CARET}}{}`), { text: '\\frac{}{}', caret: 6 })
assert.deepEqual(insertAt('abc', 99, 2, 'Z'), { text: 'abcZ', caret: 4 })
const lh = latexHtml('<b>x</b>', 'a</title><script>alert(1)</script>', true)
assert.ok(!lh.includes('<script>alert') && lh.includes('katex.min.css'))
try {
  const katex = (await import('katex')).default
  for (const f of FORMULAS) assert.ok(katex.renderToString(f.latex, { throwOnError: true }).includes('katex'), f.id)
  for (const s of SNIPPETS) katex.renderToString(s.latex.split(CARET).join(''), { throwOnError: false })
  assert.ok(katex.renderToString('x^2', { output: 'mathml' }).includes('<math'))
} catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e }

// ---- quiz grading ----
const q = (o) => ({ ...Z.newQuestion(o.type), text: 'q', ...o })
const single = q({ type: 'single', options: ['a', 'b', 'c'], correct: [1] })
assert.ok(Z.isCorrect(single, { sel: [1] })); assert.ok(!Z.isCorrect(single, { sel: [0] })); assert.ok(!Z.isCorrect(single, {}))
const multi = q({ type: 'multi', options: ['a', 'b', 'c'], correct: [0, 2] })
assert.ok(Z.isCorrect(multi, { sel: [2, 0] })); assert.ok(!Z.isCorrect(multi, { sel: [0] })); assert.ok(!Z.isCorrect(multi, { sel: [0, 1, 2] }))
const tf = q({ type: 'tf', tf: false })
assert.ok(Z.isCorrect(tf, { sel: [1] })); assert.ok(!Z.isCorrect(tf, { sel: [0] })); assert.ok(!Z.isCorrect(tf, { sel: [] }))
const sh = q({ type: 'short', answers: ['Jakarta', 'DKI Jakarta'] })
assert.ok(Z.isCorrect(sh, { text: '  jakarta ' })); assert.ok(Z.isCorrect(sh, { text: 'dki   jakarta' })); assert.ok(!Z.isCorrect(sh, { text: 'bandung' })); assert.ok(!Z.isCorrect(sh, { text: '' }))
const nu = q({ type: 'numeric', num: 3.14, tol: 0.01 })
assert.ok(Z.isCorrect(nu, { text: '3,15' })); assert.ok(Z.isCorrect(nu, { text: '3.13' })); assert.ok(!Z.isCorrect(nu, { text: '3.2' })); assert.ok(!Z.isCorrect(nu, { text: 'abc' })); assert.ok(!Z.isCorrect(nu, { text: '' }))
const quiz = { id: 'x', title: 'T', questions: [{ ...single, points: 2 }, multi, tf] }
const sc = Z.scoreQuiz(quiz, [{ sel: [1] }, { sel: [0] }, { sel: [1] }])
assert.equal(sc.earned, 3); assert.equal(sc.total, 4); assert.equal(sc.percent, 75)

// ---- shuffle ----
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
assert.deepEqual(Z.shuffle([1, 2, 3, 4, 5], rnd).sort(), [1, 2, 3, 4, 5])
assert.deepEqual(Z.shuffle([1, 2, 3], () => 0), [2, 3, 1])
for (let i = 0; i < 20; i++) {
  const sq = Z.shuffleQuiz({ ...quiz, questions: [single, multi] }, { questions: true, options: true }, rnd)
  for (const x of sq.questions) assert.ok(Z.isCorrect(x, { sel: x.correct }))
  const s1 = sq.questions.find((x) => x.type === 'single'); assert.equal(s1.options[s1.correct[0]], 'b')
}

// ---- text parse ----
const txt = `Q: Capital of Indonesia?
A) Bandung
*B) Jakarta
C) Surabaya
EXP: Jakarta is the capital.
PTS: 2

Q: Pick primes
*A) 2
B) 4
*C) 7

Q: The sun is a star
ANS: true

Q: Largest island of Indonesia?
ANS: Sumatra | Sumatera

Q: Pi to 2 places
NUM: 3.14 +- 0.01

Q: broken question
`
const pt = Z.parseText(txt)
assert.equal(pt.questions.length, 5); assert.equal(pt.errors.length, 1)
assert.deepEqual(pt.questions.map((x) => x.type), ['single', 'multi', 'tf', 'short', 'numeric'])
assert.deepEqual(pt.questions[0].correct, [1]); assert.equal(pt.questions[0].points, 2); assert.equal(pt.questions[0].explanation, 'Jakarta is the capital.')
assert.deepEqual(pt.questions[1].correct, [0, 2]); assert.deepEqual(pt.questions[3].answers, ['Sumatra', 'Sumatera'])
assert.equal(pt.questions[4].tol, 0.01)

// ---- csv ----
const csv = 'question,type,options,correct,explanation,points\n"Which, one?",single,x|y|z,B,"because, ok",3\nSky blue,tf,,true,,1\nName?,short,,"ann|anna",,\nPi,numeric,,3.14+-0.01,,\nbad,xx,,,,'
const pc = Z.parseCsv(csv)
assert.equal(pc.questions.length, 4); assert.equal(pc.errors.length, 1)
assert.equal(pc.questions[0].text, 'Which, one?'); assert.deepEqual(pc.questions[0].correct, [1]); assert.equal(pc.questions[0].points, 3); assert.equal(pc.questions[0].explanation, 'because, ok')
assert.equal(pc.questions[1].tf, true); assert.deepEqual(pc.questions[2].answers, ['ann', 'anna']); assert.equal(pc.questions[3].tol, 0.01)

// ---- normalize ----
assert.equal(Z.normalizeQuiz('x'), null); assert.equal(Z.normalizeQuiz({ questions: [{ type: 'bogus' }, single] }).questions.length, 1)

// ---- standalone html ----
const evil = { id: 'e', title: '</script><script>alert(1)</script><!--', questions: [q({ type: 'short', text: '</script><img onerror=x>', answers: ['</script>'] })] }
const html = Z.buildStandaloneHtml(evil, 'id')
assert.equal((html.match(/<\/script>/g) || []).length, 2)
assert.equal((html.match(/<script/g) || []).length, 2)
assert.ok(!html.includes('<script>alert') && !html.includes('<!--'))
const m = html.match(/<script type="application\/json" id="quiz-data">(.*?)<\/script>/s)
assert.equal(JSON.parse(m[1]).quiz.title, evil.title)
assert.ok(!/https?:\/\//.test(html), 'no external requests')
// embedded grader agrees with lib grader
const g = new Function(Z.GRADE_JS + ';return {isCorrect,answerText}')()
const cases = [[single, { sel: [1] }], [single, { sel: [0] }], [multi, { sel: [0, 2] }], [multi, { sel: [0] }], [tf, { sel: [1] }], [tf, { sel: [0] }], [sh, { text: ' JAKARTA' }], [sh, { text: 'x' }], [nu, { text: '3,14' }], [nu, { text: '4' }], [nu, { text: '' }]]
for (const [x, r] of cases) { assert.equal(g.isCorrect(x, r), Z.isCorrect(x, r)); assert.equal(g.answerText(x), Z.answerText(x)) }
// printable
const pr = Z.printableText(quiz, true)
assert.ok(pr.includes('ANSWER KEY') && pr.includes('1. B) b') && !Z.printableText(quiz, false).includes('ANSWER KEY'))

console.log('OK')
