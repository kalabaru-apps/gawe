/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { csvCell, csvText } from '../src/lib/dev/csv.ts'
import { analyzeHar, harToCsv, HAR_SAMPLE } from '../src/lib/dev/har.ts'
import { parseLogLine, parseLogs, filterLogs, logsToCsv } from '../src/lib/dev/logs.ts'
import { parseDdl, toMermaid, toTypeScript, listFks } from '../src/lib/dev/ddl.ts'
import { shellSplit, parseRun, runToCompose, composeToRun, lintDockerfile } from '../src/lib/dev/docker.ts'
import { parseConflicts, hunkCount, resolveSegments, pickLines, merge3 } from '../src/lib/dev/merge.ts'
import { parseEnv, exportMasked, diffEnv, maskValue } from '../src/lib/dev/env.ts'
import { dedupePatterns, mergePatterns, buildGitignore } from '../src/lib/dev/gitignore.ts'
import { licenseText } from '../src/lib/dev/licenses.ts'
import { GITIGNORE_TEMPLATES } from '../src/data/gitignore-templates.ts'

// csv
assert.equal(csvCell('=1+1'), "'=1+1")
assert.equal(csvCell('a,b'), '"a,b"')
assert.equal(csvCell('say "hi"'), '"say ""hi"""')
assert.equal(csvText(['x', 'y'], [[1, 'a']]), 'x,y\n1,a')

// HAR: 3-entry sample, hand computed. Span = max(0+120, 150+300, 400+80) = 480.
const har = analyzeHar(HAR_SAMPLE)
assert.equal(har.rows.length, 3)
assert.equal(har.spanMs, 480)
assert.equal(har.totalBytes, 5120 + 40000 + 200)
near(har.rows[1].left, 31.25)
near(har.rows[1].width, 62.5)
assert.equal(har.firstParty, 'example.com')
assert.deepEqual(har.thirdPartyHosts, ['cdn.example.net'])
assert.ok(har.flags.some((f) => f.index === 0 && f.kind === 'uncompressed'))
assert.ok(har.flags.some((f) => f.index === 0 && f.kind === 'no-cache'))
assert.ok(har.flags.some((f) => f.index === 2 && f.kind === 'client-error'))
assert.ok(!har.flags.some((f) => f.index === 1))
assert.equal(har.slowest[0].index, 1)
assert.ok(harToCsv(har.rows).startsWith('index,method,status'))
assert.throws(() => analyzeHar('{}'), /Not a HAR/)
assert.throws(() => analyzeHar('nope'), /Not valid JSON/)

// logs: textbook lines
const ng = parseLogLine('127.0.0.1 - frank [10/Oct/2000:13:55:36 -0700] "GET /apache_pb.gif?x=1 HTTP/1.0" 200 2326', 1, 2000)
assert.equal(ng.format, 'nginx')
assert.equal(ng.ts, Date.UTC(2000, 9, 10, 20, 55, 36))
assert.equal(ng.path, '/apache_pb.gif')
assert.equal(ng.status, 200)
assert.equal(ng.bytes, 2326)
assert.equal(ng.ip, '127.0.0.1')
const sl = parseLogLine("<34>Oct 11 22:14:15 mymachine su: 'su root' failed for lonvick on /dev/pts/8", 2, 2026)
assert.equal(sl.format, 'syslog')
assert.equal(sl.level, 'crit')
assert.equal(sl.ts, Date.UTC(2026, 9, 11, 22, 14, 15))
assert.equal(sl.message, "su: 'su root' failed for lonvick on /dev/pts/8")
const js = parseLogLine('{"time":"2024-01-01T00:00:00Z","level":"ERROR","msg":"boom","status":500}', 3, 2024)
assert.equal(js.format, 'json')
assert.equal(js.level, 'error')
assert.equal(js.status, 500)
assert.equal(js.ts, Date.UTC(2024, 0, 1))
assert.equal(parseLogLine('not a log', 4, 2024), null)
const rep = parseLogs(['127.0.0.1 - - [10/Oct/2000:13:55:36 -0700] "GET /a HTTP/1.0" 200 1', '127.0.0.1 - - [10/Oct/2000:13:55:50 -0700] "GET /a HTTP/1.0" 503 1', 'junk', ''].join('\n'), 2000)
assert.equal(rep.errors, 1)
assert.equal(rep.timeline.length, 1)
assert.equal(rep.timeline[0].count, 2)
assert.deepEqual(rep.topPaths[0], ['/a', 2])
assert.equal(filterLogs(rep.lines, { status: '5xx', level: '' }).length, 1)
assert.equal(filterLogs(rep.lines, { status: '200', level: '' }).length, 1)
assert.ok(logsToCsv(rep.lines).startsWith('line,format'))

