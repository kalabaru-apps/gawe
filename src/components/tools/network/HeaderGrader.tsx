'use client'

/**
 * HTTP security header grader (network category, URLs and HTTP).
 * You paste response headers copied from browser devtools. Nothing is fetched and nothing is stored.
 * Cookie values are never shown, only cookie names and their flags.
 */

import { useState } from 'react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextArea, Chip, Section, Notice, Stat } from '@/components/domain/kit'
import { parseHeaderText, gradeHeaders } from '@/lib/network/headers'
import type { Msg, Status } from '@/lib/network/headers'

const EXAMPLES: { en: string; id: string; text: string }[] = [
  {
    en: 'Typical gaps', id: 'Celah umum',
    text: `HTTP/2 200
strict-transport-security: max-age=31536000; includeSubDomains
content-security-policy: default-src 'self'; script-src 'self' 'unsafe-inline'
x-content-type-options: nosniff
referrer-policy: strict-origin-when-cross-origin
set-cookie: session=abc123; Path=/; HttpOnly`,
  },
  {
    en: 'Strong', id: 'Kuat',
    text: `HTTP/2 200
strict-transport-security: max-age=63072000; includeSubDomains; preload
content-security-policy: default-src 'none'; script-src 'self'; frame-ancestors 'none'
x-content-type-options: nosniff
referrer-policy: no-referrer
permissions-policy: camera=(), microphone=(), geolocation=()
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-origin
cross-origin-embedder-policy: require-corp
set-cookie: sid=xyz; Path=/; Secure; HttpOnly; SameSite=Strict`,
  },
  {
    en: 'Weak', id: 'Lemah',
    text: `HTTP/1.1 200 OK
server: example
x-powered-by: PHP/8.1
referrer-policy: unsafe-url
set-cookie: token=1; Path=/
set-cookie: pref=dark; SameSite=None`,
  },
]

const STATUS_LABEL: Record<Status, Msg> = {
  pass: { en: 'Pass', id: 'Lulus' },
  warn: { en: 'Weak', id: 'Lemah' },
  fail: { en: 'Fail', id: 'Gagal' },
}
const STATUS_CLASS: Record<Status, string> = {
  pass: 'text-emerald-800 dark:text-emerald-200',
  warn: 'text-amber-800 dark:text-amber-200',
  fail: 'text-red-800 dark:text-red-200',
}

export default function HeaderGrader() {
  const tx = useInlineText()
  const [text, setText] = useState(EXAMPLES[0].text)

  const parsed = parseHeaderText(text)
  const grade = gradeHeaders(parsed.headers)
  const t = (m: Msg) => tx(m.en, m.id)

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Grades the security headers of a page: HSTS, CSP, nosniff, framing, Referrer-Policy, Permissions-Policy, cross-origin headers, and cookie flags. Grade A to F.',
              'Menilai header keamanan sebuah halaman: HSTS, CSP, nosniff, pembingkaian, Referrer-Policy, Permissions-Policy, header lintas-origin, dan flag cookie. Nilai A sampai F.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'Paste the response headers from devtools (Network, then Response Headers). This tool never fetches a URL and does not store the text.',
              'Tempel header respons dari devtools (Network, lalu Response Headers). Alat ini tidak pernah mengambil URL dan tidak menyimpan teks.',
            )}
          </p>
        </header>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-d-muted">{tx('Try an example:', 'Coba contoh:')}</span>
          {EXAMPLES.map((e) => (
            <Chip key={e.en} on={text === e.text} onClick={() => setText(e.text)}>{tx(e.en, e.id)}</Chip>
          ))}
        </div>

        <Field id="hdr-input" label={tx('Response headers', 'Header respons')} hint={tx('One header per line. Lines without a colon are skipped.', 'Satu header per baris. Baris tanpa titik dua dilewati.')}>
          <TextArea id="hdr-input" mono rows={8} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        </Field>

        {parsed.headers.length === 0 ? (
          <Notice tone="error">{tx('No headers found. Paste lines like "name: value".', 'Tidak ada header. Tempel baris seperti "nama: nilai".')}</Notice>
        ) : (
          <>
            <Section title={tx('Grade', 'Nilai')}>
              <div className="flex flex-wrap items-end gap-6">
                <Stat label={tx('Grade', 'Nilai')} value={grade.letter} tone="display" />
                <Stat label={tx('Score', 'Skor')} value={`${grade.percent}%`} note={`${grade.earned} / ${grade.total}`} tone="mono" />
                <Stat label={tx('Headers read', 'Header terbaca')} value={parsed.headers.length} note={parsed.ignored ? tx(`${parsed.ignored} line(s) skipped`, `${parsed.ignored} baris dilewati`) : undefined} tone="mono" />
              </div>
            </Section>

            <Section title={tx('Checks', 'Pemeriksaan')}>
              <ul className="flex flex-col divide-y divide-d-border/70 rounded-d border border-d-border">
                {grade.checks.map((c) => (
                  <li key={c.key} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-baseline sm:gap-3">
                    <span className="w-56 shrink-0 text-sm font-medium">{t(c.label)}</span>
                    <span className={`w-16 shrink-0 text-sm font-semibold ${STATUS_CLASS[c.status]}`}>{t(STATUS_LABEL[c.status])}</span>
                    <span className="min-w-0 flex-1 break-words text-sm text-d-muted">{t(c.note)}</span>
                    <span className="shrink-0 font-mono text-xs text-d-muted">{c.points}/{c.max}</span>
                  </li>
                ))}
              </ul>
            </Section>
          </>
        )}

        <p className="text-xs text-d-muted">
          {tx(
            'Scoring is a guide, not a certification. Weights: HSTS and CSP 15 and 20 points, the rest 5 to 10. Half points for a weak value.',
            'Skor hanya panduan, bukan sertifikasi. Bobot: HSTS 15 dan CSP 20 poin, sisanya 5 sampai 10. Setengah poin untuk nilai lemah.',
          )}
        </p>
      </Column>
    </Scroll>
  )
}
