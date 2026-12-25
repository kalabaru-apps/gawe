'use client'

import { useMemo, useState } from 'react'
import { Scroll, Column, Field, TextInput, TextArea, Chip, Notice, Switch, Btn, CopyBtn, Section } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { buildPrivacyPolicy, buildTerms, PDP_LAW } from '@/lib/legal/privacy'

// Labels are Indonesian because the output is Indonesian. Specific data = data pribadi spesifik under UU PDP.
const DATA_TYPES = [
  { label: 'Nama lengkap', specific: false },
  { label: 'Email', specific: false },
  { label: 'Nomor telepon', specific: false },
  { label: 'Alamat', specific: false },
  { label: 'NIK', specific: false },
  { label: 'Alamat IP dan data perangkat', specific: false },
  { label: 'Data lokasi', specific: false },
  { label: 'Data keuangan pribadi', specific: true },
  { label: 'Data kesehatan', specific: true },
  { label: 'Data biometrik', specific: true },
  { label: 'Data anak', specific: true },
]
const PURPOSES = ['Menyediakan layanan dan mengelola akun', 'Memproses pembayaran', 'Layanan pelanggan dan komunikasi', 'Keamanan dan pencegahan penipuan', 'Pemenuhan kewajiban hukum', 'Pemasaran (dengan persetujuan)']

const SPECIFIC = new Set(DATA_TYPES.filter((d) => d.specific).map((d) => d.label))

