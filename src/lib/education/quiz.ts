export type QType = 'single' | 'multi' | 'tf' | 'short' | 'numeric'
export const QTYPES: QType[] = ['single', 'multi', 'tf', 'short', 'numeric']

export interface Question {
  type: QType
  text: string
  options: string[]
  correct: number[]
  tf: boolean
  answers: string[]
  num: number
  tol: number
  explanation: string
  points: number
}
export interface Quiz { id: string; title: string; questions: Question[] }
/** sel: chosen option indexes (true/false: 0 = True, 1 = False). text: typed answer. */
export interface Response { sel?: number[]; text?: string }

export function newQuestion(type: QType = 'single'): Question {
  return { type, text: '', options: type === 'single' || type === 'multi' ? ['', ''] : [], correct: [], tf: true, answers: [], num: 0, tol: 0, explanation: '', points: 1 }
}

// ---------- grading ----------
const norm = (s: string) => String(s).trim().toLowerCase().replace(/\s+/g, ' ')
export function parseNum(s: string): number {
  const t = String(s).trim().replace(',', '.')
  return t === '' ? NaN : Number(t)
}

export function isCorrect(q: Question, r: Response): boolean {
  if (q.type === 'short') return !!r.text && q.answers.some((a) => norm(a) === norm(r.text as string)) && norm(r.text) !== ''
  if (q.type === 'numeric') {
    const x = parseNum(r.text ?? '')
    return !Number.isNaN(x) && Math.abs(x - q.num) <= q.tol + 1e-12
  }
  const sel = [...new Set(r.sel ?? [])].sort((a, b) => a - b)
  if (q.type === 'tf') return sel.length === 1 && (sel[0] === 0) === q.tf
  const want = [...q.correct].sort((a, b) => a - b)
  return want.length > 0 && sel.length === want.length && sel.every((v, i) => v === want[i])
}

export function scoreQuiz(quiz: Quiz, responses: Response[]) {
  const per = quiz.questions.map((q, i) => { const ok = isCorrect(q, responses[i] ?? {}); return { ok, points: ok ? q.points : 0 } })
  const earned = per.reduce((a, p) => a + p.points, 0)
  const total = quiz.questions.reduce((a, q) => a + q.points, 0)
  return { per, earned, total, percent: total > 0 ? (earned / total) * 100 : 0 }
}

export function answerText(q: Question): string {
  if (q.type === 'tf') return q.tf ? 'True' : 'False'
  if (q.type === 'short') return q.answers.join(' / ')
  if (q.type === 'numeric') return q.tol ? `${q.num} +/- ${q.tol}` : String(q.num)
  return q.correct.map((i) => `${String.fromCharCode(65 + i)}) ${q.options[i] ?? ''}`).join('; ')
}

export function validateQuestion(q: Question): string | null {
  if (!q.text.trim()) return 'empty-text'
  if (q.type === 'single' || q.type === 'multi') {
    if (q.options.filter((o) => o.trim()).length < 2) return 'few-options'
    if (q.options.some((o, i) => !o.trim() && q.correct.includes(i))) return 'blank-correct'
    if (q.type === 'single' && q.correct.length !== 1) return 'need-one-correct'
    if (q.type === 'multi' && q.correct.length < 1) return 'need-correct'
  }
  if (q.type === 'short' && q.answers.filter((a) => a.trim()).length === 0) return 'no-answers'
  if (q.type === 'numeric' && (!Number.isFinite(q.num) || !Number.isFinite(q.tol) || q.tol < 0)) return 'bad-number'
  if (!(q.points > 0)) return 'bad-points'
  return null
}

/** Random injectable for tests. */
export function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

/** Shuffle question order and (for choice questions) option order, keeping `correct` mapped. */
export function shuffleQuiz(quiz: Quiz, opts: { questions: boolean; options: boolean }, rand: () => number = Math.random): Quiz {
  let qs = quiz.questions.map((q) => {
    if (!opts.options || (q.type !== 'single' && q.type !== 'multi')) return q
    const order = shuffle(q.options.map((_, i) => i), rand)
    return { ...q, options: order.map((i) => q.options[i]), correct: q.correct.map((c) => order.indexOf(c)).sort((a, b) => a - b) }
  })
  if (opts.questions) qs = shuffle(qs, rand)
  return { ...quiz, questions: qs }
}

