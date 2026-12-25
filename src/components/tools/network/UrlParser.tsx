'use client'

/** URL parts, query editor, percent encode/decode, punycode converter and common-mistake lint. Nothing is sent or fetched. */
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Scroll, Column, Field, TextInput, TextArea, Btn, IconBtn, CopyBtn, Notice, Section, Row, Seg, Switch, Empty } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { parseParts, lintUrl, queryRows, withSearch, safeDecode } from '@/lib/network/urlcheck'
import { hostToAscii, hostToUnicode } from '@/lib/network/punycode'

const EXAMPLES: { en: string; id: string; url: string; https?: boolean }[] = [
  { en: 'Clean link', id: 'Tautan bersih', url: 'https://bücher.de/cari?q=kopi%20biji&lang=id#hasil' },
  { en: 'Spaces and quotes', id: 'Ada spasi dan kutip', url: 'https://example.com/produk baru?nama="kopi"&harga=10000' },
  { en: 'http on https page', id: 'http di halaman https', url: 'http://example.com/unduh?file=laporan.pdf', https: true },
]

const DEFAULT_URL = EXAMPLES[0].url

const rowsFor = (url: string) => {
  const p = parseParts(url)
  return p.ok ? queryRows(p.parts.search) : []
}

export default function UrlParser() {
  const tx = useInlineText()
  const [raw, setRaw] = useState(DEFAULT_URL)
  const [rows, setRows] = useState(() => rowsFor(DEFAULT_URL))
  const [pageHttps, setPageHttps] = useState(false)
  const [hostIn, setHostIn] = useState('bücher.de')
  const [mode, setMode] = useState<'encode' | 'decode'>('encode')
  const [text, setText] = useState('kopi biji & teh/susu')

  const parsed = parseParts(raw)
  const issues = lintUrl(raw, pageHttps)
  const rebuilt = parsed.ok ? withSearch(raw, rows) : null
  const decoded = mode === 'decode' ? safeDecode(text) : null
  const encoded = encodeURIComponent(text)

  // Typing a new URL replaces the query rows; editing rows rebuilds the URL from them.
  const setUrl = (value: string, https = pageHttps) => {
    setRaw(value)
    setRows(rowsFor(value))
    setPageHttps(https)
  }
  const updateRow = (i: number, patch: Partial<{ key: string; value: string }>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const removeRow = (i: number) => setRows((rs) => rs.filter((_, j) => j !== i))
  const addRow = () => setRows((rs) => [...rs, { key: '', value: '' }])

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx(
            'Breaks a URL into parts, edits its query parameters, encodes and decodes text, converts host names to punycode, and flags common mistakes.',
            'Memecah URL menjadi bagian-bagian, mengedit parameter query, meng-encode dan decode teks, mengubah nama host ke punycode, dan menandai kesalahan umum.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'It does not visit the link or check that it works. The URL stays in this browser.',
            'Tidak membuka tautan dan tidak memeriksa apakah tautan berfungsi. URL tetap di browser ini.',
          )}
        </p>

        <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Examples', 'Contoh')}>
          {EXAMPLES.map((ex) => (
            <Btn key={ex.en} size="sm" onClick={() => setUrl(ex.url, ex.https ?? false)}>{tx(ex.en, ex.id)}</Btn>
          ))}
        </div>

        <Section title={tx('URL', 'URL')}>
          <Field id="url-input" label={tx('URL to parse', 'URL untuk diurai')} hint={tx('Include the scheme, for example https://', 'Sertakan skema, misalnya https://')}>
            <TextInput id="url-input" mono value={raw} onChange={(e) => setUrl(e.target.value)} autoComplete="off" spellCheck={false} />
          </Field>
          <Switch checked={pageHttps} onChange={setPageHttps} label={tx('The page this link is on uses HTTPS', 'Halaman tempat tautan ini berada memakai HTTPS')} />
          {!parsed.ok && <Notice tone="error">{tx(parsed.error.en, parsed.error.id)}</Notice>}
          {issues.map((i) => (
            <Notice key={i.code} tone={i.level === 'info' ? 'info' : 'error'}>
              {tx(i.message.en, i.message.id)}
            </Notice>
          ))}
        </Section>

        {parsed.ok && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Section title={tx('Parts', 'Bagian')}>
              <dl>
                <Row label={tx('Scheme', 'Skema')} value={parsed.parts.protocol} copy />
                <Row label={tx('Username', 'Nama pengguna')} value={parsed.parts.username} copy />
                <Row label={tx('Password', 'Kata sandi')} value={parsed.parts.password} copy />
                <Row label={tx('Host', 'Host')} value={parsed.parts.hostname} mono copy />
                <Row label={tx('Port', 'Port')} value={parsed.parts.port} copy />
                <Row label={tx('Path', 'Path')} value={parsed.parts.pathname} mono copy />
                <Row label={tx('Query', 'Query')} value={parsed.parts.search} mono copy />
                <Row label={tx('Fragment', 'Fragmen')} value={parsed.parts.hash} mono copy />
                <Row label={tx('Origin', 'Origin')} value={parsed.parts.origin} copy />
              </dl>
            </Section>

            <Section title={tx('Hostname and punycode', 'Host dan punycode')}>
              <Field id="host-input" label={tx('Host name', 'Nama host')} hint={tx('Type a name in any script to see its ASCII form', 'Ketik nama dalam aksara apa pun untuk melihat bentuk ASCII-nya')}>
                <TextInput id="host-input" mono value={hostIn} onChange={(e) => setHostIn(e.target.value)} autoComplete="off" spellCheck={false} />
              </Field>
              <dl>
                <Row label={tx('ASCII (punycode)', 'ASCII (punycode)')} value={hostToAscii(hostIn)} mono copy />
                <Row label={tx('Unicode', 'Unicode')} value={hostToUnicode(hostToAscii(hostIn))} copy />
                <Row label={tx('URL API host', 'Host dari URL API')} value={parsed.parts.hostname} mono />
              </dl>
            </Section>
          </div>
        )}

        {parsed.ok && (
          <Section
            title={tx('Query parameters', 'Parameter query')}
            actions={<Btn size="sm" onClick={addRow}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add', 'Tambah')}</Btn>}
          >
            {rows.length === 0 && <Empty title={tx('No parameters', 'Tidak ada parameter')}>{tx('Add one, or edit the URL above.', 'Tambahkan satu, atau edit URL di atas.')}</Empty>}
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
                <Field id={`qk-${i}`} label={tx('Key', 'Kunci')}>
                  <TextInput id={`qk-${i}`} mono value={r.key} onChange={(e) => updateRow(i, { key: e.target.value })} />
                </Field>
                <Field id={`qv-${i}`} label={tx('Value', 'Nilai')}>
                  <TextInput id={`qv-${i}`} mono value={r.value} onChange={(e) => updateRow(i, { value: e.target.value })} />
                </Field>
                <IconBtn label={tx(`Remove parameter ${i + 1}`, `Hapus parameter ${i + 1}`)} onClick={() => removeRow(i)} className="h-11 w-11 sm:h-8 sm:w-8">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </IconBtn>
              </div>
            ))}
            {rebuilt && (
              <div className="flex flex-col gap-2">
                <p className="text-xs text-d-muted">{tx('Rebuilt URL. Spaces in values become +.', 'URL hasil susunan ulang. Spasi pada nilai menjadi +.')}</p>
                <pre className="overflow-x-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[12px] whitespace-pre-wrap break-all">{rebuilt}</pre>
                <CopyBtn value={rebuilt} label={tx('Copy URL', 'Salin URL')} className="self-start" />
              </div>
            )}
          </Section>
        )}

        <Section
          title={tx('Encode and decode', 'Encode dan decode')}
          actions={
            <Seg<'encode' | 'decode'>
              label={tx('Mode', 'Mode')}
              value={mode}
              onChange={setMode}
              options={[{ value: 'encode', label: tx('Encode', 'Encode') }, { value: 'decode', label: tx('Decode', 'Decode') }]}
            />
          }
        >
          <Field id="enc-text" label={tx('Text', 'Teks')}>
            <TextArea id="enc-text" mono rows={3} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
          </Field>
          {mode === 'encode' && (
            <div className="flex flex-col gap-2">
              <pre className="overflow-x-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px] whitespace-pre-wrap break-all">{encoded}</pre>
              <CopyBtn value={encoded} label={tx('Copy', 'Salin')} className="self-start" />
            </div>
          )}
          {decoded && !decoded.ok && <Notice tone="error">{tx(decoded.error.en, decoded.error.id)}</Notice>}
          {decoded && decoded.ok && (
            <div className="flex flex-col gap-2">
              <pre className="overflow-x-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px] whitespace-pre-wrap break-all">{decoded.value}</pre>
              <CopyBtn value={decoded.value} label={tx('Copy', 'Salin')} className="self-start" />
            </div>
          )}
        </Section>
        {issues.length === 0 && parsed.ok && <Notice tone="ok">{tx('No common mistakes found.', 'Tidak ada kesalahan umum yang ditemukan.')}</Notice>}
      </Column>
    </Scroll>
  )
}
