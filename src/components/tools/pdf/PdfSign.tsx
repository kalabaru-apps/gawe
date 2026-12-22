'use client'

/** PDF Sign: its own tool. The signing UI lives in parts/SignTab so it stays one implementation. */
import type { ToolProps } from '@/types'
import { Column } from '@/components/domain'
import SignTab from './parts/SignTab'

export default function PdfSign(props: ToolProps) {
  return (
    <div className="h-full overflow-auto p-4 sm:p-6">
      <Column width="lg"><SignTab {...props} /></Column>
    </div>
  )
}
