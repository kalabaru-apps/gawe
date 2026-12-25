'use client'

/** .gitignore builder (stack patterns from src/data) and MIT or Apache-2.0 LICENSE writer. Runs in the browser. */
import { useState } from 'react'
import { Scroll, Column, Section, Btn, CopyBtn, Notice, Seg, TextArea, TextInput, Field, Chip } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { GITIGNORE_TEMPLATES } from '@/data/gitignore-templates'
import { buildGitignore } from '@/lib/dev/gitignore'
import { licenseText, LICENSE_LABELS, type LicenseId } from '@/lib/dev/licenses'

export default function Gitignore() {
  const tx = useInlineText()
  const [stacks, setStacks] = useState<string[]>(['node', 'macos'])
  const [extra, setExtra] = useState('')
  const [license, setLicense] = useState<LicenseId>('mit')
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [holder, setHolder] = useState('')

  const toggle = (id: string) => setStacks((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const picked = GITIGNORE_TEMPLATES.filter((t) => stacks.includes(t.id))
  const gitignore = buildGitignore(picked, extra.split('\n'))
  const lic = licenseText(license, year, holder)

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Builds a .gitignore from the stacks you pick and writes an MIT or Apache-2.0 LICENSE file.', 'Membuat .gitignore dari tumpukan yang Anda pilih dan menulis file LICENSE MIT atau Apache-2.0.')}
        </p>
        <p className="text-xs text-d-muted">{tx('The patterns are a short starting list, not a full copy of github/gitignore. Check them against your project. This is not legal advice.', 'Pola ini daftar awal yang singkat, bukan salinan lengkap github/gitignore. Periksa terhadap proyek Anda. Ini bukan nasihat hukum.')}</p>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
          <Section title={tx('Stacks', 'Tumpukan')}>
            <div className="flex flex-wrap gap-2">
              {GITIGNORE_TEMPLATES.map((t) => (
                <Chip key={t.id} on={stacks.includes(t.id)} onClick={() => toggle(t.id)}>{t.label}</Chip>
              ))}
            </div>
            <Field id="gi-extra" label={tx('Your own patterns', 'Pola Anda sendiri')} hint={tx('One per line', 'Satu per baris')}>
              <TextArea id="gi-extra" mono rows={4} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder=".env" />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" onClick={() => setStacks(['node', 'macos', 'windows', 'vscode'])}>{tx('Try an example', 'Coba contoh')}</Btn>
            </div>
          </Section>

          <Section title=".gitignore" actions={<CopyBtn value={gitignore} label={tx('Copy', 'Salin')} />}>
            {picked.length === 0 && !extra.trim() && <Notice tone="info">{tx('Pick at least one stack or add a pattern.', 'Pilih minimal satu tumpukan atau tambahkan satu pola.')}</Notice>}
            <pre className="max-h-72 overflow-auto whitespace-pre rounded-d border border-d-border p-2 font-mono text-xs">{gitignore}</pre>
            <Btn size="sm" onClick={() => downloadBlob(new Blob([gitignore], { type: 'text/plain' }), '.gitignore')}>{tx('Download .gitignore', 'Unduh .gitignore')}</Btn>
          </Section>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
          <Section title={tx('LICENSE', 'LICENSE')}>
            <Seg label={tx('License', 'Lisensi')} value={license} onChange={setLicense} options={(Object.keys(LICENSE_LABELS) as LicenseId[]).map((id) => ({ value: id, label: LICENSE_LABELS[id] }))} />
            <div className="grid grid-cols-2 gap-3">
              <Field id="lic-year" label={tx('Year', 'Tahun')}><TextInput id="lic-year" value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" /></Field>
              <Field id="lic-holder" label={tx('Copyright holder', 'Pemegang hak cipta')}><TextInput id="lic-holder" value={holder} onChange={(e) => setHolder(e.target.value)} /></Field>
            </div>
            {!holder.trim() && <Notice tone="info">{tx('Enter the holder name. The placeholder is used until then.', 'Isi nama pemegang hak. Placeholder dipakai sampai diisi.')}</Notice>}
          </Section>

          <Section title={tx('LICENSE text', 'Teks LICENSE')} actions={<CopyBtn value={lic} label={tx('Copy', 'Salin')} />}>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-d border border-d-border p-2 font-mono text-xs">{lic}</pre>
            <Btn size="sm" onClick={() => downloadBlob(new Blob([lic], { type: 'text/plain' }), 'LICENSE')}>{tx('Download LICENSE', 'Unduh LICENSE')}</Btn>
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