// ---------- import ----------
function parseTol(s: string): { num: number; tol: number } {
  const m = s.trim().match(/^(.+?)\s*(?:\+\/-|\+-|±)\s*(.+)$/)
  return m ? { num: parseNum(m[1]), tol: Math.abs(parseNum(m[2])) } : { num: parseNum(s), tol: 0 }
}

/**
 * Text format:
 *   Q: question           A) option      *B) correct option (several * = multi)
 *   ANS: true | false     (true/false)   ANS: x | y  (short answer, any accepted)
 *   NUM: 3.14 +- 0.01     EXP: explanation     PTS: 2
 */
export function parseText(src: string): { questions: Question[]; errors: string[] } {
  const questions: Question[] = []
  const errors: string[] = []
  let cur: Question | null = null
  let ln = 0
  const finish = () => {
    if (!cur) return
    const q = cur
    if (q.options.length === 0 && q.type === 'single') q.type = 'short' // refined by ANS/NUM below
    cur = null
    questions.push(q)
  }
  const start = (text: string): Question => { const q = newQuestion('single'); q.options = []; q.text = text; return q }
  for (const raw of src.replace(/\r/g, '').split('\n')) {
    ln++
    const line = raw.trim()
    if (!line) continue
    let m: RegExpMatchArray | null
    if ((m = line.match(/^Q\s*\d*\s*[:.]\s*(.*)$/i))) { finish(); cur = start(m[1]); continue }
    if (!cur) { errors.push(`line ${ln}: text before first Q:`); continue }
    const q: Question = cur
    if ((m = line.match(/^(\*?)\s*([A-Za-z])(?:\)|\.\s)\s*(.*)$/)) && q.type !== 'numeric') {
      q.options.push(m[3])
      if (m[1]) q.correct.push(q.options.length - 1)
      q.type = q.correct.length > 1 ? 'multi' : 'single'
    } else if ((m = line.match(/^ANS(?:WER)?\s*:\s*(.*)$/i))) {
      const v = m[1].trim()
      if (/^(true|false|benar|salah)$/i.test(v)) { q.type = 'tf'; q.tf = /^(true|benar)$/i.test(v) }
      else { q.type = 'short'; q.answers = v.split('|').map((x) => x.trim()).filter(Boolean) }
    } else if ((m = line.match(/^NUM\s*:\s*(.*)$/i))) {
      const t = parseTol(m[1])
      q.type = 'numeric'; q.num = t.num; q.tol = t.tol
      if (Number.isNaN(t.num)) errors.push(`line ${ln}: not a number`)
    } else if ((m = line.match(/^(?:EXP|EXPLANATION)\s*:\s*(.*)$/i))) q.explanation = m[1]
    else if ((m = line.match(/^PTS\s*:\s*(.*)$/i))) { const p = parseNum(m[1]); if (p > 0) q.points = p; else errors.push(`line ${ln}: bad points`) }
    else q.text += '\n' + line
  }
  finish()
  const out = questions.filter((q, i) => { const e = validateQuestion(q); if (e) errors.push(`question ${i + 1}: ${e}`); return !e })
  return { questions: out, errors }
}

export function parseCsvRows(src: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], f = '', q = false
  const s = src.replace(/^\uFEFF/, '')
  const delim = (s.split('\n')[0].match(/;/g) ?? []).length > (s.split('\n')[0].match(/,/g) ?? []).length ? ';' : ','
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c }
    else if (c === '"') q = true
    else if (c === delim) { row.push(f); f = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = '' }
    else f += c
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row) }
  return rows.filter((r) => r.some((x) => x.trim()))
}

/** CSV columns: question, type (single|multi|tf|short|numeric), options (A|B|C), correct (B / A|C / true / x|y / 3.14+-0.01), explanation, points */
export function parseCsv(src: string): { questions: Question[]; errors: string[] } {
  const rows = parseCsvRows(src)
  const errors: string[] = []
  const questions: Question[] = []
  const start = rows.length && /^question$/i.test(rows[0][0].trim()) ? 1 : 0
  rows.slice(start).forEach((r, k) => {
    const type = r[1]?.trim().toLowerCase() as QType
    if (!QTYPES.includes(type)) { errors.push(`row ${k + start + 1}: unknown type`); return }
    const q = newQuestion(type)
    q.text = (r[0] ?? '').trim(); q.explanation = (r[4] ?? '').trim()
    const p = parseNum(r[5] ?? ''); if (p > 0) q.points = p
    const corr = (r[3] ?? '').trim()
    if (type === 'single' || type === 'multi') {
      q.options = (r[2] ?? '').split('|').map((x) => x.trim())
      q.correct = corr.split('|').map((x) => x.trim().toUpperCase().charCodeAt(0) - 65).filter((i) => i >= 0 && i < q.options.length)
    } else if (type === 'tf') q.tf = /^(true|benar)$/i.test(corr)
    else if (type === 'short') q.answers = corr.split('|').map((x) => x.trim()).filter(Boolean)
    else { const t = parseTol(corr); q.num = t.num; q.tol = t.tol }
    const e = validateQuestion(q)
    if (e) errors.push(`row ${k + start + 1}: ${e}`); else questions.push(q)
  })
  return { questions, errors }
}

