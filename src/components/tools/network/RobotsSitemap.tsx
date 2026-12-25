'use client'

/** robots.txt rules per user agent and sitemap.xml from a URL list, with validation. Generated locally; nothing is fetched. */
import { useEffect, useState } from 'react'
import { Plus, Trash2, Download } from 'lucide-react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Field, TextInput, TextArea, Btn, IconBtn, CopyBtn, Notice, Section } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { buildRobots, buildSitemap, validateRobots, validateSitemap, type RobotsGroup, type SitemapEntry } from '@/lib/network/robots'
import { downloadBlob } from '@/lib/image/util'

interface GroupText { id: number; agent: string; allow: string; disallow: string; crawlDelay: string }

const DEFAULT_GROUPS: GroupText[] = [
  { id: 1, agent: '*', allow: '/admin/help/', disallow: '/admin/\n/tmp/', crawlDelay: '' },
]
const DEFAULT_SITEMAP = [
  'https://example.com/ 2026-12-25 1.0',
  'https://example.com/coffee 2026-12-25 0.8',
  'https://example.com/about 2026-12-20 0.5',
].join('\n')

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)

/** One URL per line, optional lastmod and priority separated by spaces. */
function parseSitemap(text: string): SitemapEntry[] {
  return lines(text).map((l) => {
    const [url, lastmod, priority] = l.split(/\s+/)
    return { url, lastmod, priority }
  })
}

function readGroups(init: Record<string, unknown> | undefined): GroupText[] {
  const raw = init?.groups
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_GROUPS
  return raw.slice(0, 50).map((g, i) => {
    const o = (g ?? {}) as Record<string, unknown>
    const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : '')
    return { id: i + 1, agent: s('agent'), allow: s('allow'), disallow: s('disallow'), crawlDelay: s('crawlDelay') }
  })
}

