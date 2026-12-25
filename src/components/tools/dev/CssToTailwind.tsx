'use client'

/** CSS to Tailwind v4 utility classes for common properties. Unmapped declarations stay as [prop:value]. */
import { useMemo, useState } from 'react'
import { Scroll, Column, Section, Notice, CopyBtn, TextArea, Switch, Chip, Btn } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { convertCss } from '@/lib/dev/css-tailwind'

const EX_CARD = `.card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 24px;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  max-width: 480px;
  margin: 0 auto;
}
.card:hover { transform: translateY(-2px); }
.title {
  font-size: 20px;
  font-weight: 600;
  color: #111827;
  line-height: 1.25;
  clip-path: polygon(0 0, 100% 0, 100% 90%, 0 100%);
}`
const EX_BTN = `background-color: #3b82f6;
color: white;
padding: 8px 16px;
border-radius: 6px;
font-weight: 500;
cursor: pointer;
transition: all 0.2s ease-in-out;
backdrop-filter: blur(4px);`

export default function CssToTailwind() {
  const tx = useInlineText()
  const [css, setCss] = useState(EX_CARD)
  const [palette, setPalette] = useState(true)
  const [inline, setInline] = useState(true)
  const res = useMemo(() => convertCss(css, { palette }), [css, palette])
  const all = res.groups.map((g) => `${g.selector}: ${[...g.classes, ...(inline ? g.arbitrary : [])].join(' ')}`).join('\n')

  return (
    <Scroll>
      <Column width="xl">
        <p className="text-sm text-d-muted">{tx('Turns CSS rules or declarations into Tailwind v4 utility classes, one class string per selector.', 'Mengubah aturan atau deklarasi CSS menjadi kelas utilitas Tailwind v4, satu string kelas per selector.')}</p>
        <p className="text-xs text-d-muted">{tx('Covers common properties only. Pseudo-classes, media queries and nested rules are not converted; check the result in your project.', 'Hanya properti umum. Pseudo-class, media query, dan aturan bersarang tidak dikonversi; periksa hasilnya di proyek Anda.')}</p>
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
          <Section title="CSS">
            <div className="flex flex-wrap gap-2">
              <Chip on={css === EX_CARD} onClick={() => setCss(EX_CARD)}>{tx('Card example', 'Contoh kartu')}</Chip>
              <Chip on={css === EX_BTN} onClick={() => setCss(EX_BTN)}>{tx('Button declarations', 'Deklarasi tombol')}</Chip>
              <Btn size="sm" variant="quiet" onClick={() => setCss('')}>{tx('Clear', 'Hapus')}</Btn>
            </div>
            <TextArea mono rows={16} aria-label="CSS" value={css} onChange={(e) => setCss(e.target.value)} spellCheck={false} />
            <Switch checked={palette} onChange={setPalette} label={tx('Use palette names for exact matches (gray, red, blue, green)', 'Pakai nama palet untuk yang persis sama (gray, red, blue, green)')} />
            <Switch checked={inline} onChange={setInline} label={tx('Add unmapped declarations as [prop:value] classes', 'Tambahkan deklarasi tak terpetakan sebagai kelas [prop:value]')} />
            <p className="text-xs text-d-muted">{tx('Palette matches use the classic Tailwind hex values. Tailwind v4 stores its colours as oklch, which looks the same but is not byte-identical. Turn the switch off to keep your exact hex.', 'Kecocokan palet memakai nilai hex Tailwind klasik. Tailwind v4 menyimpan warnanya sebagai oklch, tampilannya sama tetapi tidak identik persis. Matikan sakelar untuk mempertahankan hex Anda.')}</p>
          </Section>
          <Section title={tx('Tailwind classes', 'Kelas Tailwind')} actions={res.groups.length > 1 ? <CopyBtn value={all} label={tx('Copy all', 'Salin semua')} /> : undefined}>
            {res.groups.length === 0 && <Notice tone="info">{tx('Paste CSS to convert.', 'Tempel CSS untuk dikonversi.')}</Notice>}
            {res.groups.map((g, i) => {
              const cls = [...g.classes, ...(inline ? g.arbitrary : [])].join(' ')
              return (
                <div key={i} className="rounded-d border border-d-border bg-d-raised p-3">
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-xs text-d-muted break-all">{g.selector}</code>
                    <CopyBtn value={cls} label={tx('Copy', 'Salin')} />
                  </div>
                  <p className="mt-2 font-mono text-[13px] leading-relaxed text-d-ink break-words">{cls || tx('(nothing to convert)', '(tidak ada yang dikonversi)')}</p>
                  {g.arbitrary.length > 0 && <p className="mt-2 text-xs text-d-muted">{tx(`${g.arbitrary.length} declaration(s) have no utility and became arbitrary properties.`, `${g.arbitrary.length} deklarasi tidak punya utilitas dan menjadi properti arbitrer.`)}</p>}
                </div>
              )
            })}
            {res.skipped.length > 0 && <Notice tone="info">{tx('Not converted: ', 'Tidak dikonversi: ')}{res.skipped.join(', ')}</Notice>}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
