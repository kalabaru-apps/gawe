'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, TextInput, Section, Notice, Chip, Btn, IconBtn, CopyBtn } from '@/components/domain/kit'
import { FilePicker } from '@/components/tools/shared/FilePicker'
import { downloadBlob } from '@/lib/image/util'
import { applyRules, newRule, parseRules, serializeRules, MAX_INPUT, MAX_PATTERN, type Rule } from '@/lib/text/multireplace'

type UiRule = Rule & { uid: number }

const PRESETS = {
  clean: {
    en: 'Clean spaces', id: 'Rapikan spasi',
    text: 'The  report  is   ready .  Please   review   it .',
    rules: [newRule({ find: ' {2,}', replace: ' ', regex: true }), newRule({ find: ' ([.,])', replace: '$1', regex: true })],
  },
  us: {
    en: 'UK to US spelling', id: 'Ejaan Inggris UK ke US',
    text: 'The colour of the centre is grey. Colourful, but not a favourite colour.',
    rules: [newRule({ find: 'colour', replace: 'color' }), newRule({ find: 'centre', replace: 'center' }), newRule({ find: 'grey', replace: 'gray', wholeWord: true }), newRule({ find: 'favourite', replace: 'favorite' })],
  },
  swap: {
    en: 'Swap "Last, First"', id: 'Tukar "Belakang, Depan"',
    text: 'Wijaya, Budi\nSantoso, Ani\nPutri, Dewi',
    rules: [newRule({ find: '^(\\w+), (\\w+)$', replace: '$2 $1', regex: true })],
  },
} as const

