'use client'

/**
 * SPF, DMARC and DKIM record builder and checker (network category, DNS and email).
 * No DNS lookups happen here. You type or paste the records and copy them into your DNS host.
 */

import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Select, Seg, Btn, IconBtn, Section, Notice, CopyBtn, TextArea, Row } from '@/components/domain/kit'
import { buildSpf, checkSpf, buildDmarc, checkDmarc, dkimTemplate } from '@/lib/network/mailauth'
import type { SpfTerm, SpfMech, Qualifier, DmarcFields, Msg, Issue } from '@/lib/network/mailauth'

const MECHS: SpfMech[] = ['include', 'ip4', 'ip6', 'a', 'mx', 'all']
const QUALS: { value: Qualifier; label: string }[] = [
  { value: '+', label: '+ pass' },
  { value: '-', label: '- fail' },
  { value: '~', label: '~ softfail' },
  { value: '?', label: '? neutral' },
]
const NEEDS_VALUE = (m: SpfMech) => m === 'include' || m === 'ip4' || m === 'ip6'

const EXAMPLE_TERMS: SpfTerm[] = [
  { mech: 'mx' },
  { mech: 'include', value: '_spf.google.com' },
  { mech: 'ip4', value: '192.0.2.0/24' },
  { mech: 'all', qualifier: '-' },
]

const EXAMPLE_DMARC: DmarcFields = { p: 'none', rua: 'dmarc-reports@example.com', pct: 100, adkim: 'r', aspf: 'r' }

