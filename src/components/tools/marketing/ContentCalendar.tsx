'use client'

/** Plan posts per day in a month grid. Exports ICS (any calendar app) and CSV (any sheet). Nothing is posted or uploaded. */
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Plus, Trash2 } from 'lucide-react'
import type { ToolProps } from '@/types'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { Scroll, Column, Field, TextInput, TextArea, Select, Seg, Btn, IconBtn, Notice, Section } from '@/components/domain/kit'
import { PLATFORMS, STATUSES, monthGrid, isValidIsoDate, toIcs, toCsv } from '@/lib/marketing/calendar'
import type { Post, Platform, Status } from '@/lib/marketing/calendar'

const PLATFORM_LABEL: Record<Platform, string> = {
  instagram: 'Instagram', tiktok: 'TikTok', linkedin: 'LinkedIn', x: 'X', facebook: 'Facebook', wa_status: 'WhatsApp Status', email: 'Email',
}

const SAMPLE: Post[] = [
  { id: 's1', date: '2026-12-28', platform: 'instagram', status: 'scheduled', caption: 'Tips akhir tahun: 3 hal yang perlu dicek sebelum promo Januari' },
  { id: 's2', date: '2026-12-30', platform: 'linkedin', status: 'draft', caption: 'Recap kuartal: apa yang berhasil dan apa yang tidak' },
  { id: 's3', date: '2026-12-31', platform: 'wa_status', status: 'idea', caption: 'Ucapan tahun baru + kode promo' },
]

const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

