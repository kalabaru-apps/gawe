/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { mulberry32, turns, curvePoints, pointCount, stepsPerTurn, spiroSvg, randomConfig, tileOffsets, DEFAULT_CONFIG, PRESETS, layoutPolylines } from '../src/lib/visual/spiro.ts'
import { voronoiCells, area, delaunay, lloyd, randomSites } from '../src/lib/visual/voronoi.ts'
import { parseRules, expand, turtle, countDraw, fitView } from '../src/lib/visual/lsystem.ts'
import { transforms, applyXf, strokesToSvg, sampleStrokes } from '../src/lib/visual/mandala.ts'

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} !~ ${b}`)

// spiro
assert.equal(turns(5, 3), 3); assert.equal(turns(96, 35), 35); assert.equal(turns(8, 4), 1)
const L = { kind: 'hypo', R: 5, r: 3, d: 3, scale: 1, rot: 0, color: '#fff', width: 1, opacity: 1 }
const c = curvePoints(L)
assert.equal(c.length / 2, pointCount(L)); assert.equal(pointCount(L), 3 * stepsPerTurn(L) + 1)
near(c[0], c[c.length - 2]); near(c[1], c[c.length - 1])
const one = curvePoints({ ...L }, 0)
const per = stepsPerTurn(L); const k = per // after one turn (1/3 of the points) curve is not closed
assert.ok(Math.hypot(one[k * 2] - one[0], one[k * 2 + 1] - one[1]) > 0.1)
const e = curvePoints({ ...L, kind: 'epi' }); near(e[0], e[e.length - 2]); near(e[1], e[e.length - 1])
assert.ok(Math.max(...c.map(Math.abs)) <= 1 + 1e-9)
const svg = spiroSvg(DEFAULT_CONFIG)
assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>') && svg.includes('<path'))
assert.equal((svg.match(/<path/g) || []).length, DEFAULT_CONFIG.layers.length)
assert.equal((spiroSvg({ ...DEFAULT_CONFIG, mode: 'guilloche' }).match(/<path/g) || []).length, DEFAULT_CONFIG.layers.length * 2)
const tsvg = spiroSvg({ ...DEFAULT_CONFIG, tile: true }); assert.equal((tsvg.match(/<use/g) || []).length, 9)
assert.equal(new Set(tileOffsets(10).map(String)).size, 9)
assert.equal(JSON.stringify(randomConfig(42)), JSON.stringify(randomConfig(42))); assert.notEqual(JSON.stringify(randomConfig(42)), JSON.stringify(randomConfig(43)))
assert.equal(spiroSvg(PRESETS[2].cfg), spiroSvg(PRESETS[2].cfg))
for (const p of layoutPolylines(DEFAULT_CONFIG, 1000)) assert.ok(p.pts.every(Number.isFinite))
const r1 = mulberry32(7), r2 = mulberry32(7); assert.equal(r1(), r2())

// voronoi
const B = { w: 100, h: 100 }
const two = voronoiCells([{ x: 25, y: 50 }, { x: 75, y: 50 }], B)
near(area(two[0]), 5000); near(area(two[1]), 5000); assert.ok(two[0].every((p) => p.x <= 50 + 1e-9)); assert.ok(two[1].every((p) => p.x >= 50 - 1e-9))
const sites = randomSites(60, 3, B)
near(voronoiCells(sites, B).reduce((s, p) => s + area(p), 0), 10000, 1e-4)
assert.equal(delaunay([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]).length, 2)
const dt = delaunay(sites); assert.ok(dt.length >= 60 && dt.length <= 2 * 60)
const rel = lloyd(sites, B, 3); assert.ok(rel.every((p) => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100))
assert.equal(JSON.stringify(randomSites(10, 5, B)), JSON.stringify(randomSites(10, 5, B)))

// lsystem
const { rules, errors } = parseRules('F=FF\nX=F[+X]')
assert.equal(errors.length, 0)
assert.equal(expand('F', rules, 3).str.length, 8); assert.equal(countDraw(expand('F', rules, 3).str), 8)
const cap = expand('F', rules, 30, 1, 1000); assert.ok(cap.capped && countDraw(cap.str) <= 1000)
const sq = turtle('F+F+F+F', 90)
assert.equal(sq.count, 4); near(sq.bbox.maxX - sq.bbox.minX, 1); near(sq.bbox.maxY - sq.bbox.minY, 1)
const koch = expand('F++F++F', parseRules('F=F-F++F-F').rules, 2); assert.equal(countDraw(koch.str), 48)
const sto = parseRules('F=0.5:F[+F]F\nF=0.5:F[-F]F').rules
assert.equal(expand('F', sto, 4, 9).str, expand('F', sto, 4, 9).str); assert.notEqual(expand('F', sto, 4, 9).str, expand('F', sto, 4, 10).str)
assert.equal(turtle('F[+F]F', 30).count, 3)
assert.equal(turtle('F[+F]F', 30, { amp: 0, t: 1 }).segs.join(), turtle('F[+F]F', 30).segs.join())
const v = fitView(sq.bbox, 200, 100); assert.ok(v.s > 0 && Number.isFinite(v.ox))

// mandala
const xfs = transforms({ n: 6, reflect: false }); assert.equal(xfs.length, 6)
assert.equal(transforms({ n: 6, reflect: true }).length, 12)
const pts = [10, 0, 30, 20, -5, 7]
for (const x of transforms({ n: 5, reflect: true })) {
  const q = applyXf(pts, x)
  for (let i = 0; i < pts.length; i += 2) near(Math.hypot(q[i], q[i + 1]), Math.hypot(pts[i], pts[i + 1]))
}
near(applyXf([1, 0], xfs[3])[0], -1)
const ss = sampleStrokes(1)
assert.equal((strokesToSvg(ss, { n: 8, reflect: false }, 1000, '#000', false).match(/<path/g) || []).length, 8 * ss.length)
assert.equal((strokesToSvg(ss, { n: 8, reflect: true }, 1000, '#000', true).match(/<path/g) || []).length, 16 * ss.length)

console.log('OK')
