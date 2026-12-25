'use client'

import type { ToolProps } from '@/types'
import { LetterStudio } from './LetterStudio'

/** Route component factory: one catalog entry per letter template, all sharing Letter Studio. */
export function letterRoute(templateId: string) {
  return function LetterRoute(props: ToolProps) {
    return <LetterStudio templateId={templateId} {...props} />
  }
}
