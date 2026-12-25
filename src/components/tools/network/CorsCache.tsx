'use client'

/** CORS and Cache-Control header builder: pick origins, methods and cache policy, get nginx, Express or raw header text. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Field, TextInput, TextArea, Select, Seg, CopyBtn, Chip, Switch, Section, Notice } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { buildCors, formatRaw, formatNginx, formatExpress, CACHE_PRESETS } from '@/lib/network/cors'

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
type Format = 'nginx' | 'express' | 'raw'
type CachePick = 'none' | (typeof CACHE_PRESETS)[number]['id'] | 'custom'

const EXAMPLES = {
  app: { origins: 'https://app.example.id', methods: ['GET', 'POST'], headers: 'Content-Type, Authorization', credentials: false, maxAge: '600' },
  many: { origins: 'https://app.example.id\nhttps://admin.example.id', methods: ['GET', 'POST', 'PUT', 'DELETE'], headers: 'Content-Type', credentials: true, maxAge: '3600' },
  public: { origins: '*', methods: ['GET'], headers: '', credentials: false, maxAge: '0' },
}

const split = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean)

export default function CorsCache() {
  const tx = useInlineText()
  const [origins, setOrigins] = useState(EXAMPLES.app.origins)
  const [methods, setMethods] = useState<string[]>(EXAMPLES.app.methods)
  const [headers, setHeaders] = useState(EXAMPLES.app.headers)
  const [expose, setExpose] = useState('')
  const [credentials, setCredentials] = useState(false)
  const [maxAge, setMaxAge] = useState(EXAMPLES.app.maxAge)
  const [cachePick, setCachePick] = useState<CachePick>('none')
  const [customCache, setCustomCache] = useState('')
  const [format, setFormat] = useState<Format>('nginx')

  const cachePolicy = cachePick === 'none' ? '' : cachePick === 'custom' ? customCache : CACHE_PRESETS.find((p) => p.id === cachePick)?.value ?? ''

  const result = useMemo(() => {
    const maxNum = maxAge.trim() === '' ? NaN : Number(maxAge)
    return buildCors({
      origins: split(origins),
      methods,
      headers: split(headers),
      exposeHeaders: split(expose),
      credentials,
      maxAge: maxNum,
      cachePolicy,
    })
  }, [origins, methods, headers, expose, credentials, maxAge, cachePolicy])

  const ok = result.errors.length === 0
  const text = !ok ? '' : format === 'nginx' ? formatNginx(result) : format === 'express' ? formatExpress(result) : formatRaw(result)
  const toggleMethod = (m: string) => setMethods((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]))

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Builds the CORS and Cache-Control headers your server sends: which sites may call it, which methods, and how long browsers and caches keep responses.',
            'Menyusun header CORS dan Cache-Control yang dikirim server: situs mana yang boleh memanggil, metode apa, dan berapa lama browser serta cache menyimpan respons.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx('It does not send requests or change your server. Check the result with your browser devtools.', 'Tidak mengirim permintaan dan tidak mengubah server Anda. Periksa hasilnya dengan devtools browser.')}
        </p>

        <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
          <Chip on={false} onClick={() => loadExample(EXAMPLES.app)}>{tx('Single app', 'Satu aplikasi')}</Chip>
          <Chip on={false} onClick={() => loadExample(EXAMPLES.many)}>{tx('Several origins + credentials', 'Beberapa origin + kredensial')}</Chip>
          <Chip on={false} onClick={() => loadExample(EXAMPLES.public)}>{tx('Public API (any origin)', 'API publik (semua origin)')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6 flex flex-col gap-6">
          <div className="flex flex-col gap-5">
            <Section title={tx('Access', 'Akses')}>
              <Field id="cors-origins" label={tx('Allowed origins (one per line, or *)', 'Origin yang diizinkan (satu per baris, atau *)')} hint={tx('Scheme and host only, for example https://app.example.id', 'Skema dan host saja, contoh https://app.example.id')}>
                <TextArea id="cors-origins" mono rows={3} value={origins} onChange={(e) => setOrigins(e.target.value)} spellCheck={false} />
              </Field>
              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm font-medium">{tx('Methods', 'Metode')}</legend>
                <div className="flex flex-wrap gap-2">
                  {METHODS.map((m) => <Chip key={m} on={methods.includes(m)} onClick={() => toggleMethod(m)}>{m}</Chip>)}
                </div>
              </fieldset>
              <Field id="cors-headers" label={tx('Request headers allowed', 'Header permintaan yang diizinkan')} hint={tx('Comma-separated. Leave empty for simple requests.', 'Dipisah koma. Kosongkan untuk permintaan sederhana.')}>
                <TextInput id="cors-headers" mono value={headers} onChange={(e) => setHeaders(e.target.value)} spellCheck={false} />
              </Field>
              <Field id="cors-expose" label={tx('Response headers the page may read', 'Header respons yang boleh dibaca halaman')}>
                <TextInput id="cors-expose" mono value={expose} onChange={(e) => setExpose(e.target.value)} placeholder="X-Request-Id" spellCheck={false} />
              </Field>
              <Switch checked={credentials} onChange={setCredentials} label={tx('Allow cookies and credentials', 'Izinkan cookie dan kredensial')} />
              <Field id="cors-maxage" label={tx('Preflight cache (seconds)', 'Cache preflight (detik)')} hint={tx('0 leaves it out. Chrome caps it at 7200.', '0 berarti tidak dipakai. Chrome membatasi 7200.')}>
                <TextInput id="cors-maxage" type="number" min={0} inputMode="numeric" value={maxAge} onChange={(e) => setMaxAge(e.target.value)} />
              </Field>
            </Section>

            <Section title={tx('Cache policy', 'Kebijakan cache')}>
              <Field id="cors-cache" label={tx('Preset', 'Preset')}>
                <Select id="cors-cache" value={cachePick} onChange={(e) => setCachePick(e.target.value as CachePick)}>
                  <option value="none">{tx('None (leave out)', 'Tidak ada (dilewati)')}</option>
                  {CACHE_PRESETS.map((p) => <option key={p.id} value={p.id}>{tx(p.label.en, p.label.id)}</option>)}
                  <option value="custom">{tx('Custom', 'Kustom')}</option>
                </Select>
              </Field>
              {cachePick === 'custom' && (
                <Field id="cors-custom" label="Cache-Control">
                  <TextInput id="cors-custom" mono value={customCache} onChange={(e) => setCustomCache(e.target.value)} placeholder="public, max-age=300" spellCheck={false} />
                </Field>
              )}
            </Section>
          </div>

          <div className="flex flex-col gap-5">
            {result.errors.map((e) => <Notice key={e.en} tone="error">{tx(e.en, e.id)}</Notice>)}
            {result.warnings.map((w) => <Notice key={w.en} tone="info">{tx(w.en, w.id)}</Notice>)}

            <Section title={tx('Output', 'Keluaran')} actions={ok ? <CopyBtn value={text} label={tx('Copy', 'Salin')} /> : undefined}>
              <Seg<Format>
                label={tx('Output format', 'Format keluaran')}
                value={format}
                onChange={setFormat}
                options={[{ value: 'nginx', label: 'nginx' }, { value: 'express', label: 'Express' }, { value: 'raw', label: 'Raw HTTP' }]}
              />
              {ok && result.allowList.length > 0 && (
                <Notice tone="info">{tx('Several origins: the server echoes the request Origin only when it is in the list, and sends Vary: Origin.', 'Beberapa origin: server hanya memantulkan header Origin permintaan jika ada di daftar, dan mengirim Vary: Origin.')}</Notice>
              )}
              {ok && <pre className="max-h-[50vh] overflow-auto whitespace-pre rounded-d border border-d-border bg-d-raised p-4 font-mono text-xs leading-relaxed">{text}</pre>}
              {!ok && <p className="text-sm text-d-muted">{tx('Fix the errors above to see the headers.', 'Perbaiki kesalahan di atas untuk melihat header.')}</p>}
              {ok && format === 'express' && <p className="text-xs text-d-muted">{tx('Text only. Paste it into your server code yourself.', 'Hanya teks. Tempel ke kode server Anda sendiri.')}</p>}
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )

  function loadExample(e: (typeof EXAMPLES)[keyof typeof EXAMPLES]) {
    setOrigins(e.origins)
    setMethods(e.methods)
    setHeaders(e.headers)
    setCredentials(e.credentials)
    setMaxAge(e.maxAge)
  }
}
