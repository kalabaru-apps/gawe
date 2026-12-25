/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { render, validate, defaultSelection, toText, fieldList } from '../src/lib/agreements/engine.ts'
import { GROUP_B_AGREEMENTS } from '../src/lib/agreements/templates/group-b.ts'

const CATEGORIES = ['employment', 'property', 'lending', 'sale', 'services', 'confidentiality', 'lease-contract']
const PARTY_KEYS = ['nama1', 'id1', 'alamat1', 'wakil1', 'nama2', 'id2', 'alamat2', 'wakil2', 'kota', 'tanggal', 'nomor']
const LANGS = ['id', 'en']

assert.equal(GROUP_B_AGREEMENTS.length, 4)
const ids = new Set()

for (const tpl of GROUP_B_AGREEMENTS) {
  const where = tpl.id
  assert.ok(/^[a-z0-9-]+$/.test(tpl.id), `${where}: slug`)
  assert.ok(!ids.has(tpl.id), `${where}: duplicate id`)
  ids.add(tpl.id)
  assert.ok(tpl.title.en && tpl.title.id, `${where}: title`)
  assert.ok(tpl.summary.en && tpl.summary.id, `${where}: summary`)
  assert.ok(CATEGORIES.includes(tpl.category), `${where}: category`)
  assert.equal(tpl.partyLabels.length, 2, `${where}: partyLabels`)
  assert.equal(tpl.status, 'draft', `${where}: status`)
  assert.ok(tpl.sources.length >= 1, `${where}: sources`)
  assert.ok(tpl.sources.some((s) => s.note === 'draft, verify with a licensed advocate'), `${where}: verify note`)

  const fieldKeys = new Set(fieldList(tpl).map((f) => f.key))
  const tableKeys = new Set(tpl.fields.filter((f) => f.type === 'table').map((f) => f.key))
  const clauseIds = tpl.clauses.map((c) => c.id)
  assert.ok(clauseIds.length >= 6 && clauseIds.length <= 9, `${where}: clause count ${clauseIds.length}`)
  assert.equal(new Set(clauseIds).size, clauseIds.length, `${where}: duplicate clause id`)
  const known = new Set([...fieldKeys, ...PARTY_KEYS])

  const checkText = (s, what) => {
    for (const m of s.matchAll(/\{\{(\w+)\}\}/g)) assert.ok(known.has(m[1]), `${where}: ${what} unknown key ${m[1]}`)
    for (const m of s.matchAll(/\{\{ref:(\w+)\}\}/g)) assert.ok(clauseIds.includes(m[1]), `${where}: ${what} unknown ref ${m[1]}`)
    for (const m of s.matchAll(/\{\{table:(\w+)\}\}/g)) assert.ok(tableKeys.has(m[1]), `${where}: ${what} unknown table ${m[1]}`)
    for (const line of s.split('\n')) {
      const opt = /^\?(\w+)\s/.exec(line)
      if (opt) assert.ok(known.has(opt[1]), `${where}: ${what} unknown optional key ${opt[1]}`)
    }
  }
  for (const p of tpl.preamble) { checkText(p.id, 'preamble'); checkText(p.en, 'preamble') }

  for (const c of tpl.clauses) {
    assert.ok(c.title.en && c.title.id, `${where}/${c.id}: title`)
    assert.ok(c.variants.length >= 1, `${where}/${c.id}: no variant`)
    assert.equal(new Set(c.variants.map((v) => v.id)).size, c.variants.length, `${where}/${c.id}: duplicate variant id`)
    for (const v of c.variants) {
      assert.ok(v.text.id.trim(), `${where}/${c.id}/${v.id}: empty id text`)
      assert.ok(v.text.en.trim(), `${where}/${c.id}/${v.id}: empty en text`)
      checkText(v.text.id, `${c.id}/${v.id} id`)
      checkText(v.text.en, `${c.id}/${v.id} en`)
    }
  }

  // sample values
  const values = { kota: 'Jakarta', tanggal: '2026-12-25', nomor: 'UJI-1' }
  for (const f of fieldList(tpl)) {
    if (f.type === 'table') {
      const row = {}
      for (const col of f.columns ?? []) row[col.key] = col.type === 'money' ? '1500000' : col.type === 'number' ? '2' : 'Contoh'
      values[f.key] = JSON.stringify([row])
    } else if (f.type === 'money') values[f.key] = '1500000'
    else if (f.type === 'date') values[f.key] = '2026-12-25'
    else if (f.type === 'number') values[f.key] = '12'
    else values[f.key] = 'Contoh'
  }

  // every variant renders with no leftover placeholders and validates
  const base = defaultSelection(tpl)
  assert.deepEqual(validate(tpl, values, base), [], `${where}: validate default`)
  for (const c of tpl.clauses) {
    for (const v of c.variants) {
      const sel = defaultSelection(tpl)
      sel.clauses[c.id].variant = v.id
      assert.deepEqual(validate(tpl, values, sel), [], `${where}/${c.id}/${v.id}: validate`)
      for (const lang of LANGS) {
        const out = toText(render(tpl, values, sel, lang))
        assert.ok(!out.includes('{{'), `${where}/${c.id}/${v.id}/${lang}: leftover placeholder`)
        assert.ok(!out.includes('[klausul dimatikan]'), `${where}/${c.id}/${v.id}/${lang}: dangling ref`)
      }
    }
    // optional clause switched off: fine unless another clause refers to it
    if (c.optional) {
      const referenced = tpl.clauses.some((o) => o.variants.some((v) => v.text.id.includes(`{{ref:${c.id}}}`)))
      const off = defaultSelection(tpl)
      off.clauses[c.id].on = false
      const errs = validate(tpl, values, off)
      if (!referenced) assert.deepEqual(errs, [], `${where}/${c.id}: off`)
      assert.ok(!toText(render(tpl, values, off, 'id')).includes('{{'), `${where}/${c.id}: off render`)
    }
  }
}
console.log('OK')