/** Defensive loader for saved or imported JSON. Returns null if not a quiz. */
export function normalizeQuiz(x: unknown): Quiz | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  if (!Array.isArray(o.questions)) return null
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  const questions: Question[] = []
  for (const r of o.questions.slice(0, 500)) {
    if (!r || typeof r !== 'object') continue
    const q = r as Record<string, unknown>
    const type = QTYPES.includes(q.type as QType) ? (q.type as QType) : null
    if (!type) continue
    const base = newQuestion(type)
    questions.push({
      ...base, text: str(q.text),
      options: Array.isArray(q.options) ? q.options.map(str) : [],
      correct: Array.isArray(q.correct) ? q.correct.filter((n): n is number => Number.isInteger(n) && n >= 0) : [],
      tf: q.tf !== false, answers: Array.isArray(q.answers) ? q.answers.map(str) : [],
      num: Number.isFinite(q.num) ? (q.num as number) : 0, tol: Number.isFinite(q.tol) && (q.tol as number) >= 0 ? (q.tol as number) : 0,
      explanation: str(q.explanation), points: Number.isFinite(q.points) && (q.points as number) > 0 ? (q.points as number) : 1,
    })
  }
  return { id: str(o.id) || Math.random().toString(36).slice(2, 10), title: str(o.title) || 'Untitled quiz', questions }
}

// ---------- export ----------
export function printableText(quiz: Quiz, withKey: boolean): string {
  const L: string[] = [quiz.title, '='.repeat(Math.min(60, Math.max(3, quiz.title.length))), '']
  quiz.questions.forEach((q, i) => {
    L.push(`${i + 1}. ${q.text} (${q.points} pt)`)
    if (q.type === 'single' || q.type === 'multi') q.options.forEach((o, j) => L.push(`   ${String.fromCharCode(65 + j)}) ${o}`))
    else if (q.type === 'tf') L.push('   [ ] True   [ ] False')
    else L.push('   Answer: ____________________')
    if (q.type === 'multi') L.push('   (choose all that apply)')
    L.push('')
  })
  if (withKey) {
    L.push('ANSWER KEY', '----------')
    quiz.questions.forEach((q, i) => { L.push(`${i + 1}. ${answerText(q)}`); if (q.explanation) L.push(`   ${q.explanation}`) })
  }
  return L.join('\n') + '\n'
}

// ---------- standalone HTML ----------
export const UI = {
  en: { start: 'Submit answers', score: 'Score', correct: 'Correct', wrong: 'Wrong', key: 'Correct answer', why: 'Explanation', retry: 'Try again', t: 'True', f: 'False', multi: 'Choose all that apply', pt: 'pt', yours: 'Your answer' },
  id: { start: 'Kirim jawaban', score: 'Skor', correct: 'Benar', wrong: 'Salah', key: 'Jawaban benar', why: 'Penjelasan', retry: 'Ulangi', t: 'Benar', f: 'Salah', multi: 'Pilih semua yang sesuai', pt: 'poin', yours: 'Jawaban Anda' },
}

/** Grading code embedded in the standalone file. Kept in step with isCorrect() above; the check script runs both. */
export const GRADE_JS = String.raw`
function norm(s){return String(s).trim().toLowerCase().replace(/\s+/g,' ')}
function parseNum(s){var t=String(s).trim().replace(',','.');return t===''?NaN:Number(t)}
function isCorrect(q,r){
  if(q.type==='short'){var t=r.text||'';return norm(t)!==''&&q.answers.some(function(a){return norm(a)===norm(t)})}
  if(q.type==='numeric'){var x=parseNum(r.text||'');return !isNaN(x)&&Math.abs(x-q.num)<=q.tol+1e-12}
  var sel=(r.sel||[]).filter(function(v,i,a){return a.indexOf(v)===i}).sort(function(a,b){return a-b});
  if(q.type==='tf')return sel.length===1&&((sel[0]===0)===q.tf);
  var want=q.correct.slice().sort(function(a,b){return a-b});
  return want.length>0&&sel.length===want.length&&sel.every(function(v,i){return v===want[i]})
}
function answerText(q){
  if(q.type==='tf')return q.tf?'True':'False';
  if(q.type==='short')return q.answers.join(' / ');
  if(q.type==='numeric')return q.tol?q.num+' +/- '+q.tol:String(q.num);
  return q.correct.map(function(i){return String.fromCharCode(65+i)+') '+q.options[i]}).join('; ')
}
`

