'use client'

/**
 * Print-only block. Hidden on screen; when printing, everything else on the page is hidden and this fills the page.
 * Use `break-after-page` on children for multi-page output. Colours print as drawn (no "background graphics" setting needed).
 * One PrintSheet per tool page.
 */
export function PrintSheet({ children, size = 'A4', orientation = 'portrait', margin = '12mm', id = 'print-sheet' }: {
  children: React.ReactNode
  /** CSS @page size: 'A4', 'Letter', or explicit '85.6mm 54mm'. */
  size?: string
  orientation?: 'portrait' | 'landscape' | ''
  margin?: string
  id?: string
}) {
  return (
    <>
      <style>{`@media print {
        @page { size: ${size}${orientation ? ' ' + orientation : ''}; margin: ${margin} }
        body * { visibility: hidden !important }
        #${id}, #${id} * { visibility: visible !important }
        #${id} { position: absolute; left: 0; top: 0; width: 100% }
      }`}</style>
      <div id={id} className="hidden print:block" style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
        {children}
      </div>
    </>
  )
}
