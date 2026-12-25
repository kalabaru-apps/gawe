'use client'

/**
 * UTM Campaign URL Builder & Parser (network category).
 * Build: add utm_source, utm_medium, utm_campaign, utm_term, utm_content to a link.
 * Parse: split an existing link into base URL and UTM parts, then lint them.
 * Does NOT open the page, shorten the link, or send anything to analytics.
 */

import { useEffect, useRef, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Column, Scroll, Field, TextInput, Seg, Btn, Chip, Section, Notice, CopyBtn, Row } from '@/components/domain/kit'
import {
  UTM_KEYS,
  EMPTY_UTM,
  SOURCE_SUGGESTIONS,
  MEDIUM_SUGGESTIONS,
  normalizeUtm,
  buildUtmUrl,
  parseUtmUrl,
  lintUtm,
} from '@/lib/network/utm'
import type { UtmValues } from '@/lib/network/utm'

type Mode = 'build' | 'parse'

interface Example {
  en: string
  id: string
  url: string
  values: UtmValues
}

const example = (en: string, id: string, url: string, values: Partial<UtmValues>): Example => ({
  en,
  id,
  url,
  values: { ...EMPTY_UTM, ...values },
})

const EXAMPLES: Example[] = [
  example('Email newsletter', 'Newsletter email', 'https://example.com/promo', {
    source: 'newsletter', medium: 'email', campaign: 'promo_akhir_tahun', content: 'header_button',
  }),
  example('Instagram bio', 'Bio Instagram', 'https://example.com/produk', {
    source: 'instagram', medium: 'social', campaign: 'bio_profil', content: 'link_bio',
  }),
  example('Google Ads search', 'Iklan Google', 'https://example.com/jasa-hukum', {
    source: 'google', medium: 'cpc', campaign: 'jasa_hukum_jakarta', term: 'konsultasi_hukum', content: 'iklan_teks_1',
  }),
  example('WhatsApp broadcast', 'Broadcast WhatsApp', 'https://example.com/penawaran', {
    source: 'whatsapp', medium: 'referral', campaign: 'penawaran_bulan_ini',
  }),
]

const EXAMPLE_LINKS = EXAMPLES.map((e) => buildUtmUrl(e.url, e.values))
const sampleLink = (i: number) => (EXAMPLE_LINKS[i].ok ? EXAMPLE_LINKS[i].url : '')

// Restore last session values defensively. Never persist personal data here.
function readInitial(s: Record<string, unknown> | undefined) {
  const text = (x: unknown, fallback: string) => (typeof x === 'string' ? x : fallback)
  const saved = (s?.values && typeof s.values === 'object' ? s.values : {}) as Record<string, unknown>
  const values = Object.fromEntries(
    UTM_KEYS.map((k) => [k, text(saved[k], EXAMPLES[0].values[k])]),
  ) as UtmValues
  return {
    mode: (s?.mode === 'parse' ? 'parse' : 'build') as Mode,
    url: text(s?.url, EXAMPLES[0].url),
    values,
  }
}

