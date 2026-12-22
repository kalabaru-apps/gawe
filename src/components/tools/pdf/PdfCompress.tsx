'use client'

/** PDF Compress: its own tool. The compression UI lives in parts/CompressTab so it stays one implementation. */
import type { ToolProps } from '@/types'
import { Column } from '@/components/domain'
import CompressTab from './parts/CompressTab'

export default function PdfCompress(props: ToolProps) {
  return (
    <div className="h-full overflow-auto p-4 sm:p-6">
      <Column width="lg"><CompressTab {...props} /></Column>
    </div>
  )
}
