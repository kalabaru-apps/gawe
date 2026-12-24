/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import * as S from '../src/lib/visual/svgstudio.ts'
import * as B from '../src/lib/visual/bezier.ts'
import * as V from '../src/lib/visual/waves.ts'
import * as I from '../src/lib/visual/iconbundle.ts'

// ---- svgstudio
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" onload="x()"><script>alert(1)</script><foreignObject><div/></foreignObject><path fill="#F00" d="M0 0h1" onclick="y()"/><rect style="fill:#f00;stroke:rgb(0,0,255)" width="2" height="2"/><circle fill="none" stroke="#abc"/></svg>`
const clean = S.sanitizeSvg(svg)
assert(!/script|foreignObject|onload|onclick/i.test(clean))
const cols = S.extractColors(svg)
assert.deepStrictEqual(cols.map((c) => c.color).sort(), ['#0000ff', '#aabbcc', '#ff0000'])
assert.strictEqual(cols.find((c) => c.color === '#ff0000').count, 2)
const rc = S.replaceColor(svg, '#f00', '#00ff00')
assert(!/#f00/i.test(rc) && (rc.match(/#00ff00/g) || []).length === 2)
assert(!/#[0-9a-f]{3,6}|rgb/i.test(S.toCurrentColor(svg)))
assert.deepStrictEqual(S.parseViewBox(S.addPadding(svg, 2)), [-2, -2, 28, 28])
const resp = S.makeResponsive(svg)
assert(S.getRootAttr(resp, 'width') === null && S.getRootAttr(resp, 'viewBox') === '0 0 24 24')
assert.deepStrictEqual(S.intrinsicSize('<svg viewBox="0 0 10 20" width="30">'), { w: 30, h: 60 })
const info = S.inspectSvg(clean)
assert.strictEqual(info.paths, 1); assert.strictEqual(info.shapes, 2); assert.strictEqual(info.viewBox, '0 0 24 24')
const png = (n) => new Uint8Array(n).fill(7)
const ico = S.makeIco([{ size: 16, png: png(10) }, { size: 256, png: png(5) }])
const dv = new DataView(ico.buffer)
assert.strictEqual(dv.getUint16(2, true), 1); assert.strictEqual(dv.getUint16(4, true), 2)
assert.strictEqual(ico[6], 16); assert.strictEqual(ico[22], 0)
assert.strictEqual(dv.getUint32(6 + 12, true), 38); assert.strictEqual(dv.getUint32(22 + 12, true), 48)
assert.strictEqual(ico.length, 53)

// ---- bezier
const pts = [B.corner(0, 0), { ...B.corner(10, 10), ix: -2, iy: 0, ox: 2, oy: 0, smooth: true }, B.corner(20, 0)]
const d = B.anchorsToD(pts, true)
assert(/^M0 0 C/.test(d) && /Z$/.test(d))
const back = B.parsePath(d)
assert(back.closed && back.pts.length === 3)
assert.strictEqual(B.anchorsToD(back.pts, true), d)
const tri = B.parsePath('M0 0 L10 0 L10 10 Z')
assert(tri.closed && tri.pts.length === 3)
assert.strictEqual(B.parsePath('M0 0 H10 V10 z').pts.length === 3, true)
assert.strictEqual(B.parsePath('M0 0 A5 5 0 0 1 10 10'), null)
assert.strictEqual(B.polygonToClip([{ x: 50, y: 0 }, { x: 0, y: 100 }]), 'clip-path: polygon(50% 0%, 0% 100%);')
for (const p of B.CLIP_PRESETS.filter((p) => p.pts)) assert(p.pts.every((q) => q.x >= 0 && q.x <= 100 && q.y >= 0 && q.y <= 100), p.id)
const ease = B.EASING_PRESETS.find((p) => p.id === 'ease').v
let prev = -1
for (let i = 0; i <= 100; i++) { const y = B.easeAt(ease, i / 100); assert(y >= prev - 1e-9); prev = y }
assert(Math.abs(B.easeAt([0, 0, 1, 1], 0.37) - 0.37) < 1e-5)
assert.strictEqual(B.easeAt(ease, 1), 1)
assert(B.easeAt(B.EASING_PRESETS.find((p) => p.id === 'out-back').v, 0.6) > 1)
assert.strictEqual(B.bezierCss(ease), 'cubic-bezier(0.25, 0.1, 0.25, 1)')
assert.strictEqual(B.linearCss(ease, 10).split(',').length, 11)

// ---- waves
const o = { height: 300, amplitude: 60, frequency: 4, smoothness: 0.6, seed: 42, flip: false }
assert.strictEqual(V.wavePath(o), V.wavePath(o))
assert.notStrictEqual(V.wavePath(o), V.wavePath({ ...o, seed: 43 }))
assert(/Z$/.test(V.wavePath(o)))
for (let L = 0; L < 3; L++) for (const p of V.wavePoints({ ...o, layer: L, layers: 3 })) assert(p.y >= 0 && p.y <= 300)
assert.strictEqual(V.wavePoints({ ...o, amplitude: 9999 }).every((p) => p.y >= 0 && p.y <= 300), true)
for (const k of ['peaks', 'zigzag', 'steps']) assert(/^M.*Z$/.test(V.shapePath(k, 200, 6, 80, 1)), k)
const blob = V.blobPath(7, 0.5, 9, 400)
assert.strictEqual(blob, V.blobPath(7, 0.5, 9, 400))
assert(/Z$/.test(blob) && (blob.match(/C/g) || []).length === 7)
const first = blob.match(/^M([\d.]+) ([\d.]+)/), last = blob.match(/([\d.]+) ([\d.]+) Z$/)
assert.deepStrictEqual(first.slice(1), last.slice(1))
assert(V.svgToCssBackground('<svg a="b"/>').includes("data:image/svg+xml,%3Csvg a='b'/%3E"))
const r1 = V.mulberry32(5), r2 = V.mulberry32(5)
assert.strictEqual(r1(), r2())

// ---- iconbundle
assert.strictEqual(I.toPascal('arrow-left.svg'), 'ArrowLeft')
assert.strictEqual(I.toPascal('my_icon 2'), 'MyIcon2')
assert.strictEqual(I.toPascal('3d'), 'Icon3d')
assert.strictEqual(I.toKebab('ArrowLeft'), 'arrow-left')
assert.deepStrictEqual(I.uniqueNames(['Home', 'home', 'Star']), ['Home', 'home2', 'Star'])
const n = I.normalizeSvg('<?xml version="1.0"?><!-- c --><svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" class="a" onload="x()"><defs><linearGradient id="g"/><clipPath id="unused"/></defs><path fill="#222" stroke-width="2" d="M0 0"/><rect fill="url(#g)"/></svg>', { currentColor: true, idPrefix: 'home' })
assert(!/width="48"|<!--|xml version|onload|unused/.test(n.svg), n.svg)
assert(n.svg.includes('fill="currentColor"') && n.svg.includes('viewBox="0 0 24 24"') && n.svg.includes('id="home-g"') === true)
const multi = I.normalizeSvg('<svg viewBox="0 0 2 2"><path fill="#f00"/><path fill="#00f"/></svg>', { currentColor: true, idPrefix: 'x' })
assert(!multi.mono && multi.svg.includes('#f00'))
assert(I.normalizeSvg('<div/>', { currentColor: true, idPrefix: 'x' }).error)
const icons = [{ name: 'Home', svg: n.svg }, { name: 'Star', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path stroke-width="2" class="c" style="fill-rule:evenodd" d="M1"/></svg>' }]
for (const fwd of [false, true]) for (const ic of icons) {
  const t = I.tsxComponent(ic.name, ic.svg, fwd)
  assert(t.includes(`const ${ic.name} =`) && t.includes(`export default ${ic.name}`) && t.includes('{...props}'))
  assert(fwd === t.includes('forwardRef'))
}
const tx = I.tsxComponent('Star', icons[1].svg, false)
assert(tx.includes('strokeWidth="2"') && tx.includes('className="c"') && tx.includes("style={{ fillRule: 'evenodd' }}") && tx.includes('<path') && tx.includes('/>'))
assert(I.vueComponent('Home', n.svg).includes('<template>'))
const sp = I.spriteSheet([{ id: 'home', svg: n.svg }, { id: 'star', svg: icons[1].svg }])
assert(sp.includes('<symbol id="home"') && sp.includes('<symbol id="star"') && sp.includes('viewBox="0 0 8 8"'))
assert.strictEqual(I.barrel(['A', 'B']), "export { default as A } from './A'\nexport { default as B } from './B'\n")
assert(I.usageMd([{ name: 'Home', id: 'home' }], { tsx: true, vue: true, sprite: true, svg: true }).includes('<Home'))
console.log('OK')
