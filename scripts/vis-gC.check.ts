/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import { parseRanges, codepointsOf, buildCodepointSet, blockOf, fontFaceCss, sniffFont, sfntTables, describeSet } from '../src/lib/visual/fontlab.ts'
import { gcd, simplify, mmToPx, pxToMm, ppi, scales, effectiveDpi, dpiVerdict, toPx, fromPx, requiredPixels } from '../src/lib/visual/aspect.ts'
import { DEFAULT_BLOCKS, makeBlock, layout, toSvg, serialize, deserialize, BLOCK_DEFS, VIEWPORTS } from '../src/lib/visual/wireframe.ts'
import { parseTree, renderTree, parseFlow, renderFlow, renderSequence } from '../src/lib/visual/ascii.ts'

// fontlab
assert.deepStrictEqual(parseRanges('U+0041-005A, 0x61, 7a-7F').ranges, [[0x41, 0x5a], [0x61, 0x61], [0x7a, 0x7f]])
assert.deepStrictEqual(parseRanges('zz, 5A-41, 1-2-3').bad, ['zz', '1-2-3'])
assert.deepStrictEqual(parseRanges('5A-41').ranges, [[0x41, 0x5a]])
assert.deepStrictEqual([...codepointsOf('aab😀')].sort((a, b) => a - b), [0x61, 0x62, 0x1f600])
assert.strictEqual(buildCodepointSet('', ['digits'], [[0x41, 0x42]]).has(0x35), true)
assert.strictEqual(buildCodepointSet('', [], [[0, 0x10ffff]], 100).size, 100)
assert.strictEqual(blockOf(0x41), 'Basic Latin')
assert.strictEqual(blockOf(0x416), 'Cyrillic')
assert.strictEqual(blockOf(0x1f600), 'Emoticons')
assert.strictEqual(blockOf(0xe0000), 'Other')
assert.strictEqual(fontFaceCss({ family: 'My "Font"', src: 'a.otf', format: 'opentype', weight: 700 }),
  '@font-face {\n  font-family: "My Font";\n  src: url("a.otf") format("opentype");\n  font-weight: 700;\n  font-style: normal;\n  font-display: swap;\n}')
assert.strictEqual(describeSet([1, 2, 3, 7]), 'U+0001-0003, U+0007')
{
  const b = new Uint8Array(12 + 16 * 2); const d = new DataView(b.buffer)
  d.setUint32(0, 0x00010000); d.setUint16(4, 2)
  'glyf'.split('').forEach((ch, i) => (b[12 + i] = ch.charCodeAt(0))); d.setUint32(12 + 12, 99)
  'head'.split('').forEach((ch, i) => (b[28 + i] = ch.charCodeAt(0))); d.setUint32(28 + 12, 54)
  assert.strictEqual(sniffFont(b.buffer), 'ttf')
  assert.deepStrictEqual(sfntTables(b.buffer), [{ tag: 'glyf', length: 99 }, { tag: 'head', length: 54 }])
  assert.strictEqual(sniffFont(new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 0, 0, 0, 0, 0, 0, 0]).buffer), 'woff2')
}

// aspect
assert.strictEqual(gcd(1920, 1080), 120)
assert.deepStrictEqual(simplify(1920, 1080), [16, 9])
assert.strictEqual(simplify(0, 5), null)
assert.ok(Math.abs(pxToMm(mmToPx(210, 300), 300) - 210) < 1e-9)
assert.deepStrictEqual(requiredPixels(210, 297, 300), [2480, 3508])
assert.ok(Math.abs(fromPx(toPx(2, 'in', 96), 'in', 96) - 2) < 1e-9)
assert.strictEqual(toPx(1, 'in', 300), 300)
assert.ok(Math.abs(ppi(1920, 1080, 24) - 91.79) < 0.01)
assert.deepStrictEqual(scales(100, 50).map((s) => [s.suffix, s.w, s.h]), [['', 100, 50], ['@2x', 200, 100], ['@3x', 300, 150]])
assert.strictEqual(Math.round(effectiveDpi(3000, 2000, 254, 169.33)), 300)
assert.deepStrictEqual([dpiVerdict(300), dpiVerdict(180), dpiVerdict(72)], ['Good', 'OK', 'Low'])

// wireframe
for (const vp of Object.keys(VIEWPORTS)) {
  const blocks = BLOCK_DEFS.map((d) => makeBlock(d.type))
  const L = layout(blocks, vp)
  assert.strictEqual(L.height, Math.max(120, L.items.reduce((s, i) => s + i.h, 0)))
  assert.ok(L.items.every((i, k) => i.h > 0 && (k === 0 || i.y === L.items[k - 1].y + L.items[k - 1].h)))
  const svg = toSvg(blocks, vp)
  for (const b of blocks) assert.ok(svg.includes(`data-block="${b.id}"`), b.type)
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'))
}
{
  const blocks = DEFAULT_BLOCKS(); blocks[1].title = 'Hi <you> & me'; blocks[2].count = 4
  const back = deserialize(serialize(blocks, 'tablet'))
  assert.strictEqual(back.viewport, 'tablet')
  assert.deepStrictEqual(back.blocks.map(({ type, title, count, buttons }) => ({ type, title, count, buttons })), blocks.map(({ type, title, count, buttons }) => ({ type, title, count, buttons })))
  assert.ok(toSvg(blocks, 'desktop').includes('Hi &lt;you&gt; &amp; me'))
  assert.strictEqual(deserialize('nope'), null)
  assert.strictEqual(deserialize({ blocks: [{ type: 'cards', count: 99, buttons: 5, title: 'x' }] }).blocks[0].count, 4)
}

// ascii
const tree = parseTree('app\n  src\n    a.ts\n    b.ts\n  README.md')
assert.strictEqual(renderTree(tree, 'unicode'), 'app\n├── src\n│   ├── a.ts\n│   └── b.ts\n└── README.md')
assert.strictEqual(renderTree(tree, 'ascii'), 'app\n+-- src\n|   +-- a.ts\n|   \\-- b.ts\n\\-- README.md')
assert.deepStrictEqual(parseTree(renderTree(tree, 'unicode')), tree)
assert.deepStrictEqual(parseTree(renderTree(tree, 'ascii')), tree)
assert.deepStrictEqual(parseTree('- a\n  - b\n- c'), [{ name: 'a', children: [{ name: 'b', children: [] }] }, { name: 'c', children: [] }])
assert.strictEqual(renderFlow(parseFlow('A -> B -> C'), 'horizontal', 'unicode'),
  '┌───┐   ┌───┐   ┌───┐\n│ A │──▶│ B │──▶│ C │\n└───┘   └───┘   └───┘')
assert.strictEqual(renderFlow(parseFlow('A -> B'), 'vertical', 'ascii'),
  '+---+\n| A |\n+-+-+\n  |\n  v\n+---+\n| B |\n+---+')
assert.strictEqual(renderSequence('Al -> Bo: Hi\nBo --> Al: Ok', 'unicode'), [
  '┌─────┐  ┌─────┐',
  '│ Al  │  │ Bo  │',
  '└──┬──┘  └──┬──┘',
  '   │        │',
  '   │  Hi    │',
  '   ├───────▶┤',
  '   │        │',
  '   │  Ok    │',
  '   ├◀╌╌╌╌╌╌╌┤',
  '   │        │',
].join('\n'))
console.log('OK')
