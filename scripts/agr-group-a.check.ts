/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { GROUP_A_AGREEMENTS } from '../src/lib/agreements/templates/group-a.ts'
import { render, validate, defaultSelection, toText, fieldList } from '../src/lib/agreements/engine.ts'

const PARTY_KEYS = ['nama1', 'id1', 'alamat1', 'wakil1', 'nama2', 'id2', 'alamat2', 'wakil2', 'kota', 'tanggal', 'nomor']
const CATEGORIES = ['employment', 'property', 'lending', 'sale', 'services', 'confidentiality', 'lease-contract']
const PH = /\{\{(\w+)\}\}/g
const REF = /\{\{ref:(\w+)\}\}/g
const TABLE = /\{\{table:(\w+)\}\}/g
const OPT = /^\?(\w+)\s+/

function sampleValue(f) {
  if (f.type === 'date') return '2026-12-25'
  if (f.type === 'money') return '1500000'
  if (f.type === 'number') return '12'
  if (f.type === 'choice') return f.options?.[0]?.value ?? ''
  if (f.type === 'table') {
    const row = {}
    for (const c of f.columns ?? []) row[c.key] = c.type === 'money' ? '1500000' : c.type === 'number' ? '12' : 'Contoh'
    return JSON.stringify([row])
  }
  return 'Contoh'
}

const ids = new Set()
for (const t of GROUP_A_AGREEMENTS) {
  assert.match(t.id, /^[a-z0-9-]+$/)
  assert.ok(!ids.has(t.id), `duplicate id ${t.id}`)
  ids.add(t.id)
  assert.ok(t.title.en && t.title.id, `${t.id} title`)
  assert.ok(CATEGORIES.includes(t.category), `${t.id} category`)
  assert.equal(t.status, 'draft')
  assert.ok(t.sources.length >= 1, `${t.id} sources`)
  assert.ok(t.clauses.length >= 6 && t.clauses.length <= 9, `${t.id} clause count ${t.clauses.length}`)

  const fieldKeys = new Set([...PARTY_KEYS, ...t.fields.map((f) => f.key)])
  const tableKeys = new Set(t.fields.filter((f) => f.type === 'table').map((f) => f.key))
  const clauseIds = new Set()
  for (const c of t.clauses) {
    assert.ok(!clauseIds.has(c.id), `${t.id} duplicate clause ${c.id}`)
    clauseIds.add(c.id)
  }

  const checkText = (where, s) => {
    for (const para of s.split('\n')) {
      const opt = OPT.exec(para)
      if (opt) assert.ok(fieldKeys.has(opt[1]), `${where} unknown ?key ${opt[1]}`)
    }
    for (const m of s.matchAll(PH)) assert.ok(fieldKeys.has(m[1]), `${where} unknown key ${m[1]}`)
    for (const m of s.matchAll(REF)) assert.ok(clauseIds.has(m[1]), `${where} unknown ref ${m[1]}`)
    for (const m of s.matchAll(TABLE)) assert.ok(tableKeys.has(m[1]), `${where} unknown table ${m[1]}`)
  }

  for (const line of t.preamble) {
    checkText(`${t.id} preamble`, line.en)
    checkText(`${t.id} preamble`, line.id)
  }

  for (const c of t.clauses) {
    assert.ok(c.variants.length >= 1, `${t.id}/${c.id} no variants`)
    const vids = new Set()
    for (const v of c.variants) {
      assert.ok(!vids.has(v.id), `${t.id}/${c.id} duplicate variant ${v.id}`)
      vids.add(v.id)
      assert.ok(v.text.id.trim() !== '', `${t.id}/${c.id}/${v.id} empty id text`)
      assert.ok(v.text.en.trim() !== '', `${t.id}/${c.id}/${v.id} empty en text`)
      checkText(`${t.id}/${c.id}/${v.id} id`, v.text.id)
      checkText(`${t.id}/${c.id}/${v.id} en`, v.text.en)
    }
  }

  const values = {}
  for (const f of fieldList(t)) values[f.key] = sampleValue(f)

  const defSel = defaultSelection(t)
  assert.deepEqual(validate(t, values, defSel), [], `${t.id} default validate`)

  for (const c of t.clauses) {
    for (const v of c.variants) {
      const sel = defaultSelection(t)
      sel.clauses[c.id].variant = v.id
      assert.deepEqual(validate(t, values, sel), [], `${t.id}/${c.id}/${v.id} validate`)
      for (const lang of ['id', 'en']) {
        assert.ok(!toText(render(t, values, sel, lang)).includes('{{'), `${t.id}/${c.id}/${v.id} ${lang} leftover placeholder`)
      }
    }
    if (c.optional) {
      const sel = defaultSelection(t)
      sel.clauses[c.id].on = false
      assert.deepEqual(validate(t, values, sel), [], `${t.id}/${c.id} off validate`)
      assert.ok(!toText(render(t, values, sel, 'id')).includes('{{'), `${t.id}/${c.id} off leftover`)
    }
  }
}

console.log('OK')
