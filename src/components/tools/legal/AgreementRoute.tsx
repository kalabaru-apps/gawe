'use client'

import type { ToolProps } from '@/types'
import { AgreementBuilder } from './AgreementBuilder'

/** Route component factory: one catalog entry per agreement template. */
export function agreementRoute(templateId: string) {
  return function AgreementRoute(props: ToolProps) {
    return <AgreementBuilder templateId={templateId} {...props} />
  }
}
