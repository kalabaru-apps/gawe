'use client'

/** Subnet Calculator (IPv4) — Workbench domain (category = dev). Pure math lives in @/lib/toolkit. */
import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { Scroll, Column, Page, Field, TextInput, TextArea, Row, Notice, Section, Seg, Chip } from '@/components/domain'
import { subnetInfo } from '@/lib/toolkit'
import { useInlineText } from '@/lib/i18n/inline'
import { parseV6Cidr, compressV6, expandV6, rangeV6, splitV6, classifyV6, netmaskV6, V6_TYPE_TEXT } from '@/lib/dev/ipv6'
import { planVlsm } from '@/lib/dev/vlsm'

export default function SubnetCalculator({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const tx = useInlineText()
  const [tab, setTab] = useState<string>('v4')
  const [input, setInput] = useState((initialState?.input as string) ?? '192.168.1.10/24')

  const { info, error } = useMemo(() => {
    try {
      return { info: subnetInfo(input), error: '' }
    } catch (e) {
      return { info: null, error: (e as Error).message }
    }
  }, [input])

  useEffect(() => {
    if (info) onOutput({ input }, { network: info.network, prefix: info.prefix, usableHosts: info.usableHosts })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info])

  return (
    <Scroll>
      <Column width="md">
        <header>
          <h1 className="font-serif text-3xl font-semibold">{t('dev.subnet_calculator', 'Subnet Calculator')}</h1>
          <p className="mt-1 text-sm text-d-muted">{t('dev.subnet_calculator_desc', 'IPv4 network, broadcast, mask, and host range from CIDR or a netmask.')}</p>
        </header>

        <Seg<string>
          value={tab}
          onChange={setTab}
          label={tx('Mode', 'Mode')}
          options={[{ value: 'v4', label: 'IPv4' }, { value: 'v6', label: 'IPv6' }, { value: 'vlsm', label: 'VLSM' }]}
        />

        {tab === 'v6' && <V6Pane />}
        {tab === 'vlsm' && <VlsmPane />}

        {tab === 'v4' && <Page>
          <Field id="subnet-input" label={t('dev.subnet_input', 'Address (CIDR or mask)')} error={error || undefined} hint="e.g. 10.0.0.1/8 or 172.16.5.9 255.255.255.192">
            <TextInput id="subnet-input" mono value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false} autoComplete="off" />
          </Field>
        </Page>}

        {tab === 'v4' && (info ? (
          <Page>
            <Section title={t('dev.subnet_result', 'Result')}>
              <dl>
                <Row label="Network" value={info.network} mono copy />
                <Row label="Broadcast" value={info.broadcast} mono copy />
                <Row label="Netmask" value={info.netmask} mono copy />
                <Row label="Wildcard" value={info.wildcard} mono copy />
                <Row label="First host" value={info.firstHost} mono copy />
                <Row label="Last host" value={info.lastHost} mono copy />
                <Row label="Total addresses" value={info.totalAddresses.toLocaleString('en-US')} />
                <Row label="Usable hosts" value={info.usableHosts.toLocaleString('en-US')} />
              </dl>
            </Section>
          </Page>
        ) : (
          <Notice tone="info">{t('dev.subnet_empty', 'Enter an IPv4 address with a prefix such as 192.168.1.0/24.')}</Notice>
        ))}
      </Column>
    </Scroll>
  )
}

const big = (n: bigint) => n.toLocaleString('en-US')
const pow2 = (bits: number) => `2^${bits}`

