/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { splitTarget, isSplitPath } from '../src/lib/split-nav.ts'

const tools = [
  { id: 'json-formatter', category: 'developer', slug: 'json-formatter' },
  { id: 'text-diff', category: 'developer', slug: 'text-diff' },
  { id: 'qr-code', category: 'network', slug: 'qr-code' },
]
assert.equal(splitTarget('/tools/network/qr-code', '', tools), '/split?a=qr-code&b=text-diff')
// the left pane tool is never paired with itself
assert.equal(splitTarget('/tools/developer/text-diff', '', tools), '/split?a=text-diff&b=json-formatter')
// from home or an unknown page: plain split view
assert.equal(splitTarget('/', '', tools), '/split')
assert.equal(splitTarget('/tools/network/nope', '', tools), '/split')
// switching off returns to the left pane tool, or home
assert.equal(splitTarget('/split', '?a=qr-code&b=text-diff', tools), '/tools/network/qr-code')
assert.equal(splitTarget('/split', '', tools), '/')
assert.equal(splitTarget('/split', '?a=unknown', tools), '/')
assert.equal(isSplitPath('/split'), true)
assert.equal(isSplitPath('/splitter'), false)
assert.equal(isSplitPath('/tools/x/y'), false)
console.log('OK')
