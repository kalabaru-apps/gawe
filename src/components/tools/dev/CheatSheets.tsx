'use client'

/** Offline cheat sheets with search, sheet filter and a print view. Data is bundled; nothing is fetched. */
import { useState } from 'react'
import { Printer } from 'lucide-react'
import { Scroll, Column, Btn, Chip, Empty, TextInput } from '@/components/domain/kit'
import { DataStamp } from '@/components/domain/DataStamp'
import { data, cheatsheets } from '@/data/cheatsheets'
import { searchSheets } from '@/lib/dev/cheatsheets'
import { useInlineText } from '@/lib/i18n/inline'

export default function CheatSheets() {
  const tx = useInlineText()
  const [query, setQuery] = useState('')
  const [sheetId, setSheetId] = useState('all')
  const hits = searchSheets(cheatsheets, query, sheetId)
  const count = hits.reduce((n, h) => n + h.items.length, 0)

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted print:hidden">
          {tx(
            'Quick reference for git, regex, SQL, bash, HTTP status codes, cron and Excel formulas. Works offline and runs in this browser only.',
            'Referensi cepat untuk git, regex, SQL, bash, kode status HTTP, cron, dan rumus Excel. Berjalan offline di browser ini.',
          )}
        </p>

        <div className="flex flex-col gap-3 print:hidden">
          <label htmlFor="cs-search" className="text-sm font-medium text-d-ink">{tx('Search', 'Cari')}</label>
          <TextInput
            id="cs-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tx('for example: lookahead, 404, JUMLAH', 'misalnya: lookahead, 404, JUMLAH')}
            autoComplete="off"
          />
          <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Sheets', 'Lembar')}>
            <Chip on={sheetId === 'all'} onClick={() => setSheetId('all')}>{tx('All', 'Semua')}</Chip>
            {cheatsheets.map((s) => (
              <Chip key={s.id} on={sheetId === s.id} onClick={() => setSheetId(s.id)}>{tx(s.title, s.titleId ?? s.title)}</Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-d-muted" aria-live="polite">{count} {tx(count === 1 ? 'entry' : 'entries', 'entri')}</p>
            <Btn size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" aria-hidden />
              {tx('Print', 'Cetak')}
            </Btn>
          </div>
        </div>

        <DataStamp data={data} />

        {hits.length === 0 && (
          <Empty title={tx('Nothing matches', 'Tidak ada yang cocok')}>
            {tx('Try a shorter word, or clear the search and pick a sheet.', 'Coba kata yang lebih pendek, atau hapus pencarian dan pilih lembar.')}
          </Empty>
        )}

        {hits.map(({ sheet, items }) => (
          <section key={sheet.id} className="flex flex-col gap-2 break-inside-avoid">
            <h2 className="font-display text-sm font-semibold">{tx(sheet.title, sheet.titleId ?? sheet.title)}</h2>
            <div className="overflow-hidden rounded-d border border-d-border">
              {items.map((it) => (
                <div key={it.code} className="grid gap-1 border-b border-d-border/70 px-3 py-2 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:gap-4">
                  <code className="min-w-0 break-all font-mono text-[13px] text-d-ink">{it.code}</code>
                  <span className="min-w-0 text-sm text-d-muted">{tx(it.en, it.id ?? it.en)}</span>
                </div>
              ))}
            </div>
          </section>
        ))}
      </Column>
    </Scroll>
  )
}
