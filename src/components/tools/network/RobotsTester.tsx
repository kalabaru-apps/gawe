'use client'

/**
 * Robots.txt Tester. Checks one URL path against pasted robots.txt rules using RFC 9309 precedence.
 * Does not fetch the site or the robots.txt file.
 */

import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, TextArea, Seg, Chip, Section, Notice, Row, Empty } from '@/components/domain/kit'
import { testRobots, parseRobots } from '@/lib/network/robots-test'

const SAMPLE = `User-agent: *
Disallow: /private
Allow: /private/x
Disallow: /*.pdf$

User-agent: Googlebot
Crawl-delay: 10
Disallow: /tmp/

Sitemap: https://example.com/sitemap.xml`

const AGENTS = [
  { value: 'Googlebot', label: 'Googlebot' },
  { value: 'Bingbot', label: 'Bingbot' },
  { value: '*', label: '* (default)' },
]

export default function RobotsTester({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const [path, setPath] = useState(typeof initialState?.path === 'string' ? initialState.path : '/private/x')
  const [agent, setAgent] = useState(typeof initialState?.agent === 'string' ? initialState.agent : 'Googlebot')

  const result = useMemo(() => (path.trim() ? testRobots(text, path, agent) : null), [text, path, agent])
  const parsed = useMemo(() => parseRobots(text), [text])

  const verdict = result?.allowed
  useEffect(() => {
    if (result) onOutput({ agent, path }, { allowed: result.allowed, matchedRules: result.matched.length })
    // Only small settings and the verdict are persisted, never the pasted robots.txt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent, path, verdict])

  return (
    <Scroll>
      <Column width="lg">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold text-d-ink">{tx('Robots.txt Tester', 'Penguji Robots.txt')}</h1>
          <p className="text-sm text-d-muted">
            {tx(
              'Checks whether a URL path is allowed for a crawler, using the rules you paste and RFC 9309 precedence (longest match wins, Allow wins a tie).',
              'Memeriksa apakah path URL diizinkan untuk crawler, memakai aturan yang Anda tempel dan urutan prioritas RFC 9309 (aturan terpanjang menang, Allow menang jika sama panjang).',
            )}
          </p>
          <p className="text-sm text-d-muted">
            {tx('It does not fetch your site or robots.txt, and it does not verify what Google actually did.', 'Tool ini tidak mengambil situs atau robots.txt Anda, dan tidak memastikan apa yang sebenarnya dilakukan Google.')}
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => { setText(SAMPLE); setPath('/private/x'); setAgent('Googlebot') }}>
            {tx('Allow beats shorter Disallow', 'Allow mengalahkan Disallow yang lebih pendek')}
          </Chip>
          <Chip on={false} onClick={() => { setText(SAMPLE); setPath('/files/report.pdf'); setAgent('*') }}>
            {tx('Wildcard and end anchor', 'Wildcard dan akhiran $')}
          </Chip>
          <Chip on={false} onClick={() => { setText(SAMPLE); setPath('/tmp/cache.html'); setAgent('Googlebot') }}>
            {tx('Googlebot group and Crawl-delay', 'Grup Googlebot dan Crawl-delay')}
          </Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 space-y-6 lg:space-y-0">
          <Section title={tx('Input', 'Input')} className="space-y-4">
            <Field id="robots-text" label={tx('robots.txt content', 'Isi robots.txt')} hint={tx('Paste the file as it is served', 'Tempel file seperti yang disajikan server')}>
              <TextArea id="robots-text" mono rows={10} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Field id="robots-path" label={tx('URL or path to test', 'URL atau path yang diuji')} hint={tx('Example: /private/x or https://example.com/private/x', 'Contoh: /private/x atau https://example.com/private/x')}>
              <TextInput id="robots-path" mono value={path} onChange={(e) => setPath(e.target.value)} />
            </Field>
            <Seg label={tx('User agent', 'User agent')} value={agent} onChange={setAgent} options={AGENTS} />
          </Section>

          <Section title={tx('Result', 'Hasil')} className="space-y-4">
            {!result && <Empty title={tx('Enter a path', 'Masukkan path')}>{tx('The verdict appears here.', 'Hasil akan tampil di sini.')}</Empty>}
            {result && (
              <>
                <Notice tone={result.allowed ? 'ok' : 'error'}>
                  {result.allowed ? tx('Allowed', 'Diizinkan') : tx('Blocked', 'Diblokir')} · {result.path}
                </Notice>
                <p className="text-sm text-d-muted">{result.reason}</p>
                <Row label={tx('Rule group used', 'Grup aturan dipakai')} value={result.groupAgents.length ? result.groupAgents.join(', ') : '-'} mono />
                {result.matched.length === 0 && <p className="text-sm text-d-muted">{tx('No rule matched this path.', 'Tidak ada aturan yang cocok dengan path ini.')}</p>}
                {result.matched.length > 0 && (
                  <ul className="space-y-2">
                    {result.matched.map((r) => (
                      <li key={`${r.line}-${r.type}-${r.path}`} className={`rounded-d border border-d-border p-3 text-sm font-mono ${r.decisive ? 'bg-d-raised' : ''}`}>
                        {r.type === 'allow' ? 'Allow' : 'Disallow'}: {r.path} <span className="text-d-muted">({tx('line', 'baris')} {r.line}, {tx('length', 'panjang')} {r.length}{r.decisive ? `, ${tx('decides', 'menentukan')}` : ''})</span>
                      </li>
                    ))}
                  </ul>
                )}
                {result.crawlDelayIgnored && (
                  <Notice tone="info">
                    {tx('Googlebot ignores Crawl-delay. Use Search Console to set crawl rate.', 'Googlebot mengabaikan Crawl-delay. Atur laju crawl lewat Search Console.')}
                  </Notice>
                )}
              </>
            )}
            {parsed.unknown.length > 0 && (
              <Notice tone="info">
                {tx('Lines not understood (ignored)', 'Baris yang tidak dipahami (diabaikan)')}: {parsed.unknown.map((u) => `${u.line}`).join(', ')}
              </Notice>
            )}
            {parsed.sitemaps.length > 0 && <Row label="Sitemap" value={parsed.sitemaps.join(', ')} mono />}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
