/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { pct, validateProject, buildPrototypeHtml, esc } from '../src/lib/uiux/proto-export.ts'
import { layerOf, layeredLayout, sitemapTree, toOpml, flowToSvg } from '../src/lib/uiux/flow.ts'
import { assetPlan, iosContentsJson, zipPaths } from '../src/lib/uiux/assets.ts'
import { dampingRatio, overshoot, springPosition, linearEasing, swiftuiParams } from '../src/lib/uiux/spring.ts'
import { layoutMoodboard } from '../src/lib/uiux/moodboard.ts'
import { clearSpaceBox, mmToPx, hexToRgb, rgbToCmyk, wrapText } from '../src/lib/uiux/brand.ts'

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `expected ${a} ~ ${b}`)
const PNG = 'data:image/png;base64,iVBORw0KGgo='

// --- proto-export: hotspot positions and link targets ---
assert.equal(pct(100, 400), '25%')
assert.equal(pct(50, 400), '12.5%')
assert.equal(pct(40, 800), '5%')
const proj = {
  frame: 'phone',
  screens: [
    { name: 'Home', dataUrl: PNG, width: 400, height: 800, hotspots: [{ x: 100, y: 200, w: 50, h: 40, target: 1 }] },
    { name: 'Detail <b>', dataUrl: PNG, width: 400, height: 800, hotspots: [{ x: 0, y: 0, w: 10, h: 10, target: null }] },
  ],
}
assert.deepEqual(validateProject(proj), [])
const html = buildPrototypeHtml(proj, 'Demo & test')
assert.ok(html.includes('left:25%;top:25%;width:12.5%;height:5%'), 'hotspot percent box')
assert.ok(html.includes('data-go="1"'), 'link target index')
assert.ok(html.includes('data-screen="1"') && html.includes('hidden'), 'second screen hidden at start')
assert.ok(html.includes('Detail &lt;b&gt;'), 'screen name escaped')
assert.ok(html.includes('<title>Demo &amp; test</title>'), 'title escaped')
assert.ok(!/<script[^>]+src=/i.test(html) && !/https?:\/\//.test(html.replace('http://www.w3.org', '')), 'no network references')
assert.equal(esc('<a href="x">&'), '&lt;a href=&quot;x&quot;&gt;&amp;')
const bad = { frame: 'none', screens: [{ name: 'A', dataUrl: 'data:text/html;base64,AAAA', width: 1, height: 1, hotspots: [{ x: 0, y: 0, w: 1, h: 1, target: 7 }] }] }
const errs = validateProject(bad)
assert.ok(errs.some((e) => e.includes('PNG, JPEG')), 'rejects html data uri')
assert.ok(errs.some((e) => e.includes('no longer exists')), 'rejects broken link')
assert.ok(validateProject({ frame: 'none', screens: [] }).length === 1)

// --- flow: layers, layout, sitemap, outputs (3-layer graph A -> B,C -> D) ---
const N = [{ id: 'A', name: 'Home' }, { id: 'B', name: 'Login' }, { id: 'C', name: 'Signup' }, { id: 'D', name: 'Dashboard' }]
const E = [{ from: 'A', to: 'B' }, { from: 'A', to: 'C' }, { from: 'B', to: 'D' }, { from: 'C', to: 'D' }]
const lay = layerOf(N, E)
assert.deepEqual([...lay.entries()], [['A', 0], ['B', 1], ['C', 1], ['D', 2]])
const L = layeredLayout(N, E, { nodeW: 100, nodeH: 40, gapX: 50, gapY: 20 })
const at = Object.fromEntries(L.nodes.map((p) => [p.id, p]))
assert.deepEqual([at.A.x, at.A.y], [0, 0])
assert.deepEqual([at.B.x, at.B.y], [150, 0])
assert.deepEqual([at.C.x, at.C.y], [150, 60])
assert.deepEqual([at.D.x, at.D.y], [300, 0])
assert.equal(L.width, 400)
assert.equal(L.height, 100)
// cycle must terminate
const cyc = layerOf([{ id: 'X', name: 'x' }, { id: 'Y', name: 'y' }], [{ from: 'X', to: 'Y' }, { from: 'Y', to: 'X' }])
assert.equal(cyc.get('X'), 0)
assert.equal(cyc.get('Y'), 1)
const tree = sitemapTree(N, E)
assert.equal(tree.length, 1)
assert.equal(tree[0].name, 'Home')
assert.equal(tree[0].children[1].children[0].name, 'Dashboard')
assert.equal(tree[0].children[1].children[0].seeAlso, true)
assert.equal(tree[0].children[0].children[0].seeAlso, undefined)
assert.equal(tree[0].children[0].children[0].id, 'D')
const opml = toOpml('Site & map', tree)
assert.ok(opml.includes('<opml version="2.0">'))
assert.ok(opml.includes('<outline text="Home">'))
assert.ok(opml.includes('<title>Site &amp; map</title>'))
assert.ok(opml.includes('text="Dashboard (see above)"'), 'second parent shows see-above')
const svg = flowToSvg(N, E, L, { nodeW: 100, nodeH: 40 })
assert.ok(svg.startsWith('<svg') && svg.includes('>Dashboard<') && (svg.match(/<line /g) || []).length === 4)

// --- assets: size table and Contents.json ---
const ios = assetPlan({ iosPt: 24, ios: true, android: false, web: false })
assert.deepEqual(ios.map((t) => t.size), [24, 48, 72])
assert.equal(ios[0].path, 'ios/icon-24pt.imageset/icon-24pt@1x.png')
const and = assetPlan({ iosPt: 24, ios: false, android: true, web: false })
assert.deepEqual(and.map((t) => t.size), [48, 72, 96, 144, 192])
const web = assetPlan({ iosPt: 24, ios: false, android: false, web: true }).map((t) => t.size)
assert.ok(web.includes(180) && web.includes(512))
const cj = JSON.parse(iosContentsJson(24))
assert.equal(cj.images.length, 3)
assert.equal(cj.images[2].filename, 'icon-24pt@3x.png')
assert.equal(cj.images[2].scale, '3x')
assert.ok(zipPaths({ iosPt: 24, ios: true, android: false, web: false }).includes('ios/icon-24pt.imageset/Contents.json'))

// --- spring: damping ratio, overshoot, settle, CSS, SwiftUI ---
const crit = { mass: 1, stiffness: 100, damping: 20 }
near(dampingRatio(crit), 1)
assert.equal(overshoot(crit), 0)
let maxCrit = 0
for (let t = 0; t <= 5; t += 0.001) maxCrit = Math.max(maxCrit, springPosition(crit, t))
assert.ok(maxCrit <= 1 + 1e-9, 'critical damping must not overshoot')
const under = { mass: 1, stiffness: 100, damping: 0.2 }
assert.ok(overshoot(under) > 0.9, 'damping 0.2 overshoots')
let peak = 0
for (let i = 0; i <= 20000; i++) peak = Math.max(peak, springPosition(under, (i / 20000) * 2))
assert.ok(peak > 1.9 && peak < 2, `peak ${peak}`)
near(springPosition(under, 0), 0, 1e-12)
const css = linearEasing(crit, 32)
assert.ok(css.startsWith('linear(0, ') && css.endsWith(', 1)'))
assert.equal(css.split(',').length, 33)
const sw = swiftuiParams({ mass: 1, stiffness: (2 * Math.PI / 0.5) ** 2, damping: 4 * Math.PI })
near(sw.response, 0.5, 1e-9)
near(sw.dampingFraction, 0.5, 1e-9)

// --- moodboard: 4 images on 1000x800, gap 10, band 22 percent ---
const mb = layoutMoodboard({ count: 4, width: 1000, height: 800, gap: 10 })
assert.equal(mb.cols, 2)
assert.equal(mb.rows, 2)
assert.deepEqual(mb.tiles[0], { x: 0, y: 0, w: 495, h: 307 })
assert.deepEqual(mb.tiles[1], { x: 505, y: 0, w: 495, h: 307 })
assert.deepEqual(mb.tiles[2], { x: 0, y: 317, w: 495, h: 307 })
assert.deepEqual(mb.tiles[3], { x: 505, y: 317, w: 495, h: 307 })
assert.deepEqual(mb.palette, { x: 0, y: 624, w: 600, h: 176 })
assert.deepEqual(mb.type, { x: 610, y: 624, w: 390, h: 176 })

// --- brand: clear space, mm to px, colour formats ---
assert.deepEqual(clearSpaceBox({ w: 200, h: 50 }, 1), { w: 300, h: 150 })
assert.deepEqual(clearSpaceBox({ w: 200, h: 50 }, 0.5), { w: 250, h: 100 })
assert.equal(mmToPx(25.4, 96), 96)
assert.equal(mmToPx(25.4, 300), 300)
assert.deepEqual(hexToRgb('#ff8000'), [255, 128, 0])
assert.deepEqual(hexToRgb('#f00'), [255, 0, 0])
assert.equal(hexToRgb('zz'), null)
assert.deepEqual(rgbToCmyk([255, 0, 0]), [0, 100, 100, 0])
assert.deepEqual(rgbToCmyk([0, 0, 0]), [0, 0, 0, 100])
assert.deepEqual(rgbToCmyk([255, 255, 255]), [0, 0, 0, 0])
assert.deepEqual(rgbToCmyk([128, 128, 128]), [0, 0, 0, 50])

assert.deepEqual(wrapText('one two three four', 9), ['one two', 'three', 'four'])
assert.deepEqual(wrapText('', 9), [])

console.log('OK')