export default function MultiReplace({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const uid = useRef(100)
  const mk = (r: Rule): UiRule => ({ ...r, uid: uid.current++ })
  const [rules, setRules] = useState<UiRule[]>(() => PRESETS.clean.rules.map((r, i) => ({ ...r, uid: i + 1 })))
  const [text, setText] = useState<string>(PRESETS.clean.text)
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null)
  const [showChanges, setShowChanges] = useState(initialState?.showChanges !== false)

  const res = useMemo(() => applyRules(text, rules), [text, rules])
  const total = res.results.reduce((a, r) => a + r.count, 0)

  useEffect(() => {
    if (text) onOutput({ showChanges }, { replacements: total, rules: rules.length })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showChanges, total, rules.length])

  const patch = (i: number, p: Partial<Rule>) => setRules((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)))
  const move = (i: number, d: -1 | 1) => setRules((rs) => {
    const j = i + d
    if (j < 0 || j >= rs.length) return rs
    const n = [...rs]; [n[i], n[j]] = [n[j], n[i]]
    return n
  })
  const preset = (k: keyof typeof PRESETS) => {
    setText(PRESETS[k].text)
    setRules(PRESETS[k].rules.map(mk))
    setMsg(null)
  }
  const loadRules = async (files: File[]) => {
    const { rules: rs, error } = parseRules(await files[0].text())
    if (error) setMsg({ tone: 'error', text: tx(`Could not load rule set: ${error}`, `Gagal memuat set aturan: ${error}`) })
    else { setRules(rs.map(mk)); setMsg({ tone: 'ok', text: tx(`Loaded ${rs.length} rules.`, `${rs.length} aturan dimuat.`) }) }
  }
  const loadText = async (files: File[]) => {
    const f = files[0]
    if (f.size > MAX_INPUT) { setMsg({ tone: 'error', text: tx('File is over 1 MB.', 'Berkas lebih dari 1 MB.') }); return }
    setText(await f.text()); setMsg(null)
  }

  return (
    <Scroll>
      <Column width="xl">
        <header>
          <h1 className="font-serif text-3xl font-semibold">{tx('Multi-Rule Find & Replace', 'Cari & Ganti Banyak Aturan')}</h1>
          <p className="mt-1 text-sm text-d-muted">
            {tx('Runs an ordered list of find-and-replace rules over your text and shows how many times each one fired. It does not edit files in place; copy or download the result.',
              'Menjalankan daftar aturan cari-dan-ganti berurutan pada teks Anda dan menampilkan berapa kali tiap aturan berlaku. Tidak mengubah berkas asli; salin atau unduh hasilnya.')}
          </p>
        </header>

        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
              <span className="text-xs text-d-muted">{tx('Try an example', 'Coba contoh')}</span>
              {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((k) => (
                <Chip key={k} on={text === PRESETS[k].text} onClick={() => preset(k)}>{tx(PRESETS[k].en, PRESETS[k].id)}</Chip>
              ))}
            </div>

            <Section
              title={tx('Rules (run top to bottom)', 'Aturan (dijalankan dari atas ke bawah)')}
              actions={<Btn size="sm" onClick={() => setRules((rs) => [...rs, mk(newRule())])}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add rule', 'Tambah aturan')}</Btn>}
            >
              <ol className="flex flex-col gap-3">
                {rules.map((r, i) => {
                  const rr = res.results[i]
                  return (
                    <li key={r.uid} className={`flex flex-col gap-2 rounded-d border border-d-border bg-d-raised p-3 ${r.enabled ? '' : 'opacity-60'}`}>
                      <div className="flex items-center gap-2">
                        <span className="w-5 text-xs text-d-muted">{i + 1}</span>
                        <TextInput aria-label={tx(`Find, rule ${i + 1}`, `Cari, aturan ${i + 1}`)} placeholder={tx('Find', 'Cari')} value={r.find} maxLength={MAX_PATTERN + 50} onChange={(e) => patch(i, { find: e.target.value })} mono />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-5" />
                        <TextInput aria-label={tx(`Replace with, rule ${i + 1}`, `Ganti dengan, aturan ${i + 1}`)} placeholder={r.regex ? tx('Replace (use $1 for groups)', 'Ganti (pakai $1 untuk grup)') : tx('Replace with', 'Ganti dengan')} value={r.replace} onChange={(e) => patch(i, { replace: e.target.value })} mono />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pl-7">
                        <Chip on={r.regex} onClick={() => patch(i, { regex: !r.regex })} title={tx('Regular expression', 'Ekspresi reguler')}>.*</Chip>
                        <Chip on={r.caseSensitive} onClick={() => patch(i, { caseSensitive: !r.caseSensitive })} title={tx('Match case', 'Peka huruf besar')}>Aa</Chip>
                        <Chip on={r.wholeWord} onClick={() => patch(i, { wholeWord: !r.wholeWord })} title={tx('Whole word', 'Kata utuh')}>ab|</Chip>
                        <Chip on={r.enabled} onClick={() => patch(i, { enabled: !r.enabled })}>{r.enabled ? tx('On', 'Aktif') : tx('Off', 'Mati')}</Chip>
                        <span className="ml-auto flex items-center">
                          <IconBtn label={tx(`Move rule ${i + 1} up`, `Naikkan aturan ${i + 1}`)} onClick={() => move(i, -1)} disabled={i === 0} className="h-10 w-10 sm:h-8 sm:w-8"><ArrowUp className="h-4 w-4" aria-hidden /></IconBtn>
                          <IconBtn label={tx(`Move rule ${i + 1} down`, `Turunkan aturan ${i + 1}`)} onClick={() => move(i, 1)} disabled={i === rules.length - 1} className="h-10 w-10 sm:h-8 sm:w-8"><ArrowDown className="h-4 w-4" aria-hidden /></IconBtn>
                          <IconBtn label={tx(`Delete rule ${i + 1}`, `Hapus aturan ${i + 1}`)} onClick={() => setRules((rs) => rs.filter((_, j) => j !== i))} className="h-10 w-10 sm:h-8 sm:w-8"><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                        </span>
                      </div>
                      <p className="pl-7 text-xs text-d-muted" aria-live="polite">
                        {rr?.error ? <span className="text-red-700 dark:text-red-300">{rr.error}</span> : `${rr?.count ?? 0} ${tx('matches', 'kecocokan')}`}
                      </p>
                    </li>
                  )
                })}
              </ol>
              {rules.length === 0 && <p className="text-sm text-d-muted">{tx('No rules. Add one or load a rule set.', 'Belum ada aturan. Tambah satu atau muat set aturan.')}</p>}
              <p className="text-xs text-d-muted">
                {tx(`Patterns over ${MAX_PATTERN} characters and nested repeats like (a+)+ are refused, and input is limited to 1 MB, to keep the page responsive. In plain mode the replacement is literal.`,
                  `Pola lebih dari ${MAX_PATTERN} karakter dan pengulangan bersarang seperti (a+)+ ditolak, dan input dibatasi 1 MB agar halaman tetap responsif. Pada mode biasa, penggantinya literal.`)}
              </p>
            </Section>

            <div className="flex flex-wrap gap-2">
              <Btn size="sm" onClick={() => downloadBlob(new Blob([serializeRules(rules)], { type: 'application/json' }), 'replace-rules.json')} disabled={rules.length === 0}>{tx('Save rule set (JSON)', 'Simpan set aturan (JSON)')}</Btn>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <FilePicker accept=".json,application/json" onFiles={loadRules} label={tx('Load rule set', 'Muat set aturan')} hint={tx('JSON file', 'Berkas JSON')} />
              <FilePicker accept=".txt,.md,.csv,.log,.json,text/*" onFiles={loadText} label={tx('Load a text file', 'Muat berkas teks')} hint={tx('Up to 1 MB', 'Maks. 1 MB')} />
            </div>
            {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          </div>

          <div className="flex flex-col gap-4">
            <Field id="mr-in" label={tx('Input text', 'Teks masukan')}>
              <TextArea id="mr-in" value={text} onChange={(e) => setText(e.target.value)} className="min-h-[10rem]" spellCheck={false} mono />
            </Field>
            {res.error && <Notice tone="error">{res.error}</Notice>}
            <Field id="mr-out" label={`${tx('Result', 'Hasil')} - ${total} ${tx('replacements', 'penggantian')}`}>
              <TextArea id="mr-out" value={res.output} readOnly className="min-h-[10rem]" mono />
            </Field>
            <div className="flex flex-wrap gap-2">
              <CopyBtn value={res.output} label={tx('Copy result', 'Salin hasil')} />
              <Btn size="sm" onClick={() => downloadBlob(new Blob([res.output], { type: 'text/plain' }), 'replaced.txt')} disabled={!res.output}>{tx('Download TXT', 'Unduh TXT')}</Btn>
            </div>
            <Section
              title={tx(`First ${res.changes.length} changes`, `${res.changes.length} perubahan pertama`)}
              actions={<Chip on={showChanges} onClick={() => setShowChanges((v) => !v)}>{showChanges ? tx('Hide', 'Sembunyikan') : tx('Show', 'Tampilkan')}</Chip>}
            >
              {showChanges && (res.changes.length === 0 ? <p className="text-sm text-d-muted">{tx('No matches yet.', 'Belum ada kecocokan.')}</p> : (
                <ul className="max-h-72 overflow-auto rounded-d border border-d-border bg-d-raised p-2 text-[13px]">
                  {res.changes.map((c, i) => (
                    <li key={i} className="border-b border-d-border/60 py-1.5 last:border-b-0">
                      <span className="text-xs text-d-muted">{tx('Rule', 'Aturan')} {c.rule + 1}</span>
                      <p className="break-all font-mono">
                        <del className="bg-red-600/15 text-red-800 dark:text-red-200">{c.before || tx('(empty)', '(kosong)')}</del>
                        {' '}
                        <ins className="bg-emerald-600/15 text-emerald-900 no-underline dark:text-emerald-200">{c.after || tx('(removed)', '(dihapus)')}</ins>
                      </p>
                      <p className="break-all font-mono text-xs text-d-muted">{c.context}</p>
                    </li>
                  ))}
                </ul>
              ))}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
