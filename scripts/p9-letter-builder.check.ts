/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { PUBLIC_LETTERS } from '../src/lib/letters/templates/public.ts'
import { OFFICE_LETTERS } from '../src/lib/letters/templates/office.ts'
import { LEGAL_LETTERS } from '../src/lib/letters/templates/legal.ts'
import { COMMON_FIELDS } from '../src/lib/letters/engine.ts'
import { LETTER_TITLES } from '../src/data/letter-titles.ts'
import {
  BlankTemplate, groupTemplates, searchTemplates, initialBlocks, resolveBlocks, moveBlock, deleteBlock,
  restoreDeleted, addCustom, setOverride, resetOverride, setStyle, toDraft, fromDraft, toStyled, DEFAULT_SETTINGS,
} from '../src/lib/letters/builder.ts'
import { letterToDocx, letterDocumentXml, letterToText } from '../src/lib/letters/styled-export.ts'

const ALL = [...PUBLIC_LETTERS, ...OFFICE_LETTERS, ...LEGAL_LETTERS]

// grouping
const groups = groupTemplates(ALL)
assert.equal(groups.length, 4)
assert.equal(groups[0].label, 'Personal and public')
assert.ok(groups[0].items.some((t) => t.id === 'lamaran-kerja'))
assert.ok(groups[1].items.every((t) => t.audience === 'office' && t.lang !== 'en'))
assert.ok(groups[3].items.some((t) => t.id === 'en-resignation-letter'))
assert.equal(groups.reduce((n, g) => n + g.items.length, 0), ALL.length)

// search
assert.ok(searchTemplates(ALL, 'kuasa').some((t) => t.id === 'surat-kuasa-umum'))
assert.ok(searchTemplates(ALL, 'resignation').some((t) => t.id === 'pengunduran-diri'))
assert.equal(searchTemplates(ALL, 'zzzxqq').length, 0)
assert.equal(searchTemplates(ALL, '').length, ALL.length)

// sample values for a template: every field filled
const sample = (t, skip = []) => {
  const v = {}
  for (const f of [...COMMON_FIELDS, ...t.fields]) {
    v[f.key] = skip.includes(f.key) ? ''
      : f.type === 'date' ? '2026-12-25' : f.type === 'money' ? '1500000' : f.type === 'number' ? '3'
      : f.type === 'choice' ? (f.options?.[0]?.value ?? '') : `Sample ${f.key}`
  }
  return v
}

// optional line hidden when its field is empty
const withOpt = ALL.find((t) => t.body.some((l) => /^\?\w+\s/.test(l)))
assert.ok(withOpt, 'some template has an optional line')
const optIdx = withOpt.body.findIndex((l) => /^\?\w+\s/.test(l))
const optKey = /^\?(\w+)/.exec(withOpt.body[optIdx])[1]
const st0 = initialBlocks(withOpt)
assert.ok(resolveBlocks(withOpt, sample(withOpt), st0).some((b) => b.key === `p${optIdx}`))
assert.ok(!resolveBlocks(withOpt, sample(withOpt, [optKey]), st0).some((b) => b.key === `p${optIdx}`))

// override survives a field change, un-edited block updates
const t = ALL.find((x) => x.id === 'lamaran-kerja')
const v1 = sample(t)
let st = initialBlocks(t)
const first = resolveBlocks(t, v1, st)[0]
const k0 = first.key
assert.equal(first.edited, false)
st = setOverride(st, k0, 'My own words')
const other = resolveBlocks(t, v1, st).find((b) => b.key !== k0 && !b.isList && /Sample/.test(b.text))
const changed = { ...v1, posisi: 'ChangedPosisi' }
const after = resolveBlocks(t, changed, st)
assert.equal(after.find((b) => b.key === k0).text, 'My own words')
assert.equal(after.find((b) => b.key === k0).edited, true)
if (other) assert.notEqual(after.find((b) => b.key === other.key).text, other.text)
assert.equal(resolveBlocks(t, v1, resetOverride(st, k0)).find((b) => b.key === k0).edited, false)
// empty override stays visible
assert.equal(resolveBlocks(t, v1, setOverride(st, k0, '')).find((b) => b.key === k0).text, '')

