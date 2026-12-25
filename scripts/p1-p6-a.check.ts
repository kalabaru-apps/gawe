/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { infer, emit, mergeNodes } from '../src/lib/dev/json-types.ts'
import { query, formatPath, parsePath } from '../src/lib/dev/jsonpath.ts'
import { diff, applyPatch, inversePatch, escapeToken, parsePointer } from '../src/lib/dev/json-patch.ts'
import { parseSpec, resolveRef, listOperations, checkDoc, toTypeScript, SAMPLE_OPENAPI } from '../src/lib/dev/openapi.ts'
import { countNodes, preview, search, ancestorIds, valueAt, nodeId } from '../src/lib/dev/json-tree.ts'
import { convert } from '../src/lib/dev/jsx.ts'
import { parseIcu, formatIcu, flatten, unflatten, compareLocales } from '../src/lib/dev/icu.ts'

const gen = (v, lang, name = 'Root') => emit(infer(v, name), lang, name)

// ---- json-types ----
assert.equal(
  gen({ id: 1, name: 'Ana', tags: ['a', 'b'], nickname: null }, 'ts', 'User'),
  'export interface User {\n  id: number;\n  name: string;\n  tags: string[];\n  nickname: null;\n}\n',
)
assert.equal(
  gen({ users: [{ id: 1, email: 'a' }, { id: 2 }] }, 'ts'),
  'export interface User {\n  id: number;\n  email?: string;\n}\n\nexport interface Root {\n  users: User[];\n}\n',
)
assert.ok(gen({ v: [1, 'a'] }, 'ts').includes('  v: (number | string)[];'))
assert.ok(gen({ n: [1, 2.5] }, 'go').includes('N []float64 `json:"n"`'))
assert.ok(gen({ id: 1, name: 'x', note: null }, 'zod', 'User').includes('  id: z.number().int(),'))
assert.ok(gen({ id: 1, name: 'x', note: null }, 'zod', 'User').includes('export type User = z.infer<typeof UserSchema>'))
assert.ok(gen({ user_id: 5, email: 'a', age: null }, 'go', 'User').includes('\tUserID int64 `json:"user_id"`'))
assert.ok(gen({ userName: 'a', type: 'x' }, 'rust', 'Account').includes('    #[serde(rename = "userName")]\n    pub user_name: String,'))
assert.ok(gen({ userName: 'a', type: 'x' }, 'rust', 'Account').includes('    pub r#type: String,'))
assert.ok(gen({ items: [{ id: 1, email: 'a' }, { id: 2 }] }, 'python').includes('    email: Optional[str] = None'))
assert.ok(gen({ class: 'x' }, 'python', 'P').includes('    class_: str  # json key: "class"'))
assert.ok(gen({ first_name: 'A', age: 3 }, 'kotlin', 'Person').includes('    @SerialName("first_name") val firstName: String,'))
assert.ok(gen({ first_name: 'A', age: 3 }, 'kotlin', 'Person').includes('    val age: Long,'))
assert.equal(gen({}, 'ts', 'Root'), 'export interface Root {}\n')
assert.ok(gen([{ a: 1 }], 'ts', 'Items').includes('export type Items = Item[]'))
assert.equal(mergeNodes({ k: 'int' }, { k: 'float' }).k, 'float')