function V6Pane() {
  const tx = useInlineText()
  const [text, setText] = useState('2001:db8::/32')
  const [newPrefix, setNewPrefix] = useState('34')
  const c = parseV6Cidr(text)
  const r = c ? rangeV6(c.addr, c.prefix) : null
  const np = Number(newPrefix)
  const split = c && Number.isInteger(np) ? splitV6(c.addr, c.prefix, np) : null
  const hostBits = c ? 128 - c.prefix : 0
  return (
    <>
      <Notice tone="info">{tx('IPv6 address and prefix math. It does not look up routing, allocation or DNS.', 'Hitung alamat dan prefix IPv6. Tidak memeriksa routing, alokasi, atau DNS.')}</Notice>
      <Page>
        <Field id="v6-input" label={tx('IPv6 address / prefix', 'Alamat IPv6 / prefix')} error={text.trim() && !c ? tx('Not a valid IPv6 address or prefix (0-128)', 'Bukan alamat IPv6 atau prefix (0-128) yang valid') : undefined} hint="e.g. 2001:db8::1/48, fe80::1%eth0, ::ffff:192.0.2.1">
          <TextInput id="v6-input" mono value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoComplete="off" />
        </Field>
        <div className="mt-2 flex flex-wrap gap-2">
          {['2001:db8::/32', '::1', 'fe80::1/64', 'fd00::/8', 'ff02::1', '2606:4700::1111/48'].map((x) => (
            <Chip key={x} on={false} onClick={() => setText(x)}>{x}</Chip>
          ))}
        </div>
      </Page>
      {c && r && (
        <>
          <Page>
            <Section title={tx('Result', 'Hasil')}>
              <dl>
                <Row label={tx('Compressed', 'Ringkas')} value={compressV6(c.addr)} mono copy />
                <Row label={tx('Expanded', 'Lengkap')} value={expandV6(c.addr)} mono copy />
                <Row label={tx('Type', 'Jenis')} value={tx(...V6_TYPE_TEXT[classifyV6(c.addr)])} />
                <Row label="Prefix" value={`/${c.prefix}`} mono />
                <Row label={tx('Prefix mask', 'Mask prefix')} value={compressV6(netmaskV6(c.prefix))} mono />
                <Row label={tx('First address', 'Alamat pertama')} value={compressV6(r.first)} mono copy />
                <Row label={tx('Last address', 'Alamat terakhir')} value={compressV6(r.last)} mono copy />
                <Row label={tx('Addresses', 'Jumlah alamat')} value={`${big(r.total)} (${pow2(hostBits)})`} mono copy />
              </dl>
            </Section>
          </Page>
          <Page>
            <Section title={tx('Split into subnets', 'Pecah menjadi subnet')}>
              <Field id="v6-split" label={tx('New prefix length', 'Panjang prefix baru')} error={split ? undefined : tx(`Must be between /${c.prefix} and /128`, `Harus antara /${c.prefix} dan /128`)}>
                <TextInput id="v6-split" mono inputMode="numeric" value={newPrefix} onChange={(e) => setNewPrefix(e.target.value)} />
              </Field>
              {split && (
                <>
                  <p className="my-2 text-xs text-d-muted">{tx(`${big(split.count)} subnets of /${np}, each with ${big(split.step)} addresses. Showing the first ${split.subnets.length}.`, `${big(split.count)} subnet /${np}, masing-masing ${big(split.step)} alamat. Menampilkan ${split.subnets.length} pertama.`)}</p>
                  <ol className="space-y-1 font-mono text-xs">
                    {split.subnets.map((s) => <li key={s.toString()}>{compressV6(s)}/{np}</li>)}
                  </ol>
                </>
              )}
            </Section>
          </Page>
        </>
      )}
    </>
  )
}

function VlsmPane() {
  const tx = useInlineText()
  const [parent, setParent] = useState('192.168.1.0/24')
  const [hostsText, setHostsText] = useState('100, 50, 20, 10')
  const tokens = hostsText.split(/[\s,;]+/).filter(Boolean)
  const hosts = tokens.map(Number)
  const res = planVlsm(parent, hosts)
  return (
    <>
      <Notice tone="info">{tx('Plans IPv4 subnets for the host counts you give, largest first. It does not check overlap with networks outside the parent.', 'Merancang subnet IPv4 sesuai jumlah host, dimulai dari yang terbesar. Tidak memeriksa tumpang tindih dengan jaringan di luar parent.')}</Notice>
      <Page>
        <Field id="vlsm-parent" label={tx('Parent network', 'Jaringan induk')} hint="e.g. 192.168.1.0/24">
          <TextInput id="vlsm-parent" mono value={parent} onChange={(e) => setParent(e.target.value)} spellCheck={false} autoComplete="off" />
        </Field>
        <div className="mt-3">
          <Field id="vlsm-hosts" label={tx('Required host counts (comma or space separated)', 'Jumlah host yang dibutuhkan (pisahkan koma atau spasi)')}>
            <TextArea id="vlsm-hosts" mono rows={2} value={hostsText} onChange={(e) => setHostsText(e.target.value)} spellCheck={false} />
          </Field>
        </div>
      </Page>
      {!res.ok ? <Notice tone="error">{res.error}</Notice> : (
        <Page>
          <Section title={tx('Allocation (largest first)', 'Alokasi (terbesar dulu)')}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-left font-mono text-xs">
                <thead className="text-d-muted">
                  <tr>
                    <th className="py-1 pr-3">{tx('Hosts', 'Host')}</th><th className="pr-3">Network</th><th className="pr-3">Prefix</th><th className="pr-3">{tx('Usable range', 'Rentang usable')}</th><th className="pr-3">Broadcast</th><th>{tx('Usable', 'Usable')}</th>
                  </tr>
                </thead>
                <tbody>
                  {res.allocs.map((a) => (
                    <tr key={a.network} className="border-t border-d-border">
                      <td className="py-1 pr-3">{a.hosts}</td><td className="pr-3">{a.network}</td><td className="pr-3">/{a.prefix}</td><td className="pr-3">{a.first} - {a.last}</td><td className="pr-3">{a.broadcast}</td><td>{a.usable}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-d-muted">{res.unusedFrom ? tx(`Free from ${res.unusedFrom}: ${res.free} addresses.`, `Sisa mulai ${res.unusedFrom}: ${res.free} alamat.`) : tx('The parent is fully used.', 'Jaringan induk terpakai penuh.')}</p>
          </Section>
        </Page>
      )}
    </>
  )
}
