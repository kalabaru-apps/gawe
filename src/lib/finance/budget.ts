// Monthly budget and 12-month cashflow projection. Pure logic. Nothing is stored.
// ponytail: growth is compounded monthly from the yearly rate. Flat amounts, no seasonal spikes or debt schedule. Add a per-month override when needed.

export function sumCategories(items: { amount: number }[]): number {
  return items.reduce((s, it) => s + (Number.isFinite(it.amount) ? it.amount : 0), 0)
}

export interface ProjectInput {
  opening: number
  income: number
  expenses: number
  incomeGrowthYear: number
  expenseGrowthYear: number
  months: number
}

export interface ProjectRow { month: number; income: number; expenses: number; net: number; balance: number }

export function project(inp: ProjectInput): ProjectRow[] {
  const rows: ProjectRow[] = []
  let balance = inp.opening
  const n = Math.max(0, Math.min(Math.round(inp.months), 120))
  for (let m = 1; m <= n; m++) {
    const income = inp.income * (1 + inp.incomeGrowthYear) ** ((m - 1) / 12)
    const expenses = inp.expenses * (1 + inp.expenseGrowthYear) ** ((m - 1) / 12)
    const net = income - expenses
    balance += net
    rows.push({ month: m, income, expenses, net, balance })
  }
  return rows
}
