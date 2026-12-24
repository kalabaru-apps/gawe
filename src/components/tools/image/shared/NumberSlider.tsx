'use client'

/** Slider and number box editing one value. */
export function NumberSlider({ label, value, onChange, min, max, step = 1, unit, showLabel }: {
  /** show the label as visible text (use when not wrapped in a Field) */
  showLabel?: boolean
  label: string
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step?: number
  unit?: string
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Number.isFinite(v) ? v : min))
  const row = (
    <div className="flex items-center gap-3">
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))} className="h-11 min-w-0 flex-1 accent-d-accent touch-pan-y" />
      <div className="flex items-center gap-1">
        <input type="number" min={min} max={max} step={step} value={value} aria-label={`${label} (number)`}
          onChange={(e) => onChange(clamp(Number(e.target.value)))}
          className="h-11 w-20 rounded-d border border-d-border bg-d-raised px-2 text-right font-mono text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-d-accent sm:h-9" />
        {unit && <span className="text-sm text-d-muted">{unit}</span>}
      </div>
    </div>
  )
  return showLabel ? <div className="flex flex-col"><span className="text-sm font-medium">{label}</span>{row}</div> : row
}
