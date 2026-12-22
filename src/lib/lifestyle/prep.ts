// Household water and energy totals, and the go-bag checklist. Pure.
// Rough guide only: follow your local authority's guidance for water and food.

export const CONTAINER_L = 4
export const SPARE = 0.2

export interface HouseholdInput { people: number; days: number; waterPerDay: number; kcalPerDay: number }
export interface HouseholdTotals { waterL: number; containers: number; containerL: number; kcal: number }

export const GO_BAG_ITEMS = [
  { id: 'water', label: 'Water' },
  { id: 'food', label: 'Non-perishable food' },
  { id: 'flashlight', label: 'Flashlight' },
  { id: 'batteries', label: 'Batteries' },
  { id: 'first-aid', label: 'First-aid kit' },
  { id: 'medications', label: 'Medications' },
  { id: 'documents', label: 'Copies of documents' },
  { id: 'cash', label: 'Cash' },
  { id: 'charger', label: 'Phone charger' },
  { id: 'radio', label: 'Radio' },
] as const

/** Water: people x days x litres per day, plus 20% spare, rounded up to whole 4 L containers.
 * Energy: people x days x kcal per day. */
export function householdTotals(input: HouseholdInput): HouseholdTotals {
  const { people, days, waterPerDay, kcalPerDay } = input
  if (!Number.isInteger(people) || people < 1) throw new Error('People must be a whole number, 1 or more.')
  if (!Number.isInteger(days) || days < 1) throw new Error('Days must be a whole number, 1 or more.')
  if (!(waterPerDay >= 0)) throw new Error('Water per person per day cannot be negative.')
  if (!(kcalPerDay >= 0)) throw new Error('Energy per person per day cannot be negative.')
  const waterL = people * days * waterPerDay
  // toFixed guards against float noise such as 24.000000000000004 rounding up a whole container
  const containers = Math.ceil(Number(((waterL * (1 + SPARE)) / CONTAINER_L).toFixed(9)))
  return {
    waterL,
    containers,
    containerL: containers * CONTAINER_L,
    kcal: people * days * kcalPerDay,
  }
}

/** Count checked go-bag items; ignores ids that are not in the list. */
export function checkedCount(checked: string[]): number {
  const ids = new Set<string>(GO_BAG_ITEMS.map((i) => i.id))
  return new Set(checked.filter((c) => ids.has(c))).size
}

// ---- Wallet card (CR80 ICE card) ----

export const BLOOD_TYPES = ['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const

export interface WalletCard {
  name: string
  blood: string
  allergies: string
  medications: string
  conditions: string
  primaryName: string
  primaryPhone: string
  backupName: string
  backupPhone: string
}

export const EMPTY_WALLET: WalletCard = {
  name: '', blood: 'Unknown', allergies: '', medications: '', conditions: '',
  primaryName: '', primaryPhone: '', backupName: '', backupPhone: '',
}

const MAX_FIELD = 80

/** Phone needs at least 7 digits; separators like + ( ) - and spaces are allowed. */
export function phoneOk(s: string): boolean {
  return /^[+\d\s().-]+$/.test(s) && s.replace(/\D/g, '').length >= 7
}

/** errors block printing; warnings only advise. */
export function validateWallet(c: WalletCard): { errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  if (!c.name.trim()) errors.push('Add the name of the person this card is for.')
  if (!c.primaryName.trim()) errors.push('Add a primary emergency contact name.')
  if (!c.primaryPhone.trim()) errors.push('Add a primary emergency contact phone.')
  else if (!phoneOk(c.primaryPhone)) errors.push('Primary phone needs at least 7 digits (numbers, +, spaces, brackets or dashes only).')
  if (c.backupPhone.trim() && !phoneOk(c.backupPhone)) errors.push('Backup phone needs at least 7 digits (numbers, +, spaces, brackets or dashes only).')
  for (const [k, v] of Object.entries(c)) {
    if (v.length > MAX_FIELD) errors.push(`${k} is longer than ${MAX_FIELD} characters; shorten it so it fits the card.`)
  }
  if (c.blood === 'Unknown') warnings.push('Blood type is not set.')
  if (!c.allergies.trim()) warnings.push('No allergies entered. Write "None" if there are none.')
  if (!c.medications.trim()) warnings.push('No medications entered. Write "None" if there are none.')
  if (!c.backupName.trim() && !c.backupPhone.trim()) warnings.push('No backup contact.')
  return { errors, warnings }
}
