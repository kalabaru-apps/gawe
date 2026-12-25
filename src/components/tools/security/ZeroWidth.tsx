'use client'

/** Zero-width, bidi-control and mixed-script lookalike finder. Scans text in this page; nothing is sent or saved. */
import { useMemo, useState, type ReactNode } from 'react'
import type { ToolProps } from '@/types'
import { Scroll, Column, Section, Field, TextArea, Stat, Notice, CopyBtn, Btn, Chip, Empty } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { scanText, hexCp, ZERO_WIDTH, BIDI_CONTROLS } from '@/lib/security/unicode-scan'

// Sample with a zero-width space, a right-to-left override and a Cyrillic "а" inside a Latin word. Written as escapes so the source stays readable.
const SAMPLE = 'Transfer ke rek\u200b 1234 untuk pa\u0430ypal\u2060.com\u202e lias\u202c \u200dselesai'

export default function ZeroWidth({ onOutput }: ToolProps) {
  const tx = useInlineText()
  const [text, setText] = useState(SAMPLE)
  const scan = useMemo(() => scanText(text), [text])

  const specialAt = useMemo(() => {
    const map = new Map<number, 'zw' | 'bidi'>()
    for (const h of scan.zeroWidth) map.set(h.index, 'zw')
    for (const h of scan.bidi) map.set(h.index, 'bidi')
    return map
  }, [scan])

  // Preview: each invisible character becomes a visible [U+XXXX] tag; lookalike words are wrapped in a marked span.
  const preview = useMemo(() => {
    const lookIdx = new Map<number, string>()
    for (const w of scan.lookalikes) lookIdx.set(w.index, w.word)
    const nodes: ReactNode[] = []
    let i = 0
    let key = 0
    while (i < text.length) {
      const word = lookIdx.get(i)
      if (word) {
        nodes.push(<mark key={key++} className="rounded-sm bg-amber-200 px-0.5 text-d-ink dark:bg-amber-700/60" title={tx('Mixed-script word', 'Kata campuran skrip')}>{word}</mark>)
        i += word.length
        continue
      }
      const cp = text.codePointAt(i) ?? 0
      const ch = String.fromCodePoint(cp)
      const kind = specialAt.get(i)
      if (kind) {
        nodes.push(<mark key={key++} className="rounded-sm bg-red-200 px-0.5 font-mono text-[11px] text-d-ink dark:bg-red-800/70" title={ZERO_WIDTH[cp] ?? BIDI_CONTROLS[cp]}>[{hexCp(cp)}]</mark>)
      } else {
        nodes.push(ch)
      }
      i += ch.length
    }
    return nodes
  }, [text, scan, specialAt, tx])

  const total = scan.zeroWidth.length + scan.bidi.length + scan.lookalikes.length

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx(
            'Finds invisible zero-width characters, bidi (text direction) controls and words that mix Latin with Cyrillic or Greek lookalikes.',
            'Menemukan karakter zero-width tak terlihat, kontrol arah teks (bidi), dan kata yang mencampur huruf Latin dengan huruf Kiril atau Yunani yang mirip.',
          )}
        </p>
        <p className="text-xs text-d-muted">
          {tx(
            'It does not detect every spoof, and it cannot tell if a word is a real brand. It does not check links or send text anywhere.',
            'Tidak mendeteksi semua penipuan, dan tidak bisa memastikan apakah sebuah kata merek asli. Tidak memeriksa tautan dan tidak mengirim teks ke mana pun.',
          )}
        </p>

        <Section title={tx('Text to scan', 'Teks untuk dipindai')}>
          <Field id="zw-in" label={tx('Paste text', 'Tempel teks')}>
            <TextArea id="zw-in" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Chip on={text === SAMPLE} onClick={() => setText(SAMPLE)}>{tx('Load example', 'Muat contoh')}</Chip>
            <Chip on={text === ''} onClick={() => setText('')}>{tx('Clear', 'Kosongkan')}</Chip>
          </div>
        </Section>

        {text === '' && <Empty title={tx('Nothing to scan', 'Tidak ada teks')}>{tx('Paste text above, or load the example.', 'Tempel teks di atas, atau muat contohnya.')}</Empty>}

        {text !== '' && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <Stat label={tx('Zero-width', 'Zero-width')} value={scan.zeroWidth.length} />
              <Stat label={tx('Bidi controls', 'Kontrol bidi')} value={scan.bidi.length} />
              <Stat label={tx('Mixed-script words', 'Kata campuran')} value={scan.lookalikes.length} />
            </div>

            {total === 0 ? (
              <Notice tone="ok">{tx('No hidden characters or mixed-script words found.', 'Tidak ada karakter tersembunyi atau kata campuran skrip.')}</Notice>
            ) : (
              <Notice tone="error">{tx(`${total} suspicious item(s) found. Highlighted below.`, `${total} hal mencurigakan ditemukan. Disorot di bawah.`)}</Notice>
            )}

            <Section title={tx('Highlighted preview', 'Pratinjau sorotan')}>
              <div className="whitespace-pre-wrap break-words rounded-d bg-d-surface p-3 text-sm leading-relaxed">{preview}</div>
              <ul className="flex flex-col gap-1 text-xs text-d-muted">
                {scan.zeroWidth.map((h, k) => <li key={`z${k}`}>{hexCp(h.cp)} · {h.name} · {tx('index', 'indeks')} {h.index}</li>)}
                {scan.bidi.map((h, k) => <li key={`b${k}`}>{hexCp(h.cp)} · {h.name} · {tx('index', 'indeks')} {h.index}</li>)}
                {scan.lookalikes.map((w, k) => <li key={`l${k}`}>&quot;{w.word}&quot; · {w.scripts.join(' + ')} · {tx('index', 'indeks')} {w.index}</li>)}
              </ul>
            </Section>

            <Section title={tx('Sanitized copy', 'Salinan bersih')}>
              <p className="text-xs text-d-muted">
                {tx(
                  'Removes zero-width and bidi control characters. It does not change lookalike letters, and it also removes ZWJ, which can split emoji.',
                  'Menghapus karakter zero-width dan kontrol bidi. Huruf mirip tidak diubah, dan ZWJ ikut dihapus sehingga emoji gabungan bisa terpisah.',
                )}
              </p>
              <output className="block whitespace-pre-wrap break-words rounded-d bg-d-surface p-3 text-sm">{scan.sanitized}</output>
              <div className="flex flex-wrap gap-2">
                <CopyBtn value={scan.sanitized} label={tx('Copy clean text', 'Salin teks bersih')} />
                <Btn size="sm" onClick={() => { downloadBlob(new Blob([scan.sanitized], { type: 'text/plain' }), 'clean.txt'); onOutput({}, { zeroWidth: scan.zeroWidth.length, bidi: scan.bidi.length, lookalikes: scan.lookalikes.length }) }}>
                  {tx('Download .txt', 'Unduh .txt')}
                </Btn>
              </div>
            </Section>
          </>
        )}
      </Column>
    </Scroll>
  )
}
