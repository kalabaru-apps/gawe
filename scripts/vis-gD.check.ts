/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import { fitView, pinchView, toScreen, toWorld, zoomAt } from '../src/lib/visual/viewport.ts'
import { SAMPLE, autoLayout, borderPoint, docToSvg, parseDoc, routeEdge, serializeDoc, alignNodes, duplicateNodes, makeNode, hitNode, wrapText } from '../src/lib/visual/flowchart.ts'
import { SAMPLE_PLAN, addOpening, addWall, fmtArea, fmtLen, findRooms, hitTest, parseLen, parsePlan, planToSvg, serializePlan, setWallLength, shoelace, snapAngle, wallLength, nearestWall } from '../src/lib/visual/floorplan.ts'
import { project, unproject, boxFaces, sortBoxes, stackZ, snapIsoSegment, snapIsoPoint, snapPerspSegment, shade, docToSvg as isoSvg, SAMPLE as ISO, reorder } from '../src/lib/visual/iso.ts'

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`)

// viewport
{
  const v = { x: 30, y: -10, k: 1.5 }
  const w = toWorld(v, 100, 80)
  const s = toScreen(v, w.x, w.y)
  near(s.x, 100); near(s.y, 80)
  const z = zoomAt(v, 2, 100, 80)
  const w2 = toWorld(z, 100, 80)
  near(w2.x, w.x); near(w2.y, w.y)
  const f = fitView({ x: 0, y: 0, w: 400, h: 200 }, 800, 600, 0, 10)
  near(f.k, 2); near(toScreen(f, 200, 100).x, 400)
  const p = pinchView({ x: 0, y: 0, k: 1 }, [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 0, y: 0 }, { x: 200, y: 0 }])
  near(p.k, 2)
}

// flowchart: auto layout puts children below parents, even when scrambled
{
  const scrambled = { ...SAMPLE, nodes: SAMPLE.nodes.map((n, i) => ({ ...n, x: (i * 37) % 200, y: (5 - i) * 10 })) }
  const L = autoLayout(scrambled)
  const by = new Map(L.nodes.map((n) => [n.id, n]))
  for (const e of L.edges) {
    const a = by.get(e.from); const b = by.get(e.to)
    assert.ok(b.y >= a.y + a.h, `edge ${e.from}->${e.to} not top-down`)
  }
  // cycle does not hang
  const cyc = { nodes: SAMPLE.nodes.slice(0, 3), edges: [{ id: 'a', from: 's', to: 'a', label: '', routing: 'elbow' }, { id: 'b', from: 'a', to: 'd', label: '', routing: 'elbow' }, { id: 'c', from: 'd', to: 's', label: '', routing: 'elbow' }] }
  assert.strictEqual(autoLayout(cyc).nodes.length, 3)
}
// flowchart: connector endpoints on borders
{
  const onBorder = (n, p) => {
    const hw = n.w / 2, hh = n.h / 2, c = { x: n.x + hw, y: n.y + hh }
    if (n.shape === 'decision') return Math.abs(Math.abs(p.x - c.x) / hw + Math.abs(p.y - c.y) / hh - 1) < 1e-6
    const dx = Math.abs(p.x - c.x), dy = Math.abs(p.y - c.y)
    return (Math.abs(dx - hw) < 1e-6 && dy <= hh + 1e-6) || (Math.abs(dy - hh) < 1e-6 && dx <= hw + 1e-6)
  }
  const by = new Map(SAMPLE.nodes.map((n) => [n.id, n]))
  for (const e of SAMPLE.edges) for (const routing of ['elbow', 'straight']) {
    const a = by.get(e.from), b = by.get(e.to)
    const pts = routeEdge(a, b, routing)
    assert.ok(onBorder(a, pts[0]), `${e.id} ${routing} start`)
    assert.ok(onBorder(b, pts[pts.length - 1]), `${e.id} ${routing} end`)
  }
  const bp = borderPoint(by.get('d'), 1000, by.get('d').y + 50)
  assert.ok(onBorder(by.get('d'), bp))
}
// flowchart: JSON round trip, svg, helpers
{
  const back = parseDoc(serializeDoc(SAMPLE))
  assert.deepStrictEqual(back, SAMPLE)
  assert.strictEqual(parseDoc('{not json'), null)
  assert.strictEqual(parseDoc('{"nodes":[{"id":"x","shape":"bogus"}],"edges":[]}'), null)
  const { svg } = docToSvg(SAMPLE)
  assert.ok(svg.startsWith('<svg') && svg.includes('marker-end') && svg.includes('Collect order'))
  const al = alignNodes(SAMPLE, ['p', 'b'], 'top')
  assert.strictEqual(al.nodes.find((n) => n.id === 'p').y, al.nodes.find((n) => n.id === 'b').y)
  const dup = duplicateNodes(SAMPLE, ['p', 'x'])
  assert.strictEqual(dup.doc.nodes.length, SAMPLE.nodes.length + 2)
  assert.strictEqual(dup.doc.edges.length, SAMPLE.edges.length + 1)
  assert.strictEqual(hitNode(SAMPLE, 270, 30).id, 's')
  assert.strictEqual(hitNode(SAMPLE, 195, 215), null) // diamond corner is empty
  assert.ok(wrapText('a very long process description here', 100).length > 1)
  assert.strictEqual(makeNode('process', 100, 100).x % 20, 0)
}

// floor plan
{
  near(shoelace([{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }]), 120000)
  assert.strictEqual(fmtArea(120000, 'metric'), '12.00 m\u00B2')
  assert.strictEqual(fmtArea(929.0304, 'imperial'), '1.0 ft\u00B2')
  assert.strictEqual(fmtLen(350, 'metric'), '3.50 m')
  assert.strictEqual(fmtLen(45, 'metric'), '45 cm')
  assert.strictEqual(fmtLen(320.04, 'imperial'), `10' 6"`)
  near(parseLen('3.5', 'metric'), 350); near(parseLen('350cm', 'metric'), 350); near(parseLen('3,5m', 'metric'), 350)
  near(parseLen(`10'6"`, 'imperial'), 320.04, 0.01); near(parseLen('10', 'imperial'), 304.8); near(parseLen('126in', 'imperial'), 320.04, 0.01)
  assert.ok(Number.isNaN(parseLen('abc', 'metric')))
  // snapping: angle to 15deg, length to grid
  const s = snapAngle({ x: 0, y: 0 }, { x: 103, y: 7 }, 15, 10)
  near(s.pt.x, 100); near(s.pt.y, 0); near(s.angle, 0)
  const s2 = snapAngle({ x: 0, y: 0 }, { x: 70, y: 72 }, 15, 10)
  near(s2.angle, 45); near(s2.length, 100)
  // wall length + setWallLength moves joined walls
  const sq = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }]
  let plan = { walls: [], openings: [], furn: [], labels: [] }
  for (let i = 0; i < 4; i++) plan = addWall(plan, sq[i], sq[(i + 1) % 4])
  near(wallLength(plan.walls[0]), 400)
  let rooms = findRooms(plan.walls)
  assert.strictEqual(rooms.length, 1)
  near(rooms[0].area, 120000)
  // partition wall ending on a wall splits it and makes two rooms
  plan = addWall(plan, { x: 250, y: 0 }, { x: 250, y: 300 })
  assert.strictEqual(plan.walls.length, 7)
  rooms = findRooms(plan.walls)
  assert.strictEqual(rooms.length, 2)
  near(rooms.reduce((a, r) => a + r.area, 0), 120000)
  // open loop: no room
  assert.strictEqual(findRooms(plan.walls.slice(0, 3)).length, 0)
  // exact length
  const first = plan.walls.find((w) => w.id === plan.walls[0].id)
  const p2 = setWallLength(plan, first.id, 250)
  near(wallLength(p2.walls.find((w) => w.id === first.id)), 250)
  // openings follow a wall split
  let q = { ...SAMPLE_PLAN }
  assert.strictEqual(findRooms(q.walls).length, 2)
  q = addOpening({ walls: plan.walls, openings: [], furn: [], labels: [] }, 'door', plan.walls[0], 0.5)
  assert.strictEqual(q.openings.length, 1)
  assert.deepStrictEqual(hitTest(SAMPLE_PLAN, { x: 250, y: 2 }, 6), { kind: 'wall', id: 'r0' })
  assert.strictEqual(hitTest(SAMPLE_PLAN, { x: 90, y: 120 }, 6).kind, 'furn')
  assert.strictEqual(nearestWall(SAMPLE_PLAN, { x: 1000, y: 1000 }, 10), null)
  // round trip
  assert.deepStrictEqual(parsePlan(serializePlan(SAMPLE_PLAN)), SAMPLE_PLAN)
  assert.strictEqual(parsePlan('nope'), null)
  const out = planToSvg(SAMPLE_PLAN, { unit: 'metric', dims: true })
  assert.ok(out.svg.includes('m\u00B2') && out.svg.includes('1 m'))
}