// ---- jsonpath ----
const store = {
  store: {
    book: [
      { title: 'A', price: 8, author: 'X' },
      { title: 'B', price: 12, author: 'Y' },
      { title: 'C', price: 5, author: 'X' },
    ],
    bicycle: { color: 'red', price: 19 },
  },
  'a b': 2,
}
const vals = (q) => {
  const r = query(store, q)
  assert.ok(r.ok, `query ${q} failed: ${r.error}`)
  return r.hits.map((h) => h.value)
}
assert.deepEqual(vals('$.store.book[0].title'), ['A'])
assert.deepEqual(vals('$.store.book[*].title'), ['A', 'B', 'C'])
assert.deepEqual(vals('$..price'), [8, 12, 5, 19])
assert.deepEqual(vals('$.store.book[-1].title'), ['C'])
assert.deepEqual(vals('$.store.book[?(@.price < 10)].title'), ['A', 'C'])
assert.deepEqual(vals("$.store.book[?(@.author == 'X')].price"), [8, 5])
assert.deepEqual(vals('$..book[?(@.price > 10)].title'), ['B'])
assert.deepEqual(vals("$['a b']"), [2])
assert.deepEqual(vals('$.store["bicycle"].color'), ['red'])
assert.deepEqual(vals('$.store.book[5]'), [])
assert.equal(formatPath(['a b', 0, 'c']), '$["a b"][0].c')
assert.equal(query(store, 'store.book').ok, false)
assert.ok(query(store, '$.store.book[0:1]').error.includes('not supported'))
assert.equal(query(store, '$.a[?(@.x ~ 1)]').ok, false)
assert.equal(parsePath('$.a.b').segs.length, 2)

// ---- json-patch (RFC 6902 appendix A examples) ----
assert.deepEqual(applyPatch({ foo: 'bar' }, [{ op: 'add', path: '/baz', value: 'qux' }]), { foo: 'bar', baz: 'qux' })
assert.deepEqual(applyPatch({ foo: ['bar', 'baz'] }, [{ op: 'add', path: '/foo/1', value: 'qux' }]), { foo: ['bar', 'qux', 'baz'] })
assert.deepEqual(applyPatch({ baz: 'qux', foo: 'bar' }, [{ op: 'remove', path: '/baz' }]), { foo: 'bar' })
assert.deepEqual(applyPatch({ foo: ['bar', 'qux', 'baz'] }, [{ op: 'remove', path: '/foo/1' }]), { foo: ['bar', 'baz'] })
assert.deepEqual(applyPatch({ baz: 'qux', foo: 'bar' }, [{ op: 'replace', path: '/baz', value: 'boo' }]), { baz: 'boo', foo: 'bar' })
assert.deepEqual(
  applyPatch({ foo: { bar: 'baz', waldo: 'fred' }, qux: { corge: 'grault' } }, [{ op: 'move', from: '/foo/waldo', path: '/qux/thud' }]),
  { foo: { bar: 'baz' }, qux: { corge: 'grault', thud: 'fred' } },
)
assert.deepEqual(applyPatch({ foo: ['all', 'grass', 'cows', 'eat'] }, [{ op: 'move', from: '/foo/1', path: '/foo/3' }]), { foo: ['all', 'cows', 'eat', 'grass'] })
const docT = { baz: 'qux', foo: ['a', 2, 'c'] }
assert.deepEqual(applyPatch(docT, [{ op: 'test', path: '/baz', value: 'qux' }, { op: 'test', path: '/foo/1', value: 2 }]), docT)
assert.throws(() => applyPatch(docT, [{ op: 'test', path: '/baz', value: 'bar' }]))
assert.deepEqual(applyPatch({ foo: 'bar' }, [{ op: 'add', path: '/child', value: { grandchild: {} } }]), { foo: 'bar', child: { grandchild: {} } })
assert.equal(applyPatch({ '/': 9, '~1': 10 }, [{ op: 'test', path: '/~01', value: 10 }]) !== undefined, true)
assert.deepEqual(applyPatch({ foo: ['bar'] }, [{ op: 'add', path: '/foo/-', value: ['abc', 'def'] }]), { foo: ['bar', ['abc', 'def']] })
assert.throws(() => applyPatch({ a: 1 }, [{ op: 'add', path: '/x/y', value: 1 }]))
assert.equal(escapeToken('a/b~'), 'a~1b~0')
assert.deepEqual(parsePointer('/~01'), ['~1'])
{
  const a = { a: 1, b: 2, n: [1, 2, 3], deep: { x: [{ k: 'v' }] } }
  const b = { b: 3, c: 4, n: [1], deep: { x: [{ k: 'w', z: true }, 9] } }
  const d = diff(a, b)
  assert.deepEqual(applyPatch(a, d.patch), b)
  assert.deepEqual(applyPatch(b, inversePatch(a, b)), a)
  assert.ok(d.changes.some((c) => c.type === 'removed' && c.path === '/a'))
  assert.ok(d.changes.some((c) => c.type === 'changed' && c.path === '/b'))
  assert.ok(d.changes.some((c) => c.type === 'added' && c.path === '/c'))
  assert.deepEqual(diff({ x: 1, y: 2 }, { y: 2, x: 1 }).patch, [])
}

