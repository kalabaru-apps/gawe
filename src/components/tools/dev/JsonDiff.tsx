'use client'

/** JSON semantic diff: compares two JSON values (key order ignored) and produces an RFC 6902 patch plus its inverse. Nothing is uploaded. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Field, TextArea, Btn, CopyBtn, Notice, Section, Empty } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { diff, applyPatch, inversePatch, deepEqual, type Op } from '@/lib/dev/json-patch'

const A_EX = `{
  "name": "Gawe",
  "version": 1,
  "tags": ["tools", "docs"],
  "config": { "debug": false, "port": 3000 }
}`
const B_EX = `{
  "config": { "port": 8080, "debug": false, "https": true },
  "version": 2,
  "name": "Gawe",
  "tags": ["tools", "docs", "new"]
}`

const TYPE_LABEL = { added: ['added', 'ditambah'], removed: ['removed', 'dihapus'], changed: ['changed', 'diubah'] } as const

function parseDoc(text: string, label: string): { ok: true; value: unknown } | { ok: false; error: string } {
  if (!text.trim()) return { ok: false, error: `${label}: paste a JSON document.` }
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch (e) {
    return { ok: false, error: `${label}: not valid JSON (${(e as Error).message}).` }
  }
}

const show = (v: unknown) => (v === undefined ? '' : JSON.stringify(v))

export default function JsonDiff() {
  const tx = useInlineText()
  const [a, setA] = useState(A_EX)
  const [b, setB] = useState(B_EX)
  const [extra, setExtra] = useState('')

  const computed = useMemo(() => {
    const pa = parseDoc(a, tx('Document A', 'Dokumen A'))
    const pb = parseDoc(b, tx('Document B', 'Dokumen B'))
    if (!pa.ok) return { ok: false as const, error: pa.error }
    if (!pb.ok) return { ok: false as const, error: pb.error }
    const { patch, changes } = diff(pa.value, pb.value)
    const inverse = inversePatch(pa.value, pb.value)
    let forwardOk = false
    try { forwardOk = deepEqual(applyPatch(pa.value, patch), pb.value) } catch { forwardOk = false }
    let inverseOk = false
    try { inverseOk = deepEqual(applyPatch(pb.value, inverse), pa.value) } catch { inverseOk = false }
    return { ok: true as const, value: pa.value, patch, inverse, changes, forwardOk, inverseOk }
  }, [a, b, tx])

  const extraResult = useMemo(() => {
    if (!extra.trim() || !computed.ok) return null
    try {
      const ops = JSON.parse(extra) as Op[]
      if (!Array.isArray(ops)) return { error: tx('A patch is a JSON array of operations.', 'Patch adalah array JSON berisi operasi.'), doc: '' }
      return { error: '', doc: JSON.stringify(applyPatch(computed.value, ops), null, 2) }
    } catch (e) {
      return { error: (e as Error).message, doc: '' }
    }
  }, [extra, computed, tx])

  const patchText = computed.ok ? JSON.stringify(computed.patch, null, 2) : ''
  const inverseText = computed.ok ? JSON.stringify(computed.inverse, null, 2) : ''

  return (
    <Scroll>
      <Column width="xl">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-d-muted">
            {tx('Compares two JSON documents by value and lists what was added, removed or changed, with an RFC 6902 patch and its inverse.', 'Membandingkan dua dokumen JSON berdasarkan nilai dan menampilkan apa yang ditambah, dihapus, atau diubah, dengan patch RFC 6902 dan kebalikannya.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Key order does not matter. Arrays are compared by position. This does not fetch or store anything.', 'Urutan key tidak berpengaruh. Array dibandingkan berdasarkan posisi. Tidak ada data yang diambil atau disimpan.')}
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
          <Field id="jd-a" label={tx('Document A (before)', 'Dokumen A (sebelum)')}>
            <TextArea id="jd-a" mono rows={12} spellCheck={false} value={a} onChange={(e) => setA(e.target.value)} />
          </Field>
          <Field id="jd-b" label={tx('Document B (after)', 'Dokumen B (sesudah)')} className="mt-6 lg:mt-0">
            <TextArea id="jd-b" mono rows={12} spellCheck={false} value={b} onChange={(e) => setB(e.target.value)} />
          </Field>
        </div>

        {!computed.ok && <Notice tone="error">{computed.error}</Notice>}

        {computed.ok && (
          <div className="flex flex-col gap-6">
            {computed.changes.length === 0 ? (
              <Empty title={tx('The documents are equal', 'Kedua dokumen sama')}>{tx('No added, removed or changed values.', 'Tidak ada nilai yang ditambah, dihapus, atau diubah.')}</Empty>
            ) : (
              <Section title={tx('Changes', 'Perubahan')}>
                <ul className="flex flex-col gap-2">
                  {computed.changes.map((c) => (
                    <li key={`${c.type}-${c.path}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-d border border-d-border bg-d-raised px-3 py-2 text-sm">
                      <span className="font-medium">{tx(c.type, TYPE_LABEL[c.type][1])}</span>
                      <code className="break-all font-mono text-xs">{c.path || '(root)'}</code>
                      {c.type !== 'added' && <span className="break-all font-mono text-xs text-d-muted">{show(c.before)}</span>}
                      {c.type === 'changed' && <span aria-hidden className="text-d-muted">→</span>}
                      {c.type !== 'removed' && <span className="break-all font-mono text-xs">{show(c.after)}</span>}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            <div className="flex flex-col gap-2">
              <Notice tone={computed.forwardOk && computed.inverseOk ? 'ok' : 'error'}>
                {computed.forwardOk && computed.inverseOk
                  ? tx('Check passed: applying the patch to A gives B, and the inverse gives A back.', 'Pemeriksaan lolos: menerapkan patch ke A menghasilkan B, dan kebalikannya mengembalikan A.')
                  : tx('Check failed: applying the patch did not reproduce the document.', 'Pemeriksaan gagal: menerapkan patch tidak menghasilkan dokumen yang sama.')}
              </Notice>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Section title={tx('Patch (A to B)', 'Patch (A ke B)')} actions={<CopyBtn value={patchText} />}>
                <pre className="max-h-80 overflow-auto rounded-d bg-d-surface p-3 font-mono text-xs">{patchText}</pre>
                <Btn size="sm" onClick={() => downloadBlob(new Blob([patchText], { type: 'application/json' }), 'patch.json')}>{tx('Download patch', 'Unduh patch')}</Btn>
              </Section>
              <Section title={tx('Inverse patch (B to A)', 'Patch kebalikan (B ke A)')} actions={<CopyBtn value={inverseText} />}>
                <pre className="max-h-80 overflow-auto rounded-d bg-d-surface p-3 font-mono text-xs">{inverseText}</pre>
                <Btn size="sm" onClick={() => downloadBlob(new Blob([inverseText], { type: 'application/json' }), 'inverse-patch.json')}>{tx('Download inverse', 'Unduh kebalikan')}</Btn>
              </Section>
            </div>

            <Section title={tx('Apply a patch to A (optional)', 'Terapkan patch ke A (opsional)')}>
              <Field id="jd-extra" label={tx('RFC 6902 operations (JSON array)', 'Operasi RFC 6902 (array JSON)')} hint={tx('Paste a patch to see the resulting document. Supports add, remove, replace, move, copy and test.', 'Tempel patch untuk melihat dokumen hasilnya. Mendukung add, remove, replace, move, copy, dan test.')}>
                <TextArea id="jd-extra" mono rows={5} spellCheck={false} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder='[{"op":"replace","path":"/version","value":3}]' />
              </Field>
              {extraResult?.error && <Notice tone="error">{extraResult.error}</Notice>}
              {extraResult && !extraResult.error && (
                <pre className="max-h-80 overflow-auto rounded-d bg-d-surface p-3 font-mono text-xs">{extraResult.doc}</pre>
              )}
            </Section>
          </div>
        )}
      </Column>
    </Scroll>
  )
}
