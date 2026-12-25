'use client'

/** User-Agent inspector: parse a UA string or this browser's own UA, and read the client hints the browser exposes. Nothing is sent. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Field, TextArea, Btn, Chip, Section, Row, Notice } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { parseUa, SAMPLE_UAS } from '@/lib/network/ua'

const UNKNOWN = 'Unknown' // sentinel from parseUa when no pattern matched

interface Hints {
  brands: string[]
  mobile: boolean | null
  platform: string
  high: Record<string, string>
}

interface UaDataLike {
  brands?: Array<{ brand: string; version: string }>
  mobile?: boolean
  platform?: string
  getHighEntropyValues?: (keys: string[]) => Promise<Record<string, unknown>>
}

const navUaData = (): UaDataLike | undefined =>
  typeof navigator === 'undefined' ? undefined : (navigator as unknown as { userAgentData?: UaDataLike }).userAgentData

export default function UserAgent() {
  const tx = useInlineText()
  const [ua, setUa] = useState(SAMPLE_UAS[0].ua)
  const [hints, setHints] = useState<Hints | null>(null)
  const [hintError, setHintError] = useState('')

  const info = useMemo(() => parseUa(ua), [ua])
  const deviceLabel: Record<string, string> = {
    desktop: tx('Desktop', 'Desktop'),
    phone: tx('Phone', 'Ponsel'),
    tablet: tx('Tablet', 'Tablet'),
    bot: tx('Bot or crawler', 'Bot atau crawler'),
    unknown: tx('Unknown', 'Tidak diketahui'),
  }

  const shown = (v: string) => (v === UNKNOWN ? tx('Unknown', 'Tidak diketahui') : v)

  const useThisBrowser = () => {
    setUa(navigator.userAgent)
  }

  const readHints = async () => {
    setHintError('')
    const data = navUaData()
    if (!data) {
      setHints(null)
      setHintError(tx('This browser does not expose client hints (navigator.userAgentData). The User-Agent string is still shown above.', 'Browser ini tidak menyediakan client hints (navigator.userAgentData). String User-Agent tetap ditampilkan di atas.'))
      return
    }
    let high: Record<string, string> = {}
    try {
      if (data.getHighEntropyValues) {
        const v = await data.getHighEntropyValues(['platformVersion', 'architecture', 'model', 'uaFullVersion'])
        high = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x ?? '')]))
      }
    } catch {
      setHintError(tx('High-entropy hints were refused by the browser. Showing the basic hints.', 'Browser menolak high-entropy hints. Menampilkan hint dasar.'))
    }
    setHints({
      brands: (data.brands ?? []).map((b) => `${b.brand} ${b.version}`),
      mobile: typeof data.mobile === 'boolean' ? data.mobile : null,
      platform: data.platform ?? '',
      high,
    })
  }

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Reads a User-Agent string and works out the browser, engine, operating system and device class.', 'Membaca string User-Agent dan menentukan browser, mesin, sistem operasi, serta jenis perangkat.')}
        </p>
        <p className="text-xs text-d-muted">
          {tx('Guesses from patterns, so it can be wrong. Browsers also freeze and shorten their User-Agent, so a version can be a placeholder. Nothing is sent.', 'Ini tebakan dari pola, jadi bisa keliru. Browser juga membekukan dan memendekkan User-Agent, jadi versi bisa berupa angka pengganti. Tidak ada yang dikirim.')}
        </p>

        <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Try an example', 'Coba contoh')}>
          {SAMPLE_UAS.map((s) => (
            <Chip key={s.label.en} on={ua === s.ua} onClick={() => setUa(s.ua)}>{tx(s.label.en, s.label.id)}</Chip>
          ))}
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6 flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <Field id="ua-input" label="User-Agent">
              <TextArea id="ua-input" mono rows={5} value={ua} onChange={(e) => setUa(e.target.value)} spellCheck={false} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Btn onClick={useThisBrowser}>{tx('Use this browser', 'Pakai browser ini')}</Btn>
              <Btn onClick={readHints}>{tx('Read client hints', 'Baca client hints')}</Btn>
            </div>
            {hintError && <Notice tone="info">{hintError}</Notice>}
          </div>

          <div className="flex flex-col gap-5">
            {ua.trim() === '' ? (
              <Notice tone="info">{tx('Paste a User-Agent string or use this browser.', 'Tempel string User-Agent atau pakai browser ini.')}</Notice>
            ) : (
              <Section title={tx('Parsed', 'Hasil uraian')}>
                <dl className="flex flex-col rounded-d border border-d-border bg-d-raised px-4">
                  <Row label={tx('Browser', 'Browser')} value={shown(info.browser)} />
                  <Row label={tx('Browser version', 'Versi browser')} value={info.browserVersion || '-'} mono />
                  <Row label={tx('Engine', 'Mesin')} value={shown(info.engine)} />
                  <Row label={tx('Operating system', 'Sistem operasi')} value={info.osVersion ? `${shown(info.os)} ${info.osVersion}` : shown(info.os)} />
                  <Row label={tx('Device', 'Perangkat')} value={deviceLabel[info.device] ?? info.device} />
                </dl>
              </Section>
            )}

            {hints && (
              <Section title="Client hints">
                <dl className="flex flex-col rounded-d border border-d-border bg-d-raised px-4">
                  <Row label={tx('Brands', 'Merek')} value={hints.brands.join(', ') || '-'} />
                  <Row label={tx('Mobile', 'Mobile')} value={hints.mobile === null ? '-' : hints.mobile ? tx('Yes', 'Ya') : tx('No', 'Tidak')} />
                  <Row label={tx('Platform', 'Platform')} value={hints.platform || '-'} />
                  {Object.entries(hints.high).map(([k, v]) => <Row key={k} label={k} value={v || '-'} mono />)}
                </dl>
              </Section>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