// ---- openapi ----
{
  const spec = parseSpec(SAMPLE_OPENAPI)
  const rows = listOperations(spec)
  assert.equal(rows.length, 2)
  assert.deepEqual([rows[0].method, rows[0].path, rows[0].operationId, rows[0].responses], ['GET', '/pets', 'listPets', ['200']])
  assert.equal(rows[1].operationId, undefined)
  const probs = checkDoc(spec)
  assert.equal(probs.length, 1)
  assert.ok(probs[0].message.includes('Missing operationId'))
  assert.equal(resolveRef(spec, '#/components/schemas/Pet').ok, true)
  assert.equal(resolveRef(spec, '#/components/schemas/Nope').ok, false)
  assert.equal(resolveRef(spec, 'other.yaml#/x').ok, false)
  const ts = toTypeScript(spec)
  assert.ok(ts.includes('export interface Pet {'))
  assert.ok(ts.includes('  id: number;'))
  assert.ok(ts.includes('  tag?: string | null;'))
  assert.ok(ts.includes('  status?: "available" | "sold";'))
  const bad = parseSpec('{"openapi":"3.0.0","info":{"title":"x"},"paths":{"/a":{"get":{"operationId":"x","responses":{}}},"/b":{"get":{"operationId":"x","responses":{"200":{"description":"ok"}}}}}}')
  const msgs = checkDoc(bad).map((p) => p.message)
  assert.ok(msgs.includes('No responses defined.'))
  assert.ok(msgs.some((m) => m.includes('also used by')))
  assert.ok(msgs.some((m) => m.includes('info.version')))
  assert.throws(() => parseSpec('   '))
}

// ---- json-tree ----
assert.equal(countNodes({ a: [1, { b: null }] }), 5)
assert.equal(preview([1, 2, 3]), '[3 items]')
assert.equal(preview({ a: 1 }), '{1 keys}')
assert.equal(preview('x'), '"x"')
{
  const r = search({ name: 'Ana', tags: ['ana-x', 'bob'] }, 'ana', 'both')
  assert.deepEqual(r.matches.map((m) => m.path), [['name'], ['tags', 0]])
  assert.deepEqual(search({ name: 'Ana', tags: ['ana-x'] }, 'tags', 'key').matches.map((m) => m.path), [['tags']])
}
assert.deepEqual(ancestorIds(['a', 0]), ['[]', '["a"]', '["a",0]'])
assert.equal(valueAt({ a: [{ b: 2 }] }, ['a', 0, 'b']), 2)
assert.equal(nodeId(['a', 1]), '["a",1]')

