'use client'

import { useMemo, useState } from 'react'
import { Trash2, Plus } from 'lucide-react'
import { useInlineText } from '@/lib/i18n/inline'
import { Scroll, Column, Field, TextInput, Section, Stat, Notice, Btn, IconBtn } from '@/components/domain/kit'
import { parseNum, fmtRp, fmtN } from '@/lib/finance/format'
import { project, sumCategories } from '@/lib/finance/budget'

interface Cat { id: number; name: string; amount: string }

const START: Cat[] = [
  { id: 1, name: 'Makan', amount: '2000000' },
  { id: 2, name: 'Transport', amount: '800000' },
  { id: 3, name: 'Tempat tinggal', amount: '3500000' },
  { id: 4, name: 'Lainnya', amount: '700000' },
]

export default function Budget() {
  const tx = useInlineText()
  const [income, setIncome] = useState('8500000')
  const [opening, setOpening] = useState('2000000')
  const [cats, setCats] = useState<Cat[]>(START)
  const [nextId, setNextId] = useState(5)
  const [incGrowth, setIncGrowth] = useState('5')
  const [expGrowth, setExpGrowth] = useState('6')

  const expenses = sumCategories(cats.map((c) => ({ amount: parseNum(c.amount) ?? 0 })))
  const inc = parseNum(income)
  const rows = useMemo(() => {
    if (inc === null || inc < 0) return null
    return project({
      opening: parseNum(opening) ?? 0,
      income: inc,
      expenses,
      incomeGrowthYear: (parseNum(incGrowth) ?? 0) / 100,
      expenseGrowthYear: (parseNum(expGrowth) ?? 0) / 100,
      months: 12,
    })
  }, [inc, opening, expenses, incGrowth, expGrowth])

  function setCat(id: number, patch: Partial<Cat>) {
    setCats((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }

  const deficitMonths = rows ? rows.filter((r) => r.net < 0).length : 0
  const lowest = rows && rows.length ? Math.min(...rows.map((r) => r.balance)) : null

  return (
    <Scroll>
      <Column width="lg">
        <header className="flex flex-col gap-1">
          <p className="text-sm">
            {tx('Monthly budget by category, with a 12-month cashflow projection of your balance.', 'Anggaran bulanan per kategori, dengan proyeksi arus kas 12 bulan untuk saldo Anda.')}
          </p>
          <p className="text-xs text-d-muted">
            {tx('Nothing you type is saved; closing the page clears it. Not financial advice.', 'Isian tidak disimpan; menutup halaman menghapusnya. Bukan nasihat keuangan.')}
          </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <Section title={tx('Monthly', 'Bulanan')} className="gap-4">
            <Field id="bd-income" label={tx('Income per month (Rp)', 'Penghasilan per bulan (Rp)')}>
              <TextInput id="bd-income" inputMode="decimal" value={income} onChange={(e) => setIncome(e.target.value)} />
            </Field>
            <Field id="bd-opening" label={tx('Savings now (Rp)', 'Tabungan sekarang (Rp)')}>
              <TextInput id="bd-opening" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} />
            </Field>
            <ul className="flex flex-col gap-2">
              {cats.map((c, i) => (
                <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
                  <Field id={`bd-name-${c.id}`} label={`${tx('Category', 'Kategori')} ${i + 1}`}>
                    <TextInput id={`bd-name-${c.id}`} value={c.name} onChange={(e) => setCat(c.id, { name: e.target.value })} />
                  </Field>
                  <Field id={`bd-amt-${c.id}`} label={tx('Per month (Rp)', 'Per bulan (Rp)')}>
                    <TextInput id={`bd-amt-${c.id}`} inputMode="decimal" value={c.amount} onChange={(e) => setCat(c.id, { amount: e.target.value })} />
                  </Field>
                  <IconBtn label={tx('Remove category', 'Hapus kategori')} className="h-11 w-11 sm:h-8 sm:w-8" onClick={() => setCats((p) => p.filter((x) => x.id !== c.id))}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </IconBtn>
                </li>
              ))}
            </ul>
            <Btn onClick={() => { setCats((p) => [...p, { id: nextId, name: '', amount: '0' }]); setNextId((n) => n + 1) }}>
              <Plus className="h-4 w-4" aria-hidden /> {tx('Add category', 'Tambah kategori')}
            </Btn>
            <div className="grid grid-cols-2 gap-3">
              <Field id="bd-ig" label={tx('Income growth per year (%)', 'Kenaikan penghasilan per tahun (%)')}>
                <TextInput id="bd-ig" inputMode="decimal" value={incGrowth} onChange={(e) => setIncGrowth(e.target.value)} />
              </Field>
              <Field id="bd-eg" label={tx('Cost growth per year (%)', 'Kenaikan biaya per tahun (%)')}>
                <TextInput id="bd-eg" inputMode="decimal" value={expGrowth} onChange={(e) => setExpGrowth(e.target.value)} />
              </Field>
            </div>
          </Section>

          <Section title={tx('12-month projection', 'Proyeksi 12 bulan')} className="mt-6 gap-4 lg:mt-0">
            {!rows ? (
              <Notice tone="error">{tx('Enter income with numbers.', 'Isi penghasilan dengan angka.')}</Notice>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Stat label={tx('Expenses per month', 'Pengeluaran per bulan')} value={fmtRp(expenses)} />
                  <Stat label={tx('Balance after 12 months', 'Saldo setelah 12 bulan')} value={fmtRp(rows[rows.length - 1]?.balance ?? 0)} note={lowest !== null ? tx(`Lowest ${fmtRp(lowest)}`, `Terendah ${fmtRp(lowest)}`) : undefined} />
                </div>
                {deficitMonths > 0 && <Notice tone="error">{tx(`${deficitMonths} month(s) with spending above income.`, `${deficitMonths} bulan dengan pengeluaran di atas penghasilan.`)}</Notice>}
                <div className="max-h-96 overflow-auto rounded-d border border-d-border">
                  <table className="w-full text-xs tabular-nums">
                    <thead className="sticky top-0 bg-d-surface text-left">
                      <tr>
                        <th className="p-2">{tx('Month', 'Bulan')}</th>
                        <th className="p-2 text-right">{tx('Income', 'Masuk')}</th>
                        <th className="p-2 text-right">{tx('Spend', 'Keluar')}</th>
                        <th className="p-2 text-right">{tx('Balance', 'Saldo')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.month} className={`border-t border-d-border/60 ${r.balance < 0 ? 'text-red-700 dark:text-red-300' : ''}`}>
                          <td className="p-2">{r.month}</td>
                          <td className="p-2 text-right">{fmtN(r.income, 0)}</td>
                          <td className="p-2 text-right">{fmtN(r.expenses, 0)}</td>
                          <td className="p-2 text-right">{fmtN(r.balance, 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Section>
        </div>
      </Column>
    </Scroll>
  )
}