export default function ContentCalendar(_: ToolProps) {
  const tx = useInlineText()
  const [ym, setYm] = useState({ y: 2026, m: 12 })
  const [posts, setPosts] = useState<Post[]>(SAMPLE)
  const [selected, setSelected] = useState('2026-12-28')
  const [platform, setPlatform] = useState<Platform>('instagram')
  const [status, setStatus] = useState<Status>('draft')
  const [caption, setCaption] = useState('')

  const weeks = useMemo(() => monthGrid(ym.y, ym.m), [ym])
  const byDate = useMemo(() => {
    const map = new Map<string, Post[]>()
    for (const p of posts) map.set(p.date, [...(map.get(p.date) ?? []), p])
    return map
  }, [posts])
  const dayPosts = byDate.get(selected) ?? []
  const monthLabel = new Intl.DateTimeFormat(tx('en-GB', 'id-ID'), { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(ym.y, ym.m - 1, 1)))
  const statusLabel = (s: Status) => ({ idea: tx('Idea', 'Ide'), draft: tx('Draft', 'Draf'), scheduled: tx('Scheduled', 'Terjadwal'), posted: tx('Posted', 'Sudah tayang') })[s]

  const shift = (delta: number) => setYm(({ y, m }) => {
    const t = m - 1 + delta
    return { y: y + Math.floor(t / 12), m: ((t % 12) + 12) % 12 + 1 }
  })
  const add = () => {
    if (!isValidIsoDate(selected) || !caption.trim()) return
    setPosts((list) => [...list, { id: newId(), date: selected, platform, status, caption: caption.trim() }])
    setCaption('')
  }
  const remove = (id: string) => setPosts((list) => list.filter((p) => p.id !== id))

  return (
    <Scroll>
      <Column width="xl">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-lg font-semibold">{tx('Content calendar and social planner', 'Kalender konten dan perencana sosial')}</h1>
          <p className="text-sm text-d-muted">{tx('Plans posts per day and exports them to ICS or CSV.', 'Merencanakan postingan per hari dan mengekspornya ke ICS atau CSV.')}</p>
          <p className="text-sm text-d-muted">{tx('It does not publish anything or connect to any platform. Posts live in this page until you download them.', 'Tidak memposting apa pun dan tidak terhubung ke platform. Postingan hanya ada di halaman ini sampai Anda mengunduhnya.')}</p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <Section title={monthLabel} actions={
            <div className="flex gap-2">
              <IconBtn label={tx('Previous month', 'Bulan sebelumnya')} onClick={() => shift(-1)}><ChevronLeft className="h-4 w-4" aria-hidden /></IconBtn>
              <IconBtn label={tx('Next month', 'Bulan berikutnya')} onClick={() => shift(1)}><ChevronRight className="h-4 w-4" aria-hidden /></IconBtn>
            </div>
          }>
            <div className="grid grid-cols-7 gap-1 text-center text-xs text-d-muted">
              {[tx('Mon', 'Sen'), tx('Tue', 'Sel'), tx('Wed', 'Rab'), tx('Thu', 'Kam'), tx('Fri', 'Jum'), tx('Sat', 'Sab'), tx('Sun', 'Min')].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
              {weeks.flat().map((date, i) => {
                if (!date) return <div key={`pad-${i}`} aria-hidden />
                const n = byDate.get(date)?.length ?? 0
                const on = date === selected
                return (
                  <button
                    key={date}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${date}, ${n} ${tx('posts', 'postingan')}`}
                    onClick={() => setSelected(date)}
                    className={`flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-d border text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-d-accent sm:min-h-12 ${on ? 'border-d-accent bg-d-accent text-d-accent-ink' : 'border-d-border bg-d-raised text-d-ink hover:bg-d-border/40'}`}
                  >
                    {Number(date.slice(8))}
                    {n > 0 && <span className="text-[10px] leading-none">{n}</span>}
                  </button>
                )
              })}
            </div>
          </Section>

          <div className="flex flex-col gap-6">
            <Section title={tx('New post', 'Postingan baru')}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={tx('Date', 'Tanggal')} id="cal-date" error={isValidIsoDate(selected) ? undefined : tx('Pick a valid date.', 'Pilih tanggal yang valid.')}>
                  <TextInput id="cal-date" type="date" value={selected} onChange={(e) => e.target.value && setSelected(e.target.value)} className="h-11 sm:h-9" />
                </Field>
                <Field label={tx('Platform', 'Platform')} id="cal-platform">
                  <Select id="cal-platform" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)} className="h-11 sm:h-9">
                    {PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}
                  </Select>
                </Field>
              </div>
              <Seg label={tx('Status', 'Status')} value={status} onChange={setStatus} options={STATUSES.map((s) => ({ value: s, label: statusLabel(s) }))} />
              <Field label={tx('Caption', 'Caption')} id="cal-caption" hint={tx('Plain text. Count limits in the Caption Counter tool.', 'Teks biasa. Batas karakter ada di alat Penghitung Caption.')}>
                <TextArea id="cal-caption" rows={3} value={caption} onChange={(e) => setCaption(e.target.value)} />
              </Field>
              <Btn variant="primary" size="lg" onClick={add} disabled={!caption.trim() || !isValidIsoDate(selected)}>
                <Plus className="h-4 w-4" aria-hidden />{tx('Add to', 'Tambah ke')} {selected}
              </Btn>
            </Section>

            <Section title={`${tx('Posts on', 'Postingan pada')} ${selected} (${dayPosts.length})`}>
              {dayPosts.length === 0
                ? <Notice>{tx('No posts on this day yet.', 'Belum ada postingan di hari ini.')}</Notice>
                : (
                  <ul className="flex flex-col gap-2">
                    {dayPosts.map((p) => (
                      <li key={p.id} className="flex items-start gap-3 rounded-d border border-d-border bg-d-raised p-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-d-muted">{PLATFORM_LABEL[p.platform]} · {statusLabel(p.status)}</p>
                          <p className="break-words text-sm">{p.caption}</p>
                        </div>
                        <IconBtn label={tx('Delete post', 'Hapus postingan')} onClick={() => remove(p.id)}><Trash2 className="h-4 w-4" aria-hidden /></IconBtn>
                      </li>
                    ))}
                  </ul>
                )}
            </Section>

            <div className="flex flex-wrap gap-2">
              <Btn onClick={() => downloadBlob(new Blob([toIcs(posts)], { type: 'text/calendar;charset=utf-8' }), 'kalender-konten.ics')} disabled={posts.length === 0}>
                <Download className="h-4 w-4" aria-hidden />ICS
              </Btn>
              <Btn onClick={() => downloadBlob(new Blob(['\uFEFF' + toCsv(posts)], { type: 'text/csv;charset=utf-8' }), 'kalender-konten.csv')} disabled={posts.length === 0}>
                <Download className="h-4 w-4" aria-hidden />CSV
              </Btn>
            </div>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
