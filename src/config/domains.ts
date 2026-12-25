import type { CategoryId } from '@/types'

export type Domain = 'workbench' | 'paper' | 'studio' | 'stage' | 'instrument'

const BY_CATEGORY: Record<CategoryId, Domain> = {
  developer: 'workbench',
  network: 'workbench',
  security: 'workbench',
  data: 'workbench',
  text: 'paper',
  documents: 'paper',
  pdf: 'studio',
  image: 'studio',
  audio: 'studio',
  design: 'stage',
  uiux: 'stage',
  education: 'paper',
  finance: 'paper',
  legal: 'paper',
  marketing: 'paper',
  time: 'instrument',
  lifestyle: 'paper',
}

/** Tools whose job differs from their category's. Hybrids nest <Region domain=...> inside this base. */
const OVERRIDES: Record<string, Domain> = {
  // devices
  'pomodoro': 'instrument',
  'session-timer': 'instrument',
  'speech-timer': 'instrument',
  'timezone-clock': 'instrument',
  'scientific-calculator': 'instrument',
  'password-generator': 'instrument',
  'totp': 'instrument',
  // documents
  'markdown-editor': 'paper',
  'http-reference': 'paper',
  'lorem-ipsum': 'paper',
  // drop-a-file flows
  'qr-code': 'studio',
  'csv-merger': 'studio',
}

export function domainOf(category: CategoryId, toolId: string): Domain {
  return OVERRIDES[toolId] ?? BY_CATEGORY[category]
}
