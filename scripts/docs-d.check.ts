/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { splitSlides, extractNotes, slideAtLine } from '../src/lib/docs/slides.ts'
import { sheetLayout, buildVCard, vEsc } from '../src/lib/docs/bizcard.ts'
import { parseIcs, unfold, unescapeText, expandEvent, expandAll, monthGrid, weekDays, parseIcsDate } from '../src/lib/docs/ics.ts'

// ---- slides
assert.equal(splitSlides('a\n---\nb\n---\nc').length, 3)
assert.equal(splitSlides('a\n---\nb\n---\n').length, 2, 'trailing --- dropped')
assert.equal(splitSlides('a\n---\n\n---\nc').length, 3, 'empty middle slide kept')
assert.equal(splitSlides('a\r\n---\r\nb').length, 2, 'CRLF')
assert.equal(splitSlides('').length, 1)
const fenced = splitSlides('a\n```md\n---\nx\n```\n---\nb')
assert.equal(fenced.length, 2, 'fence with ---')
assert.ok(fenced[0].body.includes('---'))
assert.equal(splitSlides('~~~\n---\n~~~\n---\nb').length, 2, 'tilde fence')
const fm = splitSlides('---\ntitle: x\n---\n# One\n---\n# Two')
assert.equal(fm.length, 2, 'front matter ignored')
assert.equal(fm[0].body, '# One')
assert.equal(fm[0].startLine, 3)
assert.equal(slideAtLine(fm, 2), 0)
assert.equal(slideAtLine(fm, 5), 1)
const n1 = extractNotes('# T\nNote: say hi\nbody')
assert.equal(n1.notes, 'say hi')
assert.equal(n1.body, '# T\nbody')
const n2 = extractNotes('# T\n<!-- notes: remember\nthis -->\nbody')
assert.equal(n2.notes, 'remember\nthis')
assert.equal(n2.body, '# T\n\nbody'.replace('\n\n', '\n\n'))
assert.equal(extractNotes('```\nNote: code\n```').notes, '', 'Note in fence kept')

