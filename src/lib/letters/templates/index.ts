import type { LetterTemplate } from '../engine.ts'
import { PUBLIC_LETTERS } from './public'
import { OFFICE_LETTERS } from './office'
import { LEGAL_LETTERS } from './legal'

/** Every letter template, in catalog order. Add new template groups here. */
export const LETTER_TEMPLATES: LetterTemplate[] = [...PUBLIC_LETTERS, ...OFFICE_LETTERS, ...LEGAL_LETTERS]

export function getLetter(id: string): LetterTemplate | undefined {
  return LETTER_TEMPLATES.find((t) => t.id === id)
}