export default function MailAuth() {
  const tx = useInlineText()
  const t = (m: Msg) => tx(m.en, m.id)

  // SPF builder
  const [terms, setTerms] = useState<SpfTerm[]>(EXAMPLE_TERMS)
  const spf = buildSpf(terms)
  const updateTerm = (i: number, patch: Partial<SpfTerm>) =>
    setTerms((prev) => prev.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  // SPF checker (paste an existing record)
  const [pasted, setPasted] = useState('v=spf1 include:_spf.google.com ip4:192.0.2.0/24 ~all')
  const pastedCheck = checkSpf(pasted)

  // DMARC builder
  const [dm, setDm] = useState<Omit<DmarcFields, 'sp'> & { sp: string; pctText: string }>({ ...EXAMPLE_DMARC, sp: '', pctText: '100' })
  const dmarc = buildDmarc({
    p: dm.p,
    sp: (dm.sp || undefined) as DmarcFields['sp'],
    rua: dm.rua,
    ruf: dm.ruf,
    pct: dm.pctText === '' ? undefined : Number(dm.pctText),
    adkim: dm.adkim,
    aspf: dm.aspf,
  })
  const dmarcIssues: Issue[] = dmarc.ok ? checkDmarc(dmarc.record).issues : []

  // DKIM template
  const [selector, setSelector] = useState('selector1')
  const [domain, setDomain] = useState('example.com')
  const dkim = dkimTemplate(selector, domain)

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-2">
          <p className="text-sm">
            {tx(
              'Builds an SPF record from mechanisms, a DMARC record from policy fields, and a DKIM record template. Checks pasted records for syntax and the 10-lookup SPF limit.',
              'Menyusun rekaman SPF dari mekanisme, rekaman DMARC dari kolom kebijakan, dan templat rekaman DKIM. Memeriksa rekaman yang ditempel untuk sintaks dan batas 10 lookup SPF.',
            )}
          </p>
          <p className="text-xs text-d-muted">
            {tx(
              'No DNS lookups happen. This tool never queries DNS or your domain; copy the text into your DNS host yourself.',
              'Tidak ada lookup DNS. Alat ini tidak pernah menanyakan DNS atau domain Anda; salin teks ke penyedia DNS Anda sendiri.',
            )}
          </p>
        </header>

        <Section title={tx('SPF record', 'Rekaman SPF')}>
          {terms.map((term, i) => (
            <div key={i} className="flex flex-wrap items-end gap-2">
              <Field id={`spf-m-${i}`} label={tx('Mechanism', 'Mekanisme')} className="w-32">
                <Select id={`spf-m-${i}`} value={term.mech} onChange={(e) => updateTerm(i, { mech: e.target.value as SpfMech, value: '' })}>
                  {MECHS.map((m) => <option key={m} value={m}>{m}</option>)}
                </Select>
              </Field>
              <Field id={`spf-q-${i}`} label={tx('Result', 'Hasil')} className="w-36">
                <Select id={`spf-q-${i}`} value={term.qualifier ?? '+'} onChange={(e) => updateTerm(i, { qualifier: e.target.value as Qualifier })}>
                  {QUALS.map((q) => <option key={q.value} value={q.value}>{q.label}</option>)}
                </Select>
              </Field>
              <Field id={`spf-v-${i}`} label={tx('Value', 'Nilai')} hint={term.mech === 'all' ? tx('Not used by all', 'Tidak dipakai oleh all') : tx('Domain or IP, optional for a and mx', 'Domain atau IP, opsional untuk a dan mx')} className="min-w-0 flex-1 basis-48">
                <TextInput id={`spf-v-${i}`} mono disabled={term.mech === 'all'} value={term.value ?? ''} onChange={(e) => updateTerm(i, { value: e.target.value })} placeholder={NEEDS_VALUE(term.mech) ? (term.mech === 'include' ? '_spf.example.net' : '192.0.2.0/24') : ''} />
              </Field>
              <IconBtn label={tx('Remove mechanism', 'Hapus mekanisme')} onClick={() => setTerms((prev) => prev.filter((_, j) => j !== i))}>
                <X className="h-4 w-4" aria-hidden />
              </IconBtn>
            </div>
          ))}
          <Btn size="md" className="self-start" onClick={() => setTerms((prev) => [...prev, { mech: 'include', value: '' }])}>
            <Plus className="h-4 w-4" aria-hidden />
            {tx('Add mechanism', 'Tambah mekanisme')}
          </Btn>

          {spf.errors.length > 0 && (
            <Notice tone="error"><ul className="list-disc pl-4">{spf.errors.map((e, i) => <li key={i}>{t(e)}</li>)}</ul></Notice>
          )}
          <Field id="spf-out" label={tx('TXT value for the domain (SPF)', 'Nilai TXT untuk domain (SPF)')} hint={tx(`${spf.lookups} DNS lookup(s) in this record. The all term goes last.`, `${spf.lookups} lookup DNS di rekaman ini. Term all ditaruh terakhir.`)}>
            <TextArea id="spf-out" readOnly mono rows={2} value={spf.ok ? spf.record : ''} />
          </Field>
          <CopyBtn value={spf.ok ? spf.record : ''} label={tx('Copy SPF', 'Salin SPF')} />
        </Section>

        <Section title={tx('Check an SPF record', 'Periksa rekaman SPF')}>
          <Field id="spf-paste" label={tx('Paste an SPF TXT value', 'Tempel nilai TXT SPF')}>
            <TextArea id="spf-paste" mono rows={3} value={pasted} onChange={(e) => setPasted(e.target.value)} spellCheck={false} />
          </Field>
          {pastedCheck.issues.length === 0 && pastedCheck.terms.length > 0 && <Notice tone="ok">{tx(`Looks valid. ${pastedCheck.lookups} lookup(s).`, `Tampak valid. ${pastedCheck.lookups} lookup.`)}</Notice>}
          {pastedCheck.issues.map((i, k) => <Notice key={k} tone={i.level === 'error' ? 'error' : 'info'}>{t(i.msg)}</Notice>)}
          <dl className="flex flex-col">
            {pastedCheck.terms.map((term, k) => (
              <Row key={k} label={term.raw} value={t(term.explain)} mono />
            ))}
          </dl>
        </Section>

        <Section title={tx('DMARC record', 'Rekaman DMARC')}>
          <Field id="dm-p" label={tx('Policy for the domain (p)', 'Kebijakan domain (p)')} hint={tx('Start with none, read the reports, then tighten.', 'Mulai dengan none, baca laporannya, lalu perketat.')}>
            <Seg label={tx('Policy', 'Kebijakan')} value={dm.p} onChange={(v) => setDm({ ...dm, p: v })} options={[
              { value: 'none', label: 'none' }, { value: 'quarantine', label: 'quarantine' }, { value: 'reject', label: 'reject' },
            ]} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="dm-sp" label={tx('Subdomain policy (sp), optional', 'Kebijakan subdomain (sp), opsional')}>
              <Select id="dm-sp" value={dm.sp} onChange={(e) => setDm({ ...dm, sp: e.target.value })}>
                <option value="">{tx('Same as p', 'Sama dengan p')}</option>
                <option value="none">none</option>
                <option value="quarantine">quarantine</option>
                <option value="reject">reject</option>
              </Select>
            </Field>
            <Field id="dm-pct" label={tx('Percent (pct)', 'Persen (pct)')} hint="0 to 100">
              <TextInput id="dm-pct" type="number" inputMode="numeric" min={0} max={100} value={dm.pctText} onChange={(e) => setDm({ ...dm, pctText: e.target.value })} />
            </Field>
            <Field id="dm-rua" label={tx('Aggregate reports (rua), comma separated', 'Laporan agregat (rua), dipisah koma')}>
              <TextInput id="dm-rua" mono value={dm.rua ?? ''} onChange={(e) => setDm({ ...dm, rua: e.target.value })} />
            </Field>
            <Field id="dm-ruf" label={tx('Forensic reports (ruf), optional', 'Laporan forensik (ruf), opsional')}>
              <TextInput id="dm-ruf" mono value={dm.ruf ?? ''} onChange={(e) => setDm({ ...dm, ruf: e.target.value })} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Seg label={tx('DKIM alignment (adkim)', 'Penyelarasan DKIM (adkim)')} value={dm.adkim ?? 'r'} onChange={(v) => setDm({ ...dm, adkim: v })} options={[{ value: 'r', label: tx('relaxed', 'longgar') }, { value: 's', label: tx('strict', 'ketat') }]} />
            <Seg label={tx('SPF alignment (aspf)', 'Penyelarasan SPF (aspf)')} value={dm.aspf ?? 'r'} onChange={(v) => setDm({ ...dm, aspf: v })} options={[{ value: 'r', label: tx('relaxed', 'longgar') }, { value: 's', label: tx('strict', 'ketat') }]} />
          </div>
          {dmarc.errors.map((e, i) => <Notice key={i} tone="error">{t(e)}</Notice>)}
          {dmarcIssues.map((i, k) => <Notice key={k} tone={i.level === 'error' ? 'error' : 'info'}>{t(i.msg)}</Notice>)}
          <Field id="dm-out" label={tx('TXT value for _dmarc', 'Nilai TXT untuk _dmarc')}>
            <TextArea id="dm-out" readOnly mono rows={2} value={dmarc.ok ? dmarc.record : ''} />
          </Field>
          <p className="text-xs text-d-muted">{tx('Host name: _dmarc.yourdomain', 'Nama host: _dmarc.domainanda')}</p>
          <CopyBtn value={dmarc.ok ? dmarc.record : ''} label={tx('Copy DMARC', 'Salin DMARC')} />
        </Section>

        <Section title={tx('DKIM record template', 'Templat rekaman DKIM')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="dk-sel" label={tx('Selector', 'Selector')}>
              <TextInput id="dk-sel" mono value={selector} onChange={(e) => setSelector(e.target.value)} />
            </Field>
            <Field id="dk-dom" label={tx('Domain', 'Domain')}>
              <TextInput id="dk-dom" mono value={domain} onChange={(e) => setDomain(e.target.value)} />
            </Field>
          </div>
          {dkim.errors.map((e, i) => <Notice key={i} tone="error">{t(e)}</Notice>)}
          {dkim.ok && (
            <dl className="flex flex-col">
              <Row label={tx('Host name', 'Nama host')} value={dkim.name} copy mono />
              <Row label={tx('TXT value', 'Nilai TXT')} value={dkim.value} copy mono />
            </dl>
          )}
          <p className="text-xs text-d-muted">
            {tx(
              'The p= value is a placeholder. Generate the key pair with your mail server and paste the public key. Never paste a private key here.',
              'Nilai p= adalah placeholder. Buat pasangan kunci di server surel Anda dan tempel kunci publik. Jangan pernah menempel kunci privat di sini.',
            )}
          </p>
        </Section>
      </Column>
    </Scroll>
  )
}
