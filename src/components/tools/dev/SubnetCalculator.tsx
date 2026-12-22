'use client'

/** Subnet Calculator (IPv4) — Workbench domain (category = dev). Pure math lives in @/lib/toolkit. */
import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { Scroll, Column, Page, Field, TextInput, Row, Notice, Section } from '@/components/domain'
import { subnetInfo } from '@/lib/toolkit'

export default function SubnetCalculator({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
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

        <Page>
          <Field id="subnet-input" label={t('dev.subnet_input', 'Address (CIDR or mask)')} error={error || undefined} hint="e.g. 10.0.0.1/8 or 172.16.5.9 255.255.255.192">
            <TextInput id="subnet-input" mono value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false} autoComplete="off" />
          </Field>
        </Page>

        {info ? (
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
        )}
      </Column>
    </Scroll>
  )
}