// iso
{
  const c = Math.cos(Math.PI / 6)
  const o = project(0, 0, 0)
  near(o.x, 0); near(o.y, 0)
  const px = project(1, 0, 0); near(px.x, c * 40); near(px.y, 20)
  const py = project(0, 1, 0); near(py.x, -c * 40); near(py.y, 20)
  const pz = project(0, 0, 1); near(pz.x, 0); near(pz.y, -40)
  const g = unproject(project(3, 5, 2).x, project(3, 5, 2).y, 2)
  near(g.x, 3); near(g.y, 5)
  const f = boxFaces({ id: 'u', x: 0, y: 0, z: 0, w: 1, d: 1, h: 1, color: '#fff' })
  assert.strictEqual(f.top.length, 4)
  near(f.top[0].y, -40); near(f.top[2].y, 0 + 40 - 40) // far corner of top
  near(f.top[1].x, c * 40); near(f.left[0].x, -c * 40); near(f.right[0].x, c * 40)
  // painter's order
  const A = { id: 'A', x: 0, y: 0, z: 0, w: 1, d: 1, h: 1, color: '#fff' }
  const B = { id: 'B', x: 1, y: 0, z: 0, w: 1, d: 1, h: 1, color: '#fff' }
  assert.deepStrictEqual(sortBoxes([B, A]).map((b) => b.id), ['A', 'B'])
  const C = { id: 'C', x: 0, y: 0, z: 1, w: 1, d: 1, h: 1, color: '#fff' }
  assert.deepStrictEqual(sortBoxes([C, A]).map((b) => b.id), ['A', 'C'])
  const D = { id: 'D', x: 0, y: 1, z: 0, w: 1, d: 1, h: 1, color: '#fff' }
  assert.deepStrictEqual(sortBoxes([D, A, B]).map((b) => b.id).indexOf('A') < sortBoxes([D, A, B]).map((b) => b.id).indexOf('D'), true)
  near(stackZ([A], { ...C, z: 5 }), 1)
  // pen snapping
  const s0 = { x: 0, y: 0 }
  const e1 = snapIsoSegment(s0, { x: 3, y: -95 }, 30)
  near(e1.x, 0); near(e1.y, -80)
  const e2 = snapIsoSegment(s0, { x: 70, y: 38 }, 30)
  near(e2.x, c * 40 * 2, 0.02); near(e2.y, 40, 0.02)
  const sp = snapIsoPoint({ x: 1, y: 2 }, 30)
  near(sp.x, 0)
  const ps = snapPerspSegment({ x: 0, y: 100 }, { x: 200, y: 40 }, [{ x: 500, y: 0 }])
  near(Math.atan2(ps.y - 100, ps.x) , Math.atan2(-100, 500), 1e-3)
  assert.strictEqual(shade('#808080', 1), '#ffffff')
  assert.strictEqual(shade('#808080', -1), '#000000')
  assert.deepStrictEqual(reorder([{ id: 1 }, { id: 2 }], 1, 'up').map((x) => x.id), [2, 1])
  assert.ok(isoSvg(ISO, true).svg.includes('<polygon'))
  assert.ok(isoSvg({ ...ISO, grid: 'persp' }, true).svg.includes('stroke-dasharray'))
}

console.log('OK')