export default function PrivacyPolicy() {
  const tx = useInlineText()
  const [company, setCompany] = useState('PT Contoh Usaha Indonesia')
  const [contact, setContact] = useState('privacy@contoh.co.id')
  const [address, setAddress] = useState('Jl. Contoh No. 1, Jakarta')
  const [dataTypes, setDataTypes] = useState<string[]>(['Nama lengkap', 'Email', 'Alamat IP dan data perangkat'])
  const [purposes, setPurposes] = useState<string[]>(['Menyediakan layanan dan mengelola akun', 'Keamanan dan pencegahan penipuan'])
  const [retention, setRetention] = useState('Data disimpan selama akun aktif dan paling lama 5 tahun setelah akun ditutup, kecuali diwajibkan hukum.')
  const [processors, setProcessors] = useState('Penyedia hosting dan penyedia email.')
  const [jurisdiction, setJurisdiction] = useState('Jakarta')

  const toggle = (list: string[], setList: (v: string[]) => void, item: string) =>
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item])

  const specific = dataTypes.some((d) => SPECIFIC.has(d))
  const input = useMemo(
    () => ({ company, contact, address, dataTypes, specific, purposes, retention, processors, jurisdiction }),
    [company, contact, address, dataTypes, specific, purposes, retention, processors, jurisdiction],
  )
  const policy = useMemo(() => buildPrivacyPolicy(input), [input])
  const terms = useMemo(() => buildTerms(input), [input])

  return (
    <Scroll>
      <Column width="lg">
        <div className="space-y-1">
          <p className="text-sm text-d-ink">
            {tx(`Writes a draft privacy policy and terms skeleton in Indonesian that refers to ${PDP_LAW}.`, `Menyusun draf kebijakan privasi dan kerangka syarat layanan dalam Bahasa Indonesia yang merujuk ${PDP_LAW}.`)}
          </p>
          <p className="text-sm text-d-muted">
            {tx('Draft only, not legal advice. A lawyer must review it before you publish it.', 'Hanya draf, bukan nasihat hukum. Advokat harus meninjau sebelum dipublikasikan.')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => { setDataTypes(['Nama lengkap', 'Email', 'Nomor telepon']); setPurposes(['Menyediakan layanan dan mengelola akun']) }}>{tx('Simple website', 'Situs sederhana')}</Chip>
          <Chip on={false} onClick={() => { setDataTypes(['Nama lengkap', 'Email', 'NIK', 'Data keuangan pribadi']); setPurposes(['Memproses pembayaran', 'Pemenuhan kewajiban hukum']) }}>{tx('Payments with ID and finance data', 'Pembayaran dengan NIK dan data keuangan')}</Chip>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className="space-y-5">
            <Field id="pp-company" label={tx('Company or service name', 'Nama perusahaan atau layanan')}>
              <TextInput id="pp-company" value={company} onChange={(e) => setCompany(e.target.value)} />
            </Field>
            <Field id="pp-contact" label={tx('Privacy contact (email or phone)', 'Kontak privasi (email atau telepon)')}>
              <TextInput id="pp-contact" value={contact} onChange={(e) => setContact(e.target.value)} />
            </Field>
            <Field id="pp-address" label={tx('Address', 'Alamat')}>
              <TextInput id="pp-address" value={address} onChange={(e) => setAddress(e.target.value)} />
            </Field>
            <Section title={tx('Data collected', 'Data yang dikumpulkan')}>
              <div className="space-y-2">
                {DATA_TYPES.map((d) => (
                  <Switch key={d.label} checked={dataTypes.includes(d.label)} onChange={() => toggle(dataTypes, setDataTypes, d.label)} label={`${d.label}${d.specific ? ` (${tx('specific data', 'data spesifik')})` : ''}`} />
                ))}
              </div>
            </Section>
            <Section title={tx('Purposes', 'Tujuan')}>
              <div className="space-y-2">
                {PURPOSES.map((p) => (
                  <Switch key={p} checked={purposes.includes(p)} onChange={() => toggle(purposes, setPurposes, p)} label={p} />
                ))}
              </div>
            </Section>
            <Field id="pp-retention" label={tx('Retention period', 'Lama penyimpanan')}>
              <TextArea id="pp-retention" rows={2} value={retention} onChange={(e) => setRetention(e.target.value)} />
            </Field>
            <Field id="pp-proc" label={tx('Processors (service providers)', 'Prosesor (penyedia layanan)')}>
              <TextArea id="pp-proc" rows={2} value={processors} onChange={(e) => setProcessors(e.target.value)} />
            </Field>
            <Field id="pp-juris" label={tx('Governing law area (city or province)', 'Wilayah hukum (kota atau provinsi)')}>
              <TextInput id="pp-juris" value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} />
            </Field>
          </div>

          <div className="mt-6 space-y-4 lg:mt-0">
            {specific && <Notice tone="error">{tx('Specific data is selected. It needs a stricter legal basis and often a data protection impact check. Get advice before you collect it.', 'Data spesifik dipilih. Perlu dasar hukum yang lebih ketat dan sering kali penilaian dampak. Minta nasihat sebelum mengumpulkannya.')}</Notice>}
            <Section title={tx('Privacy policy draft', 'Draf kebijakan privasi')} actions={
              <div className="flex gap-2">
                <CopyBtn value={policy} label={tx('Copy', 'Salin')} />
                <Btn size="sm" onClick={() => downloadBlob(new Blob([policy], { type: 'text/plain' }), 'kebijakan-privasi-draf.txt')}>TXT</Btn>
              </div>
            }>
              <TextArea readOnly rows={18} value={policy} className="text-[13px]" aria-label={tx('Privacy policy draft', 'Draf kebijakan privasi')} />
            </Section>
            <Section title={tx('Terms skeleton', 'Kerangka syarat')} actions={
              <div className="flex gap-2">
                <CopyBtn value={terms} label={tx('Copy', 'Salin')} />
                <Btn size="sm" onClick={() => downloadBlob(new Blob([terms], { type: 'text/plain' }), 'syarat-layanan-draf.txt')}>TXT</Btn>
              </div>
            }>
              <TextArea readOnly rows={10} value={terms} className="text-[13px]" aria-label={tx('Terms skeleton', 'Kerangka syarat')} />
            </Section>
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
