/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { normalizeEmotion, emotionPoints, pointsAttr, csvCell, journeyToCsv, journeyToJson, parseJourneyJson, journeySvg, exampleJourney } from '../src/lib/uiux/journey.ts'
import { splitLines, examplePersona, emptyPersona, personaCard, personaToJson, parsePersonaJson } from '../src/lib/uiux/persona.ts'
import { susScore, npsScore, csatPercent, cesAverage, wilsonInterval, timeStats, fittsID, hickRT, parseNumbers } from '../src/lib/uiux/metrics.ts'
import { riceScore, iceScore, sortItems, exampleBacklog, backlogToCsv } from '../src/lib/uiux/prioritize.ts'

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `expected ${b}, got ${a}`)

// ---- journey: emotion scale and curve geometry
assert.equal(normalizeEmotion(5), 2)
assert.equal(normalizeEmotion(-9), -2)
assert.equal(normalizeEmotion(NaN), 0)
assert.equal(normalizeEmotion(1.4), 1)
const pts = emotionPoints([2, 0, -2], 200, 100, 10)
assert.deepEqual(pts.map((p) => p.x), [10, 100, 190])
assert.deepEqual(pts.map((p) => p.y), [10, 50, 90])
assert.equal(emotionPoints([1], 200, 100, 10)[0].x, 100)
assert.equal(pointsAttr(pts), '10,10 100,50 190,90')

// ---- journey: CSV escaping and export
assert.equal(csvCell('a,b'), '"a,b"')
assert.equal(csvCell('say "hi"'), '"say ""hi"""')
assert.equal(csvCell(3), '3')
const ex = exampleJourney()
assert.equal(journeyToCsv(ex).split('\r\n')[0], 'Row,Discover,Compare,Checkout,Delivery,Review')
assert.ok(journeyToCsv(ex).includes('Emotion,0,1,-1,-2,1'))

// ---- journey: JSON round trip and validation
const back = parseJourneyJson(journeyToJson(ex))
assert.equal(back.ok, true)
assert.deepEqual(back.journey, ex)
assert.equal(parseJourneyJson('not json').ok, false)
assert.equal(parseJourneyJson('{"format":"other"}').ok, false)
assert.equal(parseJourneyJson(JSON.stringify({ format: 'gawe-journey', stages: [] })).ok, false)
const short = parseJourneyJson(JSON.stringify({ format: 'gawe-journey', stages: ['A', 'B', 'C'], cells: { actions: ['x'] }, emotions: [9] }))
assert.equal(short.ok, true)
assert.deepEqual(short.journey.cells.actions, ['x', '', ''])
assert.deepEqual(short.journey.emotions, [2, 0, 0])

// ---- journey: SVG export escapes text and carries the curve
const svg = journeySvg({ ...ex, title: '<b>Map</b>' })
assert.ok(svg.startsWith('<svg'))
assert.ok(svg.includes('polyline'))
assert.ok(svg.includes('&lt;b&gt;Map&lt;/b&gt;'))
assert.ok(!svg.includes('<b>'))

// ---- persona
assert.deepEqual(splitLines(' a \n\n b \r\n'), ['a', 'b'])
assert.ok(personaCard(examplePersona(), 'en').disclaimer.includes('Fictional'))
assert.ok(personaCard(examplePersona(), 'id').disclaimer.includes('fiktif'))
assert.equal(personaCard(emptyPersona(), 'en').sections.length, 0)
assert.deepEqual(parsePersonaJson(personaToJson(examplePersona())).persona, examplePersona())
assert.equal(parsePersonaJson('[]').ok, false)
assert.equal(parsePersonaJson('{"format":"gawe-persona"}').ok, true)
const sloppy = parsePersonaJson('{"format":"gawe-persona","name":5,"goals":["x",3]}')
assert.equal(sloppy.persona.name, '')
assert.deepEqual(sloppy.persona.goals, ['x'])

// ---- metrics
assert.equal(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]).score, 50)
assert.equal(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]).score, 100)
assert.equal(susScore([3, 3, 3]), null)
assert.equal(susScore([6, 3, 3, 3, 3, 3, 3, 3, 3, 3]), null)
assert.equal(npsScore(5, 3, 2), 30)
assert.equal(npsScore(0, 0, 0), null)
assert.equal(csatPercent(8, 10), 80)
assert.equal(cesAverage([2, 4, 6]), 4)
const w0 = wilsonInterval(0, 10)
near(w0.low, 0, 1e-12)
near(w0.high, 0.2775, 1e-3)
const w5 = wilsonInterval(5, 10)
near(w5.low + w5.high, 1, 1e-12)
near(w5.low, 0.2366, 1e-3)
assert.equal(wilsonInterval(11, 10), null)
assert.deepEqual(timeStats([1, 3, 2, 4]), { mean: 2.5, median: 2.5 })
assert.equal(timeStats([5, 1, 3]).median, 3)
assert.equal(fittsID(300, 100), 2)
near(hickRT(0.2, 0.15, 7), 0.65, 1e-12)
assert.equal(hickRT(0.2, 0.15, -1), null)
assert.deepEqual(parseNumbers('5, 6 2;x;3'), [5, 6, 2, 3])

// ---- prioritisation
assert.equal(riceScore({ reach: 1000, impact: 2, confidence: 0.5, effort: 4 }), 250)
assert.equal(riceScore({ reach: 1000, impact: 2, confidence: 0.5, effort: 0 }), null)
assert.equal(riceScore({ reach: 1, impact: 1, confidence: 1.5, effort: 1 }), null)
assert.equal(iceScore({ impact: 2, confidence: 0.5, ease: 6 }), 6)
const sorted = sortItems(exampleBacklog(), 'rice').map((i) => i.id)
assert.deepEqual(sorted, ['b1', 'b3', 'b2', 'b4'])
const broken = [{ ...exampleBacklog()[0], id: 'z', effort: 0 }, ...exampleBacklog()]
assert.equal(sortItems(broken, 'rice').at(-1).id, 'z')
assert.equal(sortItems(exampleBacklog(), 'name')[0].name, 'Dark mode')
const csvLines = backlogToCsv(exampleBacklog()).split('\r\n')
assert.equal(csvLines[0], 'name,reach,impact,confidence,effort,ease,rice,ice,moscow,kano')
assert.equal(csvLines[1], 'Guest checkout,1000,2,0.5,4,6,250,6,Must,Must-be (basic)')

console.log('OK')