const RUNTIME_JS = String.raw`
var D=JSON.parse(document.getElementById('quiz-data').textContent),Q=D.quiz,U=D.ui,root=document.getElementById('app');
function h(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function build(){
  root.textContent='';root.appendChild(h('h1','',Q.title));
  var getters=[];
  Q.questions.forEach(function(q,i){
    var box=h('section','q');box.appendChild(h('h2','',(i+1)+'. '+q.text+' ('+q.points+' '+U.pt+')'));
    var get;
    if(q.type==='short'||q.type==='numeric'){
      var inp=h('input');inp.type='text';inp.setAttribute('aria-label',String(i+1));box.appendChild(inp);
      get=function(){return {text:inp.value}}
    }else{
      var opts=q.type==='tf'?[U.t,U.f]:q.options,multi=q.type==='multi',cs=[];
      if(multi)box.appendChild(h('p','hint',U.multi));
      opts.forEach(function(o,j){var l=h('label','opt');var c=h('input');c.type=multi?'checkbox':'radio';c.name='q'+i;l.appendChild(c);l.appendChild(document.createTextNode(' '+o));box.appendChild(l);cs.push(c)});
      get=function(){var s=[];cs.forEach(function(c,j){if(c.checked)s.push(j)});return {sel:s}}
    }
    getters.push(get);root.appendChild(box)
  });
  var b=h('button','btn',U.start);b.onclick=function(){finish(getters.map(function(g){return g()}))};root.appendChild(b)
}
function finish(R){
  var earned=0,total=0;root.textContent='';root.appendChild(h('h1','',Q.title));
  var sc=h('p','score');root.appendChild(sc);
  Q.questions.forEach(function(q,i){
    var ok=isCorrect(q,R[i]);total+=q.points;if(ok)earned+=q.points;
    var box=h('section','q '+(ok?'ok':'bad'));
    box.appendChild(h('h2','',(i+1)+'. '+q.text));
    box.appendChild(h('p','',(ok?U.correct:U.wrong)+(ok?'':' - '+U.key+': '+answerText(q))));
    if(q.explanation)box.appendChild(h('p','hint',U.why+': '+q.explanation));
    root.appendChild(box)
  });
  sc.textContent=U.score+': '+earned+' / '+total+(total?' ('+Math.round(earned/total*100)+'%)':'');
  var b=h('button','btn',U.retry);b.onclick=build;root.appendChild(b);window.scrollTo(0,0)
}
build();
`

const CSS = 'body{font-family:system-ui,sans-serif;max-width:42rem;margin:0 auto;padding:1.5rem;line-height:1.5;color:#1a1a1a;background:#fff}h1{font-size:1.5rem}h2{font-size:1.05rem;margin:0 0 .5rem}.q{border:1px solid #ccc;border-radius:8px;padding:1rem;margin:1rem 0}.q.ok{border-color:#15803d;background:#f0fdf4}.q.bad{border-color:#b91c1c;background:#fef2f2}.opt{display:block;padding:.35rem 0}.hint{color:#555;font-size:.9rem;margin:.25rem 0}.score{font-size:1.25rem;font-weight:600}input[type=text]{font:inherit;padding:.4rem;width:100%;box-sizing:border-box}.btn{font:inherit;padding:.6rem 1.2rem;border:0;border-radius:8px;background:#1d4ed8;color:#fff;cursor:pointer}'

const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** JSON safe inside a <script> block: no '<' (so no </script or <!--), no U+2028/2029. */
export const safeJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')

export function buildStandaloneHtml(quiz: Quiz, lang: 'en' | 'id' = 'en'): string {
  const data = safeJson({ quiz: { title: quiz.title, questions: quiz.questions }, ui: UI[lang] })
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(quiz.title)}</title>
<style>${CSS}</style></head><body>
<main id="app"></main>
<script type="application/json" id="quiz-data">${data}</script>
<script>${GRADE_JS}${RUNTIME_JS}</script>
</body></html>
`
}
