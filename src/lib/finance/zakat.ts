// Zakat maal and zakat profesi. Nisab = 85 gram gold, rate 2.5%.
// Guide only: local BAZNAS/LAZ rules and method for income may differ.
// ponytail: profesi uses monthly nisab = yearly nisab / 12 on gross pay. Add net-of-needs option when the user's amil asks for it.

export const NISAB_GOLD_GRAM = 85
export const ZAKAT_RATE = 0.025

export function nisabRupiah(goldPerGram: number): number {
  return NISAB_GOLD_GRAM * goldPerGram
}

/** Wealth zakat: due when wealth reaches nisab and has been held one full year (haul). */
export function zakatMaal(wealth: number, goldPerGram: number, haulMet: boolean) {
  const nisab = nisabRupiah(goldPerGram)
  const eligible = haulMet && wealth >= nisab
  return { nisab, eligible, due: eligible ? wealth * ZAKAT_RATE : 0 }
}

/** Profession zakat, monthly: due when monthly gross reaches nisab / 12. */
export function zakatProfesi(grossMonthly: number, goldPerGram: number) {
  const nisabMonthly = nisabRupiah(goldPerGram) / 12
  const eligible = grossMonthly >= nisabMonthly
  return { nisabMonthly, eligible, due: eligible ? grossMonthly * ZAKAT_RATE : 0 }
}