// ---- jsx ----
const norm = (s) => s.replace(/\s+/g, ' ').trim()
assert.equal(convert('<label for="x" class="a">Hi</label>', 'jsx').out, '<label htmlFor="x" className="a">Hi</label>')
assert.equal(norm(convert('<svg viewBox="0 0 24 24"><path stroke-width="2" d="M0 0"/></svg>', 'jsx').out), '<svg viewBox="0 0 24 24"> <path strokeWidth="2" d="M0 0" /> </svg>')
assert.equal(convert('<div style="color: red; background-color: #fff">x</div>', 'jsx').out, "<div style={{ color: 'red', backgroundColor: '#fff' }}>x</div>")
assert.equal(convert('<input type="text" disabled>', 'jsx').out, '<input type="text" disabled />')
assert.equal(norm(convert('<!-- a note --><p>x</p>', 'jsx').out), '{/* a note */} <p>x</p>')
{
  const r = convert('<button onclick="go()">Go</button>', 'jsx')
  assert.equal(r.out, '<button>Go</button>')
  assert.ok(r.warnings[0].includes('onclick'))
}
assert.equal(convert('<p>{x}</p>', 'jsx').out, '<p>{"{x}"}</p>')
assert.equal(convert('<p>a &amp; b</p>', 'jsx').out, '<p>{"a & b"}</p>')
assert.ok(convert('<label for="x" class="a">Hi</label>', 'vue').out.startsWith('<template>\n'))
assert.ok(convert('<label for="x" class="a">Hi</label>', 'vue').out.includes('<label for="x" class="a">'))

// ---- icu ----
{
  const p = parseIcu('Hello {name}')
  assert.ok(p.ok)
  assert.equal(formatIcu(p.ast, { name: 'Ana' }), 'Hello Ana')
  const pl = parseIcu('You have {count, plural, =0 {no messages} one {# message} other {# messages}}')
  assert.ok(pl.ok)
  assert.equal(formatIcu(pl.ast, { count: 1 }), 'You have 1 message')
  assert.equal(formatIcu(pl.ast, { count: 5 }), 'You have 5 messages')
  assert.equal(formatIcu(pl.ast, { count: 0 }), 'You have no messages')
  const sel = parseIcu('{gender, select, male {He} female {She} other {They}}')
  assert.equal(formatIcu(sel.ast, { gender: 'female' }), 'She')
  assert.equal(formatIcu(sel.ast, { gender: 'x' }), 'They')
  const num = parseIcu('{n, number} items')
  assert.equal(formatIcu(num.ast, { n: 1234.5 }, 'en'), '1,234.5 items')
  const off = parseIcu('{n, plural, offset:1 =0 {nobody} =1 {you} one {you and # person} other {you and # people}}')
  assert.equal(formatIcu(off.ast, { n: 2 }), 'you and 1 person')
  const apos = parseIcu("'{x}' {y}")
  assert.equal(formatIcu(apos.ast, { y: 1 }), '{x} 1')
  assert.equal(formatIcu(parseIcu("It''s {a}").ast, { a: 'ok' }), "It's ok")

  const unclosed = parseIcu('Hello {name')
  assert.equal(unclosed.ok, false)
  assert.equal(unclosed.errors[0].pos, 6)
  assert.ok(unclosed.errors[0].message.includes('Unclosed'))
  const stray = parseIcu('a } b')
  assert.equal(stray.errors[0].pos, 2)
  const unk = parseIcu('{n, plurl, other {x}}')
  assert.ok(unk.errors[0].message.includes('Unknown argument type "plurl"'))
  const noOther = parseIcu('{n, plural, one {x}}')
  assert.ok(noOther.errors[0].message.includes('Missing "other"'))
  const badCat = parseIcu('{n, plural, one {# x} foo {y} other {z}}')
  assert.ok(badCat.errors[0].message.includes('"foo" is not a plural category'))
  assert.equal(parseIcu('x {n, plural, other {y').ok, false)
}
{
  const nested = { a: { b: 'x' }, c: 'y' }
  assert.deepEqual(flatten(nested), { 'a.b': 'x', c: 'y' })
  assert.deepEqual(unflatten(flatten(nested)), nested)
  const cmp = compareLocales([
    { name: 'en', flat: { a: '1', b: '2' } },
    { name: 'id', flat: { a: 'x', c: '' } },
  ])
  assert.deepEqual(cmp.keys, ['a', 'b', 'c'])
  assert.deepEqual(cmp.report[1].missing, ['b'])
  assert.deepEqual(cmp.report[1].empty, ['c'])
}

console.log('OK')
