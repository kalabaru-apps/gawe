/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, makeZip, uniqueNames } from '../src/lib/zip.ts'

assert.strictEqual(crc32(new TextEncoder().encode('123456789')), 0xcbf43926)
assert.deepStrictEqual(uniqueNames(['a.png', 'A.png', 'b', 'b']), ['a.png', 'A-2.png', 'b', 'b-2'])

const big = new Uint8Array(100000).map((_, i) => (i * 7) % 251)
const zip = makeZip([
  { name: 'hello.txt', data: new TextEncoder().encode('héllo') },
  { name: 'dir/big.bin', data: big },
])
const dir = mkdtempSync(join(tmpdir(), 'zipchk-'))
writeFileSync(join(dir, 't.zip'), zip)
// system tar (bsdtar on Windows 10+, Linux/macOS) can list and extract zip
execFileSync(process.platform === 'win32' ? 'C:/Windows/System32/tar.exe' : 'tar', ['-xf', 't.zip'], { cwd: dir })
assert.strictEqual(readFileSync(join(dir, 'hello.txt'), 'utf8'), 'héllo')
assert.deepStrictEqual(new Uint8Array(readFileSync(join(dir, 'dir/big.bin'))), big)
console.log('OK')
