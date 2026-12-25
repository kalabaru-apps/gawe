'use client'

/** GraphQL formatter, minifier, validator and a small query builder from SDL. Everything stays in this tab. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Section, Btn, CopyBtn, Notice, Seg, TextArea, TextInput, Field, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { format, minify, validate, parseSdl, fieldTree, generateQuery, defaultOpName, type FieldNode } from '@/lib/dev/graphql'

const EX_QUERY = `query Feed($first: Int = 10, $after: String) { viewer { id login } feed(first: $first, after: $after, filter: {tags: ["news","tech"], draft: false}) { edges { node { id title author { name } ... on Video { duration } } } pageInfo { hasNextPage endCursor } } }`
const EX_MUT = `mutation CreatePost($input: PostInput!) { createPost(input: $input) { id title } }`
const EX_SDL = `type Query {
  user(id: ID!): User
  users(first: Int = 10): [User!]!
}

type User {
  id: ID!
  name: String
  email: String
  posts(first: Int): [Post!]!
}

type Post {
  id: ID!
  title: String!
  body: String
  author: User
}

type Mutation {
  createPost(title: String!, body: String): Post
}`

function Tree({ nodes, selected, onToggle }: { nodes: FieldNode[]; selected: Set<string>; onToggle: (path: string, on: boolean) => void }) {
  return (
    <ul className="flex flex-col gap-0.5 pl-0">
      {nodes.map((n) => (
        <li key={n.path}>
          <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-d-ink">
            <input type="checkbox" className="size-4 accent-[var(--d-accent)]" checked={selected.has(n.path)} onChange={(e) => onToggle(n.path, e.target.checked)} />
            <span className="font-mono text-[13px]">{n.name}</span>
            <span className="font-mono text-xs text-d-muted">{n.args.length ? `(${n.args.map((a) => a.name + (a.type.endsWith('!') ? '!' : '')).join(', ')}) ` : ''}: {n.type}</span>
          </label>
          {n.children.length > 0 && selected.has(n.path) && (
            <div className="ml-5 border-l border-d-border pl-3"><Tree nodes={n.children} selected={selected} onToggle={onToggle} /></div>
          )}
        </li>
      ))}
    </ul>
  )
}

export default function GraphqlTools() {
  const tx = useInlineText()
  const [tab, setTab] = useState<'format' | 'build'>('format')
  const [src, setSrc] = useState(EX_QUERY)
  const [mode, setMode] = useState<'pretty' | 'min'>('pretty')
  const [sdl, setSdl] = useState(EX_SDL)
  const [op, setOp] = useState<'query' | 'mutation' | 'subscription'>('query')
  const [sel, setSel] = useState<Set<string>>(new Set(['user', 'user.name', 'user.posts', 'user.posts.title']))
  const [opName, setOpName] = useState('')
  const [nameEdited, setNameEdited] = useState(false)

  const errors = useMemo(() => validate(src), [src])
  const out = useMemo(() => (errors.length ? '' : mode === 'pretty' ? format(src) : minify(src)), [src, mode, errors])

  const schema = useMemo(() => parseSdl(sdl), [sdl])
  const tree = useMemo(() => fieldTree(schema, op, 3), [schema, op])
  const shownName = nameEdited ? opName : defaultOpName(schema, op, sel)
  const gen = useMemo(() => generateQuery(schema, op, sel, shownName.trim()), [schema, op, sel, shownName])
  const sdlErrors = useMemo(() => validate(sdl), [sdl])

  const toggle = (path: string, on: boolean) => setSel((prev) => {
    const next = new Set(prev)
    const parts = path.split('.')
    if (on) for (let i = 1; i <= parts.length; i++) next.add(parts.slice(0, i).join('.'))
    else for (const p of prev) if (p === path || p.startsWith(path + '.')) next.delete(p)
    return next
  })

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">{tx('Formats, minifies and checks GraphQL queries and schemas, and builds a query from a schema you paste.', 'Memformat, memadatkan, dan memeriksa query serta skema GraphQL, dan menyusun query dari skema yang Anda tempel.')}</p>
        <p className="text-xs text-d-muted">{tx('It checks brackets and basic structure only. It does not check a query against a live server or fully validate the language.', 'Hanya memeriksa kurung dan struktur dasar. Tidak mencocokkan query dengan server dan tidak memvalidasi bahasa sepenuhnya.')}</p>
        <Seg label={tx('Mode', 'Mode')} value={tab} onChange={setTab} options={[{ value: 'format', label: tx('Format and check', 'Format dan periksa') }, { value: 'build', label: tx('Query builder', 'Penyusun query') }]} />

        {tab === 'format' ? (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
            <Section title={tx('GraphQL input', 'Input GraphQL')}>
              <div className="flex flex-wrap gap-2">
                <Chip on={src === EX_QUERY} onClick={() => setSrc(EX_QUERY)}>{tx('Query', 'Query')}</Chip>
                <Chip on={src === EX_MUT} onClick={() => setSrc(EX_MUT)}>{tx('Mutation', 'Mutasi')}</Chip>
                <Chip on={src === EX_SDL} onClick={() => setSrc(EX_SDL)}>{tx('Schema (SDL)', 'Skema (SDL)')}</Chip>
              </div>
              <TextArea mono rows={14} aria-label={tx('GraphQL text', 'Teks GraphQL')} value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} />
              {errors.length === 0 && src.trim() ? <Notice tone="ok">{tx('Brackets and basic structure look fine.', 'Kurung dan struktur dasar tampak benar.')}</Notice> : null}
              {errors.map((e, i) => <Notice key={i} tone="error">{e.line}:{e.col} {e.message}</Notice>)}
            </Section>
            <Section title={tx('Result', 'Hasil')} actions={<CopyBtn value={out} label={tx('Copy', 'Salin')} />}>
              <Seg label={tx('Output', 'Keluaran')} value={mode} onChange={setMode} options={[{ value: 'pretty', label: tx('Format', 'Format') }, { value: 'min', label: tx('Minify', 'Padatkan') }]} />
              <TextArea mono rows={14} readOnly aria-label={tx('Result', 'Hasil')} value={out} placeholder={errors.length ? tx('Fix the errors on the left first.', 'Perbaiki galat di kiri dulu.') : ''} />
              <p className="text-xs text-d-muted">{tx('Minify removes comments. Commas are optional in GraphQL, so the formatter drops them.', 'Pemadatan menghapus komentar. Koma bersifat opsional di GraphQL, jadi pemformat menghapusnya.')}</p>
            </Section>
          </div>
        ) : (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
            <Section title={tx('Schema (SDL)', 'Skema (SDL)')}>
              <TextArea mono rows={10} aria-label={tx('Schema SDL', 'Skema SDL')} value={sdl} onChange={(e) => setSdl(e.target.value)} spellCheck={false} />
              {sdlErrors.slice(0, 3).map((e, i) => <Notice key={i} tone="error">{e.line}:{e.col} {e.message}</Notice>)}
              <Seg label={tx('Operation', 'Operasi')} value={op} onChange={(v) => { setOp(v); setSel(new Set()) }} options={[{ value: 'query', label: 'query' }, { value: 'mutation', label: 'mutation' }, { value: 'subscription', label: 'subscription' }]} />
              <Field id="gql-opname" label={tx('Operation name (optional)', 'Nama operasi (opsional)')}>
                <TextInput id="gql-opname" value={shownName} onChange={(e) => { setOpName(e.target.value); setNameEdited(e.target.value !== '') }} />
              </Field>
              {tree.length === 0
                ? <Notice tone="info">{tx(`No root type "${schema.roots[op]}" found in this schema.`, `Tipe akar "${schema.roots[op]}" tidak ada di skema ini.`)}</Notice>
                : <div role="group" aria-label={tx('Pick fields', 'Pilih field')}><Tree nodes={tree} selected={sel} onToggle={toggle} /></div>}
              <p className="text-xs text-d-muted">{tx('Depth is limited to 3 levels. Required arguments become variables.', 'Kedalaman dibatasi 3 tingkat. Argumen wajib menjadi variabel.')}</p>
            </Section>
            <Section title={tx('Generated query', 'Query hasil')} actions={<CopyBtn value={gen.query} label={tx('Copy', 'Salin')} />}>
              {gen.query
                ? <pre className="overflow-x-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px] text-d-ink">{gen.query}</pre>
                : <Notice tone="info">{tx('Tick fields on the left to build a query.', 'Centang field di kiri untuk menyusun query.')}</Notice>}
              {gen.query && Object.keys(gen.variables).length > 0 && (
                <>
                  <div className="flex items-center justify-between text-sm font-medium text-d-ink">{tx('Variables (template)', 'Variabel (templat)')}<CopyBtn value={JSON.stringify(gen.variables, null, 2)} label={tx('Copy', 'Salin')} /></div>
                  <pre className="overflow-x-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px] text-d-ink">{JSON.stringify(gen.variables, null, 2)}</pre>
                </>
              )}
              <Btn size="sm" variant="quiet" onClick={() => setSel(new Set())}>{tx('Clear selection', 'Hapus pilihan')}</Btn>
            </Section>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