// ---- bizcard
const us = sheetLayout('Letter', 'us', 10, 0)
assert.equal(us.cols, 2); assert.equal(us.rows, 5); assert.equal(us.cells.length, 10)
assert.equal(us.cells[0].x, 19.05); assert.equal(us.cells[0].backCol, 1)
assert.equal(us.cells[0].backX, us.cells[1].x)
assert.equal(us.cells[1].backX, us.cells[0].x)
assert.ok(Math.abs(us.cells[0].y - 12.7) < 0.01)
const eu = sheetLayout('A4', 'eu', 10, 0)
assert.equal(eu.cols, 2); assert.equal(eu.rows, 5); assert.equal(eu.cells[0].x, 20); assert.equal(eu.cells[1].x, 105)
assert.equal(eu.cells[0].y, 11); assert.equal(eu.cells[2].y, 66)
assert.equal(us.marks.length, 18, 'US Letter: 3 vertical + 6 horizontal cut lines, 2 ticks each')
assert.ok(eu.marks.length > 0)
for (const m of eu.marks) assert.ok(m.x1 >= 0 && m.x2 <= 210 && m.y1 >= 0 && m.y2 <= 297)
assert.equal(sheetLayout('Letter', 'badge', 6, 0).cells.length, 6)
assert.equal(vEsc('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne')
const v = buildVCard({ name: 'Ana Maria Putri', title: 'CEO, Co', company: 'A;B', phone: '+62 1', email: 'a@b.c', website: 'https://x.y', address: 'Jl. A, B\nC' })
assert.ok(v.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\nN:Putri;Ana Maria;;;\r\nFN:Ana Maria Putri\r\nORG:A\\;B\r\nTITLE:CEO\\, Co\r\n'))
assert.ok(v.endsWith('END:VCARD\r\n'))
assert.ok(v.includes('ADR;TYPE=WORK:;;Jl. A\\, B\\nC;;;;'))
assert.ok(!/[^\r]\n/.test(v), 'only CRLF')
assert.equal(v.indexOf('TEL') < v.indexOf('EMAIL') && v.indexOf('EMAIL') < v.indexOf('URL') && v.indexOf('URL') < v.indexOf('ADR'), true)

// ---- ics
assert.deepEqual(unfold('SUMMARY:ab\r\n cd\r\n\tef\r\nX:1'), ['SUMMARY:abcdef', 'X:1'])
assert.equal(unescapeText('a\\nb\\, c\\; d\\\\e'), 'a\nb, c; d\\e')
const ics = (body) => `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:u1\r\n${body}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`
const one = parseIcs(ics('SUMMARY:Lunch\\, team\r\nDTSTART:20260105T120000\r\nDTEND:20260105T130000\r\nLOCATION:Room 1'))
assert.equal(one.events.length, 1)
assert.equal(one.events[0].summary, 'Lunch, team')
assert.equal(one.events[0].allDay, false)
assert.equal(one.events[0].start.getHours(), 12)
const allday = parseIcs(ics('SUMMARY:Holiday\r\nDTSTART;VALUE=DATE:20260101\r\nDTEND;VALUE=DATE:20260103'))
assert.equal(allday.events[0].allDay, true)
const occ = expandEvent(allday.events[0], new Date(2026, 0, 1), new Date(2026, 1, 1))
assert.equal(occ.length, 1); assert.equal(occ[0].end.getDate(), 3)
const utc = parseIcs(ics('SUMMARY:U\r\nDTSTART:20260105T120000Z'))
assert.equal(utc.events[0].start.getTime(), Date.UTC(2026, 0, 5, 12))
assert.equal(parseIcsDate('20260105T120000').date.getHours(), 12)
const tz = parseIcs(ics('SUMMARY:T\r\nDTSTART;TZID=Asia/Jakarta:20260105T090000'))
assert.equal(tz.events[0].start.getHours(), 9)
// weekly BYDAY + COUNT: Mon 2026-01-05, MO,WE,FR, 5 total => 5,7,9,12,14
const wk = parseIcs(ics('SUMMARY:W\r\nDTSTART:20260105T090000\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=5'))
const wo = expandEvent(wk.events[0], new Date(2026, 0, 1), new Date(2027, 0, 1))
assert.deepEqual(wo.map((o) => o.start.getDate()), [5, 7, 9, 12, 14])
// interval 2 weeks
const w2 = parseIcs(ics('SUMMARY:W\r\nDTSTART:20260105T090000\r\nRRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3'))
assert.deepEqual(expandEvent(w2.events[0], new Date(2026, 0, 1), new Date(2027, 0, 1)).map((o) => o.start.getDate()), [5, 19, 2])
// monthly BYMONTHDAY, skipping Feb 30, plus -1 last day
const mo = parseIcs(ics('SUMMARY:M\r\nDTSTART:20260130T100000\r\nRRULE:FREQ=MONTHLY;BYMONTHDAY=30;COUNT=3'))
assert.deepEqual(expandEvent(mo.events[0], new Date(2026, 0, 1), new Date(2027, 0, 1)).map((o) => o.start.getMonth()), [0, 2, 3])
const last = parseIcs(ics('SUMMARY:L\r\nDTSTART:20260131T100000\r\nRRULE:FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=2'))
assert.deepEqual(expandEvent(last.events[0], new Date(2026, 0, 1), new Date(2027, 0, 1)).map((o) => o.start.getDate()), [31, 28])
// EXDATE removal + UNTIL boundary
const ex = parseIcs(ics('SUMMARY:D\r\nDTSTART:20260101T080000\r\nRRULE:FREQ=DAILY;UNTIL=20260105T080000\r\nEXDATE:20260103T080000'))
assert.deepEqual(expandEvent(ex.events[0], new Date(2026, 0, 1), new Date(2026, 2, 1)).map((o) => o.start.getDate()), [1, 2, 4, 5])
// yearly
const yr = parseIcs(ics('SUMMARY:Y\r\nDTSTART;VALUE=DATE:20240229\r\nRRULE:FREQ=YEARLY;COUNT=3'))
assert.deepEqual(expandEvent(yr.events[0], new Date(2024, 0, 1), new Date(2040, 0, 1)).map((o) => o.start.getFullYear()), [2024, 2028, 2032])
// unsupported
const un = parseIcs(ics('SUMMARY:Odd\r\nDTSTART:20260101T080000\r\nRRULE:FREQ=MONTHLY;BYDAY=2MO'))
assert.deepEqual(un.unsupported, ['Odd'])
assert.equal(expandAll(un.events, new Date(2026, 0, 1), new Date(2027, 0, 1)).length, 0)
// range filter
assert.equal(expandEvent(one.events[0], new Date(2026, 1, 1), new Date(2026, 2, 1)).length, 0)
// grids
const mon = monthGrid(2026, 0, 'mon') // 1 Jan 2026 is Thursday
assert.equal(mon.length, 6); assert.equal(mon[0].length, 7)
assert.equal(mon[0][0].date.getDate(), 29); assert.equal(mon[0][3].date.getDate(), 1); assert.equal(mon[0][3].inMonth, true)
const sun = monthGrid(2026, 0, 'sun')
assert.equal(sun[0][0].date.getDate(), 28); assert.equal(sun[0][4].date.getDate(), 1)
assert.equal(weekDays(new Date(2026, 0, 7), 'mon')[0].getDate(), 5)
assert.equal(weekDays(new Date(2026, 0, 7), 'sun')[0].getDate(), 4)

console.log('OK')
