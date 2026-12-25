/* eslint-disable @typescript-eslint/no-explicit-any -- OpenAPI documents are untyped JSON; the code walks them by key. */
// OpenAPI 3 inspector: parse JSON or YAML, list operations, resolve local $ref, basic checks, TypeScript types. Pure; no DOM.
import { load as yamlLoad } from 'js-yaml'

export type Doc = Record<string, any>
export const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'] as const

export function parseSpec(text: string): Doc {
  const t = text.trim()
  if (!t) throw new Error('Paste an OpenAPI document (JSON or YAML) first.')
  let doc: unknown
  try {
    doc = t.startsWith('{') ? JSON.parse(t) : yamlLoad(t)
  } catch (e) {
    throw new Error(`Could not parse: ${(e as Error).message.split('\n')[0]}`)
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('The document must be an object with openapi, info and paths.')
  return doc as Doc
}

/** Resolve a local "#/a/b" reference. External references are reported, not fetched. */
export function resolveRef(doc: Doc, ref: string): { ok: true; value: any } | { ok: false; error: string } {
  if (!ref.startsWith('#/')) return { ok: false, error: `External reference ${ref} is not resolved here.` }
  let cur: any = doc
  for (const raw of ref.slice(2).split('/')) {
    const tok = raw.replace(/~1/g, '/').replace(/~0/g, '~')
    if (cur == null || typeof cur !== 'object' || !(tok in cur)) return { ok: false, error: `${ref} does not exist.` }
    cur = cur[tok]
  }
  return { ok: true, value: cur }
}

export interface OpRow {
  method: string
  path: string
  operationId?: string
  summary?: string
  tags: string[]
  responses: string[]
  params: number
}

export function listOperations(doc: Doc): OpRow[] {
  const rows: OpRow[] = []
  for (const [path, item] of Object.entries<any>(doc.paths ?? {})) {
    for (const m of METHODS) {
      const op = item?.[m]
      if (!op || typeof op !== 'object') continue
      rows.push({
        method: m.toUpperCase(),
        path,
        operationId: op.operationId,
        summary: op.summary,
        tags: Array.isArray(op.tags) ? op.tags.map(String) : [],
        responses: Object.keys(op.responses ?? {}),
        params: Array.isArray(op.parameters) ? op.parameters.length : 0,
      })
    }
  }
  return rows
}

export interface Problem { level: 'error' | 'warn'; where: string; message: string }

export function checkDoc(doc: Doc): Problem[] {
  const out: Problem[] = []
  if (!doc.openapi) out.push({ level: 'error', where: 'root', message: 'Missing "openapi" version field.' })
  else if (!String(doc.openapi).startsWith('3.')) out.push({ level: 'warn', where: 'root', message: `This tool reads OpenAPI 3.x; found ${doc.openapi}.` })
  if (!doc.info?.title) out.push({ level: 'warn', where: 'info', message: 'Missing info.title.' })
  if (!doc.info?.version) out.push({ level: 'warn', where: 'info', message: 'Missing info.version.' })
  const seenIds = new Map<string, string>()
  for (const r of listOperations(doc)) {
    const where = `${r.method} ${r.path}`
    if (!r.operationId) out.push({ level: 'warn', where, message: 'Missing operationId (client generators need it).' })
    else {
      const prev = seenIds.get(r.operationId)
      if (prev) out.push({ level: 'error', where, message: `operationId "${r.operationId}" is also used by ${prev}.` })
      else seenIds.set(r.operationId, where)
    }
    if (r.responses.length === 0) out.push({ level: 'error', where, message: 'No responses defined.' })
  }
  const refs = new Set<string>()
  collectRefs(doc, refs)
  for (const ref of refs) {
    const res = resolveRef(doc, ref)
    if (!res.ok) out.push({ level: 'error', where: '$ref', message: res.error })
  }
  return out
}

function collectRefs(node: unknown, acc: Set<string>) {
  if (Array.isArray(node)) node.forEach((n) => collectRefs(n, acc))
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (k === '$ref' && typeof v === 'string') acc.add(v)
      else collectRefs(v, acc)
    }
  }
}

