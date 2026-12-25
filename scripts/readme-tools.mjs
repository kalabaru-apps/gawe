// Regenerates the tool tables in README.md from src/config/tools.ts.
// Run after changing the catalog: node scripts/readme-tools.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const src = readFileSync(new URL('../src/config/tools.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const catBlock = src.slice(src.indexOf('export const CATEGORIES'), src.indexOf('\n]\n', src.indexOf('export const CATEGORIES')))
const categories = [...catBlock.matchAll(/id: '([^']+)',\n\s+label: '([^']+)'/g)].map((m) => ({ id: m[1], label: m[2] }))
const tools = [...src.matchAll(/\{\n    id: '([^']+)',\n    name: '((?:[^'\\]|\\.)*)',\n    category: '([^']+)',\n(?:    shelf: '([^']*)',\n)?    description: '((?:[^'\\]|\\.)*)'/g)]
  .map((m) => ({ id: m[1], name: m[2].replace(/\\'/g, "'"), category: m[3], shelf: m[4] ?? '', description: m[5].replace(/\\'/g, "'") }))

const readmePath = new URL('../README.md', import.meta.url)
let readme = readFileSync(readmePath, 'utf8')
const nl = readme.includes('\r\n') ? '\r\n' : '\n'
readme = readme.replace(/\r\n/g, '\n')

const start = readme.indexOf('\n### ')
const end = readme.indexOf('\n## Tech stack')
if (start < 0 || end < 0) throw new Error('README anchors not found')

const sections = categories.filter((c) => tools.some((t) => t.category === c.id)).map((c) => {
  const rows = tools.filter((t) => t.category === c.id)
  const lines = [`### ${c.label}`, '']
  const shelves = [...new Set(rows.map((t) => t.shelf || 'More'))]
  for (const shelf of shelves) {
    const list = rows.filter((t) => (t.shelf || 'More') === shelf)
    if (shelves.length > 1) lines.push(`**${shelf}**`, '')
    lines.push('| Tool | Description |', '| --- | --- |', ...list.map((t) => `| ${t.name} | ${t.description} |`), '')
  }
  return lines.join('\n')
}).join('\n')

readme = readme.slice(0, start) + '\n' + sections + readme.slice(end)
readme = readme.replace(/\b\d+ tools in \d+ categories\b/, `${tools.length} tools in ${categories.length} categories`)
readme = readme.replace(/\b\d+ browser tools\b/, `${tools.length} browser tools`)
writeFileSync(readmePath, readme.replace(/\n/g, nl))
console.log(`README: ${tools.length} tools in ${categories.length} categories`)