export default function UtmBuilder({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [init] = useState(() => readInitial(initialState))
  const [mode, setMode] = useState<Mode>(init.mode)
  const [url, setUrl] = useState(init.url)
  const [values, setValues] = useState<UtmValues>(init.values)
  const [parseInput, setParseInput] = useState(sampleLink(0))

  const build = buildUtmUrl(url, values)
  const parsed = mode === 'parse' ? parseUtmUrl(parseInput) : null
  const link = build.ok ? build.url : ''

  // Keep the latest onOutput without re-firing the effect when the parent passes a new function.
  const emit = useRef(onOutput)
  useEffect(() => {
    emit.current = onOutput
  }, [onOutput])
  // ponytail: one history entry per change; debounce if history gets noisy
  useEffect(() => {
    emit.current({ mode, url, values }, { link })
  }, [mode, url, values, link])

  const setField = (k: keyof UtmValues, v: string) => setValues((prev) => ({ ...prev, [k]: v }))
  const normalizeAll = () =>
    setValues((prev) => Object.fromEntries(UTM_KEYS.map((k) => [k, normalizeUtm(prev[k])])) as UtmValues)

  const pickExample = (i: number) => {
    const e = EXAMPLES[i]
    if (mode === 'parse') {
      setParseInput(sampleLink(i))
    } else {
      setUrl(e.url)
      setValues(e.values)
    }
  }

  const lintNotice = (issues: string[]) =>
    issues.length ? (
      <Notice tone="info">
        <ul className="list-disc space-y-1 pl-4">
          {issues.map((i) => <li key={i}>{i}</li>)}
        </ul>
      </Notice>
    ) : (
      <Notice tone="ok">{tx('No naming issues found.', 'Tidak ada masalah penamaan.')}</Notice>
    )

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Adds utm_source, utm_medium, utm_campaign, utm_term and utm_content to a link, or splits an existing link into those parts.',
              'Menambahkan utm_source, utm_medium, utm_campaign, utm_term, dan utm_content ke sebuah link, atau memecah link yang sudah ada menjadi bagian-bagiannya.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Does not open the page, shorten the link, or send data to analytics.',
              'Tidak membuka halaman, tidak memendekkan link, dan tidak mengirim data ke analitik.',
            )}
          </p>
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <Seg
            label={tx('Mode', 'Mode')}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'build', label: tx('Build', 'Susun') },
              { value: 'parse', label: tx('Parse', 'Uraikan') },
            ]}
          />
          <span className="text-xs text-d-muted">{tx('Try an example:', 'Coba contoh:')}</span>
          {EXAMPLES.map((e, i) => (
            <Chip key={e.en} on={false} onClick={() => pickExample(i)}>
              {tx(e.en, e.id)}
            </Chip>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {mode === 'build' ? (
            <Section title={tx('Campaign fields', 'Data kampanye')}>
              <Field id="utm-url" label={tx('Landing page URL', 'URL halaman tujuan')} hint={tx('Full link, starting with https://', 'Link lengkap, diawali https://')}>
                <TextInput id="utm-url" mono inputMode="url" spellCheck={false} autoComplete="off" value={url} placeholder="https://example.com/page" onChange={(e) => setUrl(e.target.value)} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="utm-source" label={tx('Source (utm_source)', 'Sumber (utm_source)')} hint={tx('Where the traffic comes from', 'Asal traffic')}>
                  <TextInput id="utm-source" list="utm-source-list" value={values.source} onChange={(e) => setField('source', e.target.value)} />
                  <datalist id="utm-source-list">{SOURCE_SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
                </Field>
                <Field id="utm-medium" label={tx('Medium (utm_medium)', 'Medium (utm_medium)')} hint={tx('Channel type, e.g. email, cpc, social', 'Jenis saluran, misalnya email, cpc, social')}>
                  <TextInput id="utm-medium" list="utm-medium-list" value={values.medium} onChange={(e) => setField('medium', e.target.value)} />
                  <datalist id="utm-medium-list">{MEDIUM_SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
                </Field>
                <Field id="utm-campaign" label={tx('Campaign (utm_campaign)', 'Kampanye (utm_campaign)')} hint={tx('Campaign name, e.g. promo_akhir_tahun', 'Nama kampanye, misalnya promo_akhir_tahun')}>
                  <TextInput id="utm-campaign" value={values.campaign} onChange={(e) => setField('campaign', e.target.value)} />
                </Field>
                <Field id="utm-term" label={tx('Term (utm_term, optional)', 'Term (utm_term, opsional)')} hint={tx('Paid keyword or audience', 'Kata kunci berbayar atau audiens')}>
                  <TextInput id="utm-term" value={values.term} onChange={(e) => setField('term', e.target.value)} />
                </Field>
                <Field id="utm-content" className="sm:col-span-2" label={tx('Content (utm_content, optional)', 'Content (utm_content, opsional)')} hint={tx('Which link or ad variant was clicked', 'Tautan atau varian iklan yang diklik')}>
                  <TextInput id="utm-content" value={values.content} onChange={(e) => setField('content', e.target.value)} />
                </Field>
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" variant="secondary" onClick={normalizeAll}>
                  {tx('Lowercase and use underscores', 'Huruf kecil dan garis bawah')}
                </Btn>
              </div>
            </Section>
          ) : (
            <Section title={tx('Existing link', 'Link yang sudah ada')}>
              <Field id="utm-parse" label={tx('Campaign link', 'Link kampanye')} hint={tx('Paste any full link. Nothing is fetched.', 'Tempel link lengkap. Tidak ada yang diambil dari internet.')}>
                <TextInput id="utm-parse" mono spellCheck={false} autoComplete="off" value={parseInput} placeholder="https://example.com/?utm_source=..." onChange={(e) => setParseInput(e.target.value)} />
              </Field>
            </Section>
          )}

          <div className="flex min-w-0 flex-col gap-6">
            {mode === 'build' && (
              <>
                {!build.ok && <Notice tone="error">{build.error}</Notice>}
                {build.ok && (
                  <>
                    <Section title={tx('Result', 'Hasil')} actions={<CopyBtn value={build.url} label={tx('Copy link', 'Salin link')} />}>
                      <p className="break-all rounded-d border border-d-border bg-d-raised p-3 font-mono text-[13px]">{build.url}</p>
                      <p className="text-xs text-d-muted">{tx('Values are percent-encoded: space becomes %20, & becomes %26.', 'Nilai dikodekan persen: spasi menjadi %20, & menjadi %26.')}</p>
                    </Section>
                    <Section title={tx('Working', 'Rincian')}>
                      <dl>
                        {UTM_KEYS.filter((k) => values[k].trim()).map((k) => (
                          <Row key={k} label={`utm_${k}`} value={values[k].trim()} mono />
                        ))}
                      </dl>
                    </Section>
                    {lintNotice(lintUtm(values))}
                  </>
                )}
              </>
            )}

            {parsed && !parsed.ok && <Notice tone="error">{parsed.error}</Notice>}
            {parsed?.ok && (
              <>
                <Section
                  title={tx('Parts', 'Bagian')}
                  actions={
                    <Btn size="sm" variant="secondary" onClick={() => { setUrl(parsed.parsed.base); setValues(parsed.parsed.values); setMode('build') }}>
                      {tx('Edit in builder', 'Ubah di penyusun')}
                    </Btn>
                  }
                >
                  <dl>
                    <Row label={tx('Base URL', 'URL dasar')} value={parsed.parsed.base} mono copy />
                    {UTM_KEYS.map((k) => (
                      <Row key={k} label={`utm_${k}`} value={parsed.parsed.values[k]} mono />
                    ))}
                    {parsed.parsed.other.map(([k, v], i) => (
                      <Row key={`${k}-${i}`} label={tx('Other param', 'Parameter lain')} value={`${k}=${v}`} mono />
                    ))}
                    {parsed.parsed.unknown.length > 0 && (
                      <Row label={tx('Custom UTM', 'UTM kustom')} value={parsed.parsed.unknown.join(', ')} mono />
                    )}
                    {parsed.parsed.hash && <Row label={tx('Fragment', 'Fragmen')} value={parsed.parsed.hash} mono />}
                  </dl>
                </Section>
                {lintNotice(parsed.parsed.issues)}
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