// delete then restore
const n0 = resolveBlocks(t, v1, initialBlocks(t)).length
const sd = deleteBlock(initialBlocks(t), k0)
assert.equal(resolveBlocks(t, v1, sd).length, n0 - 1)
assert.ok(sd.deleted.includes(k0))
assert.equal(resolveBlocks(t, v1, restoreDeleted(sd)).length, n0)

// move order
const keys = resolveBlocks(t, v1, initialBlocks(t)).map((b) => b.key)
const moved = moveBlock(t, v1, initialBlocks(t), keys[0], 1)
const mk = resolveBlocks(t, v1, moved).map((b) => b.key)
assert.equal(mk[0], keys[1])
assert.equal(mk[1], keys[0])
assert.deepEqual(resolveBlocks(t, v1, moveBlock(t, v1, initialBlocks(t), keys[0], -1)).map((b) => b.key), keys)

// custom block
const added = addCustom(t, initialBlocks(t), keys[0])
assert.equal(resolveBlocks(t, v1, added.state).map((b) => b.key)[1], added.key)
const typed = setOverride(added.state, added.key, 'Custom para')
const cb = resolveBlocks(t, v1, typed).find((b) => b.key === added.key)
assert.equal(cb.text, 'Custom para')
assert.equal(cb.custom, true)
assert.equal(resolveBlocks(t, v1, deleteBlock(typed, added.key)).some((b) => b.key === added.key), false)

// blank template
const bl = resolveBlocks(BlankTemplate, { kota: 'Jakarta' }, initialBlocks(BlankTemplate))
assert.equal(bl.length, 1)
assert.equal(bl[0].text, '')

// drafts
const settings = { ...DEFAULT_SETTINGS }
const draft = toDraft(t.id, v1, st, settings)
const round = fromDraft(JSON.parse(JSON.stringify(draft)))
assert.ok(round)
assert.equal(round.blocks.overrides[k0], 'My own words')
assert.equal(fromDraft(null), null)
assert.equal(fromDraft({}), null)
assert.equal(fromDraft({ ...draft, version: 2 }), null)
assert.equal(fromDraft({ ...draft, values: { a: 1 } }), null)
assert.equal(fromDraft({ ...draft, blocks: { ...draft.blocks, deleted: 'x' } }), null)
assert.equal(fromDraft({ ...draft, blocks: { ...draft.blocks, styles: { p0: { align: 'diagonal' } } } }), null)
assert.equal(fromDraft({ ...draft, settings: { ...settings, size: 13 } }), null)

// exports
let sx = setOverride(initialBlocks(t), k0, 'Overridden paragraph text')
sx = setStyle(sx, k0, { bold: true, align: 'justify' })
const model = toStyled(t, v1, resolveBlocks(t, v1, sx))
const text = letterToText(model)
assert.ok(text.includes('Overridden paragraph text'))
assert.ok(text.includes('Perihal: Sample perihal'))
const xml = letterDocumentXml(model, settings)
assert.ok(xml.includes('<w:b/>'))
assert.ok(xml.includes('w:jc w:val="both"'))
assert.ok(xml.includes('Times New Roman'))
assert.ok(letterDocumentXml(model, { ...settings, font: 'sans', size: 14 }).includes('w:val="28"'))
const zip = letterToDocx(model, settings)
assert.equal(String.fromCharCode(zip[0], zip[1]), 'PK')
assert.ok(Buffer.from(zip).toString('latin1').includes('w:jc w:val="both"'), 'stored zip holds the xml as plain bytes')

// search titles stay in step with the templates (regenerate src/data/letter-titles.ts when templates change)
const allT = [...PUBLIC_LETTERS, ...OFFICE_LETTERS, ...LEGAL_LETTERS]
assert.equal(LETTER_TITLES.length, allT.length, 'letter-titles.ts covers every template')
for (const t of allT) assert.ok(LETTER_TITLES.some((x) => x.id === t.id && x.en === t.title && x.idn === t.titleId), 'title entry for ' + t.id)

console.log('OK')