// DDL: 2 tables, one foreign key
const ddl = parseDdl(`
-- schema
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  nickname TEXT
);
CREATE TABLE orders (
  id INT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id),
  total NUMERIC(10, 2),
  PRIMARY KEY (id)
);`)
assert.equal(ddl.tables.length, 2)
const [users, orders] = ddl.tables
assert.equal(users.columns.length, 3)
assert.deepEqual(users.pk, ['id'])
assert.equal(users.columns[1].nullable, false)
assert.equal(users.columns[2].nullable, true)
assert.equal(orders.columns[2].type, 'NUMERIC(10, 2)')
assert.deepEqual(orders.pk, ['id'])
assert.deepEqual(orders.fks, [{ table: 'orders', columns: ['user_id'], refTable: 'users', refColumns: ['id'] }])
assert.deepEqual(listFks(ddl.tables), ['orders.user_id -> users.id'])
assert.ok(toTypeScript(ddl.tables).includes('  total: number | null'))
assert.ok(toTypeScript(ddl.tables).includes('export interface Users {'))
assert.ok(toMermaid(ddl.tables).includes('orders }o--|| users : "user_id"'))

// docker
assert.deepEqual(shellSplit(`docker run -e "A=1 2" 'x y'`), ['docker', 'run', '-e', 'A=1 2', 'x y'])
const dr = runToCompose('docker run -d --name web -p 8080:80 -e "MODE=prod" -v ./data:/data --network appnet --restart unless-stopped nginx:1.27 nginx -g "daemon off;"')
assert.ok(dr.yaml.includes('    image: "nginx:1.27"'))
assert.ok(dr.yaml.includes('      - "8080:80"'))
assert.ok(dr.yaml.includes('    command: ["nginx","-g","daemon off;"]'))
assert.deepEqual(dr.ignored, [])
const back = composeToRun(dr.yaml)
assert.equal(back.command, "docker run --name web -p 8080:80 -e MODE=prod -v ./data:/data --network appnet --restart unless-stopped nginx:1.27 nginx -g 'daemon off;'")
assert.throws(() => parseRun('docker run -p 80:80'), /No image/)
const dock = lintDockerfile(['FROM node:latest', 'ENV API_TOKEN=abc', 'RUN apt-get update && apt-get install -y curl', 'ADD ./app.js /app/app.js'].join('\n'))
const rules = dock.map((h) => h.rule)
for (const r of ['from-latest', 'secret-env', 'apt-recommends', 'apt-lists', 'no-user', 'add-over-copy', 'no-healthcheck']) assert.ok(rules.includes(r), r)
assert.equal(dock.find((h) => h.rule === 'secret-env').level, 'error')
const clean = lintDockerfile(['FROM node:20.11-alpine', 'USER node', 'HEALTHCHECK CMD wget -q -O- http://localhost/ || exit 1', 'COPY . /app', 'RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*'].join('\n'))
assert.deepEqual(clean, [])

