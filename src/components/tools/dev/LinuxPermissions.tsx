'use client'

/** Linux Permissions (chmod) — Workbench domain (category = dev). Conversion logic in @/lib/toolkit. */
import { useEffect, useMemo, useState } from 'react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { Scroll, Column, Page, Field, TextInput, Notice, Section, CopyBtn, Row } from '@/components/domain'
import { octalToSymbolic } from '@/lib/toolkit'

const ROLES = ['Owner', 'Group', 'Others'] as const
const BITS = [
  { key: 'r', value: 4, label: 'Read' },
  { key: 'w', value: 2, label: 'Write' },
  { key: 'x', value: 1, label: 'Execute' },
] as const

export default function LinuxPermissions({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const [octal, setOctal] = useState((initialState?.octal as string) ?? '755')
  const valid = /^[0-7]{3}$/.test(octal)
  const digits = valid ? [...octal].map(Number) : [0, 0, 0]

  const symbolic = useMemo(() => (valid ? octalToSymbolic(octal) : ''), [octal, valid])
  const command = valid ? `chmod ${octal} <file>` : ''

  useEffect(() => {
    if (valid) onOutput({ octal }, { symbolic, command })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [octal, valid])

  const toggle = (role: number, bitValue: number) => {
    const next = [...digits]
    next[role] ^= bitValue
    setOctal(next.join(''))
  }

  return (
    <Scroll>
      <Column width="md">
        <header>
          <h1 className="font-serif text-3xl font-semibold">{t('dev.linux_permissions', 'Linux Permissions')}</h1>
          <p className="mt-1 text-sm text-d-muted">{t('dev.linux_permissions_desc', 'Convert between chmod octal and rwx notation. Tick the boxes or type the mode.')}</p>
        </header>

        <Page>
          <Field id="chmod-octal" label={t('dev.chmod_octal', 'Octal mode')} error={valid ? undefined : 'Use three digits 0–7, e.g. 755'}>
            <TextInput id="chmod-octal" mono maxLength={3} value={octal} onChange={(e) => setOctal(e.target.value)} className="max-w-[10rem]" />
          </Field>
        </Page>

        <Page>
          <Section title={t('dev.chmod_grid', 'Permissions')}>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-d-muted">
                  <th className="py-2 font-medium">Role</th>
                  {BITS.map((b) => <th key={b.key} className="py-2 text-center font-medium">{b.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {ROLES.map((role, r) => (
                  <tr key={role} className="border-t border-d-border/70">
                    <td className="py-2">{role}</td>
                    {BITS.map((b) => (
                      <td key={b.key} className="py-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${role} ${b.label}`}
                          disabled={!valid}
                          checked={(digits[r] & b.value) !== 0}
                          onChange={() => toggle(r, b.value)}
                          className="h-4 w-4 cursor-pointer accent-d-accent"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </Page>

        {valid ? (
          <Page>
            <dl>
              <Row label="Symbolic" value={symbolic} mono copy />
              <Row label="Command" value={command} mono copy />
            </dl>
          </Page>
        ) : (
          <Notice tone="error">{t('dev.chmod_invalid', 'Octal mode must be three digits from 0 to 7.')}</Notice>
        )}
        {valid && <div className="flex justify-end"><CopyBtn value={`${octal} ${symbolic}`} label="Copy mode" /></div>}
      </Column>
    </Scroll>
  )
}
