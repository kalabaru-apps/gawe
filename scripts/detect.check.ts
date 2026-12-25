/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { detect } from '../src/lib/detect.ts'

const first = (s) => detect(s)[0]?.toolId
assert.equal(first('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2ln'), 'jwt-decoder')
assert.equal(first('{"a": [1, 2]}'), 'json-formatter')
assert.equal(first('[1, 2'), undefined)
assert.equal(first('123e4567-e89b-12d3-a456-426614174000'), 'uuid-ulid')
assert.equal(first('1798165068'), 'timestamp-converter')
assert.equal(first('https://example.com/a?b=1'), 'url-html-encode')
assert.equal(first('#6366F1'), 'color-converter')
assert.equal(first('192.168.1.0/24'), 'subnet-calculator')
assert.equal(first('*/5 * * * *'), 'cron-builder')
assert.equal(first('SELECT id, name FROM users WHERE id = 1'), 'sql-formatter')
assert.equal(first('name,age\nAna,31\nBudi,27'), 'csv-editor')
assert.equal(first('SGVsbG8gV29ybGQhIFRoaXMgaXMgYSB0ZXN0'), 'base64')
assert.equal(detect('hello there, this is ordinary prose.').length, 0)
assert.equal(detect('   ').length, 0)
console.log('OK')