export default function RobotsSitemap({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [groups, setGroups] = useState<GroupText[]>(() => readGroups(initialState))
  const [sitemapText, setSitemapText] = useState(() => (typeof initialState?.sitemap === 'string' ? initialState.sitemap : DEFAULT_SITEMAP))
  const [nextId, setNextId] = useState(() => groups.length + 1)

  const robotsGroups: RobotsGroup[] = groups.map((g) => ({
    agent: g.agent,
    allow: lines(g.allow),
    disallow: lines(g.disallow),
    crawlDelay: g.crawlDelay,
  }))
  const entries = parseSitemap(sitemapText)
  const robots = buildRobots(robotsGroups, entries.map((e) => e.url))
  const sitemapXml = buildSitemap(entries)
  const issues = [...validateRobots(robotsGroups, entries), ...validateSitemap(entries)]

  useEffect(() => {
    // Rules and URLs are kept for the next visit. Nothing else.
    onOutput({ groups, sitemap: sitemapText }, {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, sitemapText])

  const updateGroup = (id: number, patch: Partial<GroupText>) =>
    setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, ...patch } : g)))
  const addGroup = () => {
    setGroups((gs) => [...gs, { id: nextId, agent: '', allow: '', disallow: '', crawlDelay: '' }])
    setNextId((n) => n + 1)
  }
  const removeGroup = (id: number) => setGroups((gs) => gs.filter((g) => g.id !== id))

  const save = (text: string, name: string, type: string) => downloadBlob(new Blob([text], { type }), name)

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">
          {tx(
            'Writes robots.txt (rules per crawler, plus sitemap lines) and sitemap.xml (one entry per URL, with escaping), and checks both.',
            'Membuat robots.txt (aturan per crawler, plus baris sitemap) dan sitemap.xml (satu entri per URL, dengan escape), lalu memeriksa keduanya.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'robots.txt is a request, not access control: it does not hide pages from people. Nothing is fetched or submitted.',
            'robots.txt hanya permintaan, bukan kontrol akses: tidak menyembunyikan halaman dari orang. Tidak ada yang diambil atau dikirim.',
          )}
        </p>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Section
            title={tx('Rules per crawler', 'Aturan per crawler')}
            actions={<Btn size="sm" onClick={addGroup}><Plus className="h-3.5 w-3.5" aria-hidden />{tx('Add group', 'Tambah grup')}</Btn>}
          >
            {groups.map((g, i) => (
              <div key={g.id} className="flex flex-col gap-3 rounded-d border border-d-border p-3">
                <div className="flex items-end gap-2">
                  <Field id={`rg-${g.id}-agent`} label={tx(`User agent ${i + 1}`, `Agen pengguna ${i + 1}`)} className="min-w-0 flex-1">
                    <TextInput id={`rg-${g.id}-agent`} mono value={g.agent} onChange={(e) => updateGroup(g.id, { agent: e.target.value })} placeholder="*" spellCheck={false} />
                  </Field>
                  <IconBtn label={tx(`Remove group ${i + 1}`, `Hapus grup ${i + 1}`)} onClick={() => removeGroup(g.id)} className="h-11 w-11 sm:h-8 sm:w-8">
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </IconBtn>
                </div>
                <Field id={`rg-${g.id}-dis`} label={tx('Disallow (one path per line)', 'Disallow (satu path per baris)')}>
                  <TextArea id={`rg-${g.id}-dis`} mono rows={3} value={g.disallow} onChange={(e) => updateGroup(g.id, { disallow: e.target.value })} />
                </Field>
                <Field id={`rg-${g.id}-allow`} label={tx('Allow (optional)', 'Allow (opsional)')}>
                  <TextArea id={`rg-${g.id}-allow`} mono rows={2} value={g.allow} onChange={(e) => updateGroup(g.id, { allow: e.target.value })} />
                </Field>
                <Field id={`rg-${g.id}-delay`} label={tx('Crawl-delay in seconds (optional)', 'Crawl-delay dalam detik (opsional)')}>
                  <TextInput id={`rg-${g.id}-delay`} mono inputMode="numeric" value={g.crawlDelay} onChange={(e) => updateGroup(g.id, { crawlDelay: e.target.value })} />
                </Field>
              </div>
            ))}
            {groups.length === 0 && <Notice tone="info">{tx('No groups. Add one to set rules.', 'Belum ada grup. Tambahkan satu untuk membuat aturan.')}</Notice>}
          </Section>

          <Section title={tx('Sitemap URLs', 'URL sitemap')}>
            <Field id="sm-urls" label={tx('One per line: URL, then optional lastmod and priority', 'Satu per baris: URL, lalu lastmod dan priority (opsional)')} hint={tx('For example: https://example.com/ 2026-12-25 1.0', 'Misalnya: https://example.com/ 2026-12-25 1.0')}>
              <TextArea id="sm-urls" mono rows={10} value={sitemapText} onChange={(e) => setSitemapText(e.target.value)} spellCheck={false} />
            </Field>
          </Section>
        </div>

        {issues.map((i) => (
          <Notice key={`${i.level}-${i.message.en}`} tone={i.level === 'info' ? 'info' : 'error'}>{tx(i.message.en, i.message.id)}</Notice>
        ))}

        <div className="grid gap-6 lg:grid-cols-2">
          <Section title="robots.txt" actions={<CopyBtn value={robots} label={tx('Copy', 'Salin')} />}>
            <pre className="max-h-80 overflow-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[12px] leading-relaxed whitespace-pre">{robots}</pre>
            <Btn size="sm" className="self-start" onClick={() => save(robots, 'robots.txt', 'text/plain')}>
              <Download className="h-3.5 w-3.5" aria-hidden />
              {tx('Download robots.txt', 'Unduh robots.txt')}
            </Btn>
          </Section>
          <Section title="sitemap.xml" actions={<CopyBtn value={sitemapXml} label={tx('Copy', 'Salin')} />}>
            <pre className="max-h-80 overflow-auto rounded-d border border-d-border bg-d-raised p-3 font-mono text-[12px] leading-relaxed whitespace-pre">{sitemapXml}</pre>
            <Btn size="sm" className="self-start" onClick={() => save(sitemapXml, 'sitemap.xml', 'application/xml')}>
              <Download className="h-3.5 w-3.5" aria-hidden />
              {tx('Download sitemap.xml', 'Unduh sitemap.xml')}
            </Btn>
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