const TS_ID = /^[A-Za-z_$][\w$]*$/

/** Schema name as a TypeScript identifier: "Pet-List v2" -> "PetListV2". */
export function tsName(name: string): string {
  const s = name.split(/[^A-Za-z0-9_$]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('')
  return !s ? 'Schema' : /^[0-9]/.test(s) ? `S${s}` : s
}

function refName(ref: string): string {
  return tsName(ref.split('/').pop()!.replace(/~1/g, '/').replace(/~0/g, '~'))
}

function tsType(s: any, depth: number): string {
  if (!s || typeof s !== 'object') return 'unknown'
  if (depth > 12) return 'unknown'
  if (typeof s.$ref === 'string') return refName(s.$ref)
  let t: string
  if (Array.isArray(s.allOf) && s.allOf.length) t = s.allOf.map((x: any) => tsType(x, depth + 1)).join(' & ')
  else if (Array.isArray(s.oneOf) || Array.isArray(s.anyOf)) t = (s.oneOf ?? s.anyOf).map((x: any) => tsType(x, depth + 1)).join(' | ')
  else if (Array.isArray(s.enum)) t = s.enum.map((v: unknown) => JSON.stringify(v)).join(' | ')
  else if (s.type === 'string') t = 'string'
  else if (s.type === 'integer' || s.type === 'number') t = 'number'
  else if (s.type === 'boolean') t = 'boolean'
  else if (s.type === 'array' || s.items) t = `${wrap(tsType(s.items ?? {}, depth + 1))}[]`
  else if (s.type === 'object' || s.properties || s.additionalProperties) t = objType(s, depth)
  else t = 'unknown'
  if (s.nullable === true) t = `${t} | null`
  return t
}

const wrap = (t: string) => (/[|&]/.test(t) ? `(${t})` : t)

function objType(s: any, depth: number): string {
  const props = Object.entries<any>(s.properties ?? {})
  const req = new Set<string>(Array.isArray(s.required) ? s.required : [])
  const lines = props.map(([k, v]) => `  ${TS_ID.test(k) ? k : JSON.stringify(k)}${req.has(k) ? '' : '?'}: ${tsType(v, depth + 1)};`)
  if (s.additionalProperties && typeof s.additionalProperties === 'object') lines.push(`  [key: string]: ${tsType(s.additionalProperties, depth + 1)};`)
  else if (s.additionalProperties === true && lines.length === 0) return 'Record<string, unknown>'
  return lines.length ? `{\n${lines.join('\n')}\n}` : 'Record<string, never>'
}

/** TypeScript declarations for components.schemas. */
export function toTypeScript(doc: Doc): string {
  const schemas: Record<string, any> = doc.components?.schemas ?? {}
  const parts: string[] = []
  for (const [name, s] of Object.entries(schemas)) {
    const n = tsName(name)
    const isObject = s && typeof s === 'object' && !s.$ref && (s.type === 'object' || s.properties) && !s.allOf && !s.oneOf && !s.anyOf
    if (isObject) parts.push(`export interface ${n} ${objType(s, 0)}`)
    else parts.push(`export type ${n} = ${tsType(s, 0)};`)
  }
  return parts.length ? parts.join('\n\n') + '\n' : '// No components.schemas in this document.\n'
}

export const SAMPLE_OPENAPI = `openapi: 3.0.3
info:
  title: Pet Store
  version: 1.0.0
paths:
  /pets:
    get:
      operationId: listPets
      summary: List all pets
      responses:
        '200':
          description: A list of pets
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Pet'
    post:
      summary: Add a pet
      responses:
        '201':
          description: Created
components:
  schemas:
    Pet:
      type: object
      required: [id, name]
      properties:
        id:
          type: integer
        name:
          type: string
        tag:
          type: string
          nullable: true
        status:
          type: string
          enum: [available, sold]
`