// merge
const conf = parseConflicts(['top', '<<<<<<< HEAD', 'ours1', '=======', 'theirs1', '>>>>>>> feature', 'mid', '<<<<<<< HEAD', 'o2', '=======', 't2', '>>>>>>> feature', 'end'].join('\n'))
assert.equal(hunkCount(conf), 2)
assert.equal(resolveSegments(conf, (i, h) => (i === 0 ? pickLines(h, 'ours') : pickLines(h, 'both'))), 'top\nours1\nmid\no2\nt2\nend')
assert.throws(() => parseConflicts('<<<<<<< x\na'), /no >>>>>>>/)
const m1 = merge3('a\nb\nc\nd\ne\nf', 'a\nB\nc\nd\ne\nf', 'a\nb\nc\nd\nE\nf')
assert.equal(m1.text, 'a\nB\nc\nd\nE\nf')
assert.equal(m1.conflicts, 0)
const m2 = merge3('a\nb\nc\nd\ne\nf', 'a\nB\nc\nd\ne\nf', 'a\nX\nc\nd\ne\nf')
assert.equal(m2.conflicts, 1)
assert.ok(m2.text.includes('<<<<<<< ours\nB\n=======\nX\n>>>>>>> theirs'))
assert.equal(merge3('a\nb', 'a\nB', 'a\nB').conflicts, 0)
assert.equal(merge3('a\nc', 'a\nb\nc', 'a\nc\nd').text, 'a\nb\nc\nd')

// env
const env = parseEnv(['# comment', 'export API_URL=https://api.example.com  # inline', 'DB_PASSWORD="p@ss word"', 'EMPTY=', 'MULTI="line1', 'line2"', 'API_URL=dup', 'bad line'].join('\n'))
assert.equal(env.entries[0].value, 'https://api.example.com')
assert.equal(env.entries[1].value, 'p@ss word')
assert.equal(env.entries[3].value, 'line1\nline2')
assert.deepEqual(env.duplicates, ['API_URL'])
assert.deepEqual(env.empty, ['EMPTY'])
assert.equal(env.errors.length, 1)
assert.equal(maskValue('DB_PASSWORD', 'x'), '********')
assert.equal(maskValue('EMPTY', ''), '')
assert.equal(exportMasked(env.entries).split('\n')[1], 'DB_PASSWORD=********')
assert.deepEqual(diffEnv(parseEnv('A=1\nB=2').entries, parseEnv('B=3\nC=4').entries), [
  { key: 'A', status: 'removed' }, { key: 'B', status: 'changed' }, { key: 'C', status: 'added' }])
assert.equal(parseEnv('X=1 # c').entries[0].value, '1')

// gitignore
assert.deepEqual(dedupePatterns(['a', ' b ', 'a', '', '# c', '# c', '!a']), ['a', 'b', '# c', '# c', '!a'])
assert.deepEqual(mergePatterns([['a', 'b'], ['b', 'c']]), ['a', 'b', 'c'])
const gi = buildGitignore([{ label: 'Node', patterns: ['.DS_Store', 'node_modules/'] }, { label: 'macOS', patterns: ['.DS_Store'] }], ['.env'])
assert.equal(gi.split('.DS_Store').length - 1, 1)
assert.ok(gi.includes('# Node\n.DS_Store\nnode_modules/'))
assert.ok(gi.includes('# Project\n.env'))
const vscode = GITIGNORE_TEMPLATES.find((t) => t.id === 'vscode')
assert.ok(vscode.patterns.includes('!.vscode/settings.json'))

// licenses
const mit = licenseText('mit', '2026', 'Kevin')
assert.ok(mit.includes('Copyright (c) 2026 Kevin'))
assert.ok(mit.includes('Permission is hereby granted'))
const apache = licenseText('apache-2.0', '2026', 'Kevin')
assert.ok(apache.includes('Version 2.0, January 2004'))
assert.ok(apache.startsWith('Copyright 2026 Kevin'))
assert.ok(apache.length > 10000)

function near(a, b, eps = 1e-9) { assert.ok(Math.abs(a - b) <= eps, `expected ${b}, got ${a}`) }

console.log('OK')
