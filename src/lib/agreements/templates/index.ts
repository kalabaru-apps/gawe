import type { AgreementTemplate } from '../engine.ts'
import { GROUP_A_AGREEMENTS } from './group-a.ts'
import { GROUP_B_AGREEMENTS } from './group-b.ts'

/** Every agreement template, in catalog order. */
export const AGREEMENT_TEMPLATES: AgreementTemplate[] = [...GROUP_A_AGREEMENTS, ...GROUP_B_AGREEMENTS]

export function getAgreement(id: string): AgreementTemplate | undefined {
  return AGREEMENT_TEMPLATES.find((t) => t.id === id)
}
