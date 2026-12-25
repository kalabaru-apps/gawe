'use client'

import { useState, useEffect, useRef } from 'react'
import type { ToolProps } from '@/types'
import { useTranslation } from '@/lib/i18n'
import { analytics } from '@/lib/analytics'
import { Region, Column, Row, Section, Field, Seg, Notice, Scroll } from '@/components/domain'
import { useInlineText } from '@/lib/i18n/inline'
import { Chip, Stat, TextInput } from '@/components/domain'
import { bitOp, bitsOf, hexOf, toSigned, toUnsigned, parseBig, flipBit, encodeFloat, decodeFloat, floatParts, roundingError, parseHexBits, FLOAT, type Width, type BitOp, type FloatKind } from '@/lib/dev/bits'

/** Workbench: type in any base, all others update live */

const BASES = [
  { label: 'Binary', base: 2, prefix: '0b' },
  { label: 'Octal', base: 8, prefix: '0o' },
  { label: 'Decimal', base: 10, prefix: '' },
  { label: 'Hexadecimal', base: 16, prefix: '0x' },
]

interface Conversion {
  label: string
  base: number
  prefix: string
  value: string
}

export default function BaseConverter({ onOutput, initialState }: ToolProps) {
  const tx = useInlineText()
  const [tab, setTab] = useState<string>('convert')
  return (
    <Region domain="workbench">
      <Scroll>
        <Column width="md">
          <Seg<string>
            value={tab}
            onChange={setTab}
            label={tx('Mode', 'Mode')}
            options={[
              { value: 'convert', label: tx('Convert', 'Konversi') },
              { value: 'bitwise', label: tx('Bitwise', 'Bitwise') },
              { value: 'ieee', label: 'IEEE-754' },
            ]}
          />
          {tab === 'convert' ? <Convert onOutput={onOutput} initialState={initialState} /> : <BitwisePane mode={tab === 'ieee' ? 'ieee' : 'bitwise'} />}
        </Column>
      </Scroll>
    </Region>
  )
}

function Convert({ onOutput, initialState }: ToolProps) {
  const { t } = useTranslation()
  const [input, setInput] = useState((initialState?.input as string) ?? '255')
  const [fromBase, setFromBase] = useState<string>((initialState?.fromBase as string) ?? '10')
  const [conversions, setConversions] = useState<Conversion[]>([])
  const [error, setError] = useState<string | null>(null)
  const firedRef = useRef(false)

  useEffect(() => {
    const base = parseInt(fromBase, 10)
    // Strip only the prefix of the chosen base: "0b1" is a valid hex number, not binary.
    const raw = input.trim().replace(base === 16 ? /^0x/i : base === 2 ? /^0b/i : base === 8 ? /^0o/i : /^$/, '')
    if (!raw) { setConversions([]); setError(null); return }
    const valid = raw.toLowerCase().split('').every((ch) => { const d = parseInt(ch, 36); return d < base })
    if (!valid) {
      setError(`"${raw}" is not a valid base-${base} number`)
      setConversions([])
      return
    }
    // BigInt keeps values above 2^53 exact; parseInt would round them.
    const decimal = [...raw.toLowerCase()].reduce((acc, ch) => acc * BigInt(base) + BigInt(parseInt(ch, 36)), BigInt(0))
    setError(null)
    if (!firedRef.current) { analytics.buttonClick('base-converter', 'convert'); firedRef.current = true }
    const result = BASES.map((b) => {
      let val = decimal.toString(b.base).toUpperCase()
      if (b.base === 2) val = val.replace(/(.{4})(?=.)/g, '$1 ')
      return { ...b, value: b.base === 16 ? val : decimal.toString(b.base) }
    })
    setConversions(result)
    onOutput({ input, fromBase }, { decimal: decimal.toString(), hex: decimal.toString(16), binary: decimal.toString(2), octal: decimal.toString(8) })
  }, [input, fromBase, onOutput])

  return (
    <>
          <Section title={t('dev.base_converter', 'Base Converter')}>
            <Field
              id="base-input"
              label={t('dev.base_input', 'Input Number')}
            >
              <div className="space-y-2">
                <Seg<string>
                  value={fromBase}
                  onChange={setFromBase}
                  options={BASES.map(b => ({ value: String(b.base), label: b.label.slice(0, 3) }))}
                  label={t('dev.base_from', 'Input Base')}
                />
                <input
                  type="text"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  data-testid="base-input"
                  className="w-full rounded-d border border-d-border bg-d-raised px-3 py-2 text-sm text-d-ink placeholder:text-d-muted/70 focus-visible:border-d-accent focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-d-accent font-mono"
                  placeholder={fromBase === '16' ? 'FF' : fromBase === '2' ? '11111111' : '255'}
                  spellCheck={false}
                />
              </div>
            </Field>
          </Section>

          {error && <Notice tone="error">{error}</Notice>}

          {conversions.length > 0 && (
            <Section title={t('action.result', 'Results')}>
              <div className="space-y-2">
                {conversions.map((c) => (
                  <Row key={c.base} label={`${c.label} (base ${c.base})`} value={c.prefix + c.value} copy mono />
                ))}
              </div>
            </Section>
          )}

          {conversions.length === 0 && !error && (
            <Notice tone="info">{t('dev.base_input', 'Enter a number to convert it across all bases')}</Notice>
          )}
    </>
  )
}

// ---------------------------------------------------------------- Bitwise + IEEE-754 panes

const OPS: { value: BitOp; label: string }[] = [
  { value: 'and', label: 'AND' }, { value: 'or', label: 'OR' }, { value: 'xor', label: 'XOR' }, { value: 'not', label: 'NOT' },
  { value: 'shl', label: '<<' }, { value: 'shr', label: '>>' }, { value: 'ushr', label: '>>>' },
]

function BitGrid({ value, w, label, onToggle }: { value: bigint; w: Width; label: string; onToggle?: (i: number) => void }) {
  const bits = bitsOf(value, w)
  const bytes = bits.match(/.{8}/g) ?? []
  return (
    <div className="space-y-1" role="group" aria-label={label}>
      {bytes.map((byte, bi) => (
        <div key={bi} className="grid grid-cols-8 gap-1">
          {byte.split('').map((b, ci) => {
            const idx = w - 1 - (bi * 8 + ci)
            const cls = `h-11 min-w-0 rounded-d border font-mono text-sm ${b === '1' ? 'border-d-accent bg-d-accent/15 text-d-ink' : 'border-d-border bg-d-raised text-d-muted'}`
            return onToggle ? (
              <button key={ci} type="button" aria-pressed={b === '1'} aria-label={`${label} bit ${idx}`} onClick={() => onToggle(idx)} className={`${cls} focus-visible:outline-2 focus-visible:outline-d-accent`}>
                {b}
                <span className="block text-[9px] leading-none text-d-muted">{idx}</span>
              </button>
            ) : (
              <div key={ci} className={`${cls} flex flex-col items-center justify-center`}>
                {b}
                <span className="block text-[9px] leading-none text-d-muted">{idx}</span>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function BitwisePane({ mode }: { mode: 'bitwise' | 'ieee' }) {
  return mode === 'ieee' ? <IeeePane /> : <BitOps />
}

function BitOps() {
  const tx = useInlineText()
  const [w, setW] = useState<string>('32')
  const [op, setOp] = useState<BitOp>('and')
  const [a, setA] = useState('0xF0F0')
  const [b, setB] = useState('0x0FF0')
  const width = Number(w) as Width
  const pa = parseBig(a)
  const pb = parseBig(b)
  const unary = op === 'not'
  const shift = op === 'shl' || op === 'shr' || op === 'ushr'
  const bad = pa === null ? 'A' : !unary && pb === null ? 'B' : null
  const A = pa === null ? BigInt(0) : toUnsigned(pa, width)
  const B = pb === null ? BigInt(0) : shift ? pb : toUnsigned(pb, width)
  const res = bad ? null : bitOp(op, A, B, width)
  const toggleA = (i: number) => setA(hexOf(flipBit(A, i, width), width))
  const toggleB = (i: number) => setB(hexOf(flipBit(B, i, width), width))

  return (
    <>
      <Notice tone="info">{tx('Bitwise operations on fixed-width integers (BigInt, two\'s complement). It does not do floating point; see the IEEE-754 tab.', 'Operasi bitwise pada bilangan bulat lebar tetap (BigInt, two\'s complement). Tidak untuk bilangan desimal; lihat tab IEEE-754.')}</Notice>
      <Section title={tx('Operands', 'Operand')}>
        <div className="space-y-3">
          <Seg<string> value={w} onChange={setW} label={tx('Bit width', 'Lebar bit')} options={['8', '16', '32', '64'].map((v) => ({ value: v, label: v + '-bit' }))} />
          <Seg<BitOp> value={op} onChange={setOp} label={tx('Operation', 'Operasi')} options={OPS} />
          <Field id="bit-a" label="A" hint={tx('Decimal, 0x hex, 0b binary, 0o octal; negative allowed', 'Desimal, hex 0x, biner 0b, oktal 0o; boleh negatif')} error={bad === 'A' ? tx('Not a valid integer', 'Bukan bilangan bulat yang valid') : undefined}>
            <TextInput id="bit-a" mono value={a} onChange={(e) => setA(e.target.value)} spellCheck={false} autoComplete="off" />
          </Field>
          {!unary && (
            <Field id="bit-b" label={shift ? tx('B (shift count)', 'B (jumlah geser)') : 'B'} error={bad === 'B' ? tx('Not a valid integer', 'Bukan bilangan bulat yang valid') : undefined}>
              <TextInput id="bit-b" mono value={b} onChange={(e) => setB(e.target.value)} spellCheck={false} autoComplete="off" />
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            <span className="self-center text-xs text-d-muted">{tx('Try', 'Coba')}</span>
            <Chip on={false} onClick={() => { setW('8'); setOp('not'); setA('0x0F') }}>NOT 0x0F (8)</Chip>
            <Chip on={false} onClick={() => { setW('32'); setOp('ushr'); setA('-1'); setB('0') }}>-1 &gt;&gt;&gt; 0</Chip>
            <Chip on={false} onClick={() => { setW('8'); setOp('shr'); setA('0xF0'); setB('2') }}>0xF0 &gt;&gt; 2</Chip>
            <Chip on={false} onClick={() => { setW('16'); setOp('xor'); setA('0xFFFF'); setB('0x00FF') }}>XOR</Chip>
          </div>
        </div>
      </Section>
      {bad ? (
        <Notice tone="error">{tx(`Operand ${bad} is not a valid integer.`, `Operand ${bad} bukan bilangan bulat yang valid.`)}</Notice>
      ) : (
        <>
          <Section title={tx('Bits (tap a bit of A or B to flip it)', 'Bit (ketuk bit A atau B untuk membaliknya)')}>
            <div className="space-y-3">
              <BitGrid value={A} w={width} label="A" onToggle={toggleA} />
              {!unary && !shift && <BitGrid value={B} w={width} label="B" onToggle={toggleB} />}
              {res !== null && <BitGrid value={res} w={width} label={tx('Result', 'Hasil')} />}
            </div>
          </Section>
          {res !== null && (
            <Section title={tx('Result', 'Hasil')}>
              <dl className="space-y-2">
                <Row label={tx('Unsigned', 'Tanpa tanda')} value={toUnsigned(res, width).toString()} copy mono />
                <Row label={tx('Signed (two\'s complement)', 'Bertanda (two\'s complement)')} value={toSigned(res, width).toString()} copy mono />
                <Row label="Hex" value={hexOf(res, width)} copy mono />
                <Row label="Binary" value={'0b' + bitsOf(res, width)} copy mono />
                <Row label={tx('A as signed', 'A bertanda')} value={toSigned(A, width).toString()} mono />
                <Row label={tx('Working', 'Perhitungan')} value={unary ? `~${hexOf(A, width)} = ${hexOf(res, width)}` : `${hexOf(A, width)} ${OPS.find((o) => o.value === op)!.label} ${shift ? B.toString() : hexOf(B, width)} = ${hexOf(res, width)}`} mono />
              </dl>
              {shift && (pb as bigint) >= BigInt(width) && <p className="mt-2 text-xs text-d-muted">{tx('Shift count is at least the width: result is 0 (or all sign bits for >>).', 'Jumlah geser sama atau lebih dari lebar: hasil 0 (atau semua bit tanda untuk >>).')}</p>}
            </Section>
          )}
        </>
      )}
    </>
  )
}

function IeeePane() {
  const tx = useInlineText()
  const [kind, setKind] = useState<FloatKind>('f32')
  const [dec, setDec] = useState('0.1')
  const [hex, setHex] = useState('')
  const [src, setSrc] = useState<'dec' | 'hex'>('dec')
  const f = FLOAT[kind]
  const decOk = /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/.test(dec) || /^\s*[+-]?(Infinity|inf|NaN)\s*$/i.test(dec)
  let bits: bigint | null = null
  if (src === 'dec') {
    if (decOk) bits = encodeFloat(/inf/i.test(dec) ? (dec.trim().startsWith('-') ? -Infinity : Infinity) : /nan/i.test(dec) ? NaN : Number(dec), kind)
  } else bits = parseHexBits(hex, kind)
  const parts = bits === null ? null : floatParts(bits, kind)
  const value = bits === null ? null : decodeFloat(bits, kind)
  const hexShown = src === 'hex' ? hex : bits === null ? '' : '0x' + bits.toString(16).toUpperCase().padStart(f.total / 4, '0')
  const decShown = src === 'dec' ? dec : value === null ? '' : String(value)
  const err = bits !== null && src === 'dec' ? roundingError(dec, bits, kind) : null
  const hint = bits === null ? null : parts!.cls
  const total = f.total

  return (
    <>
      <Notice tone="info">{tx('Shows how a number is stored as an IEEE-754 float32 or float64. It does not do arithmetic or decimal (base-10) floats.', 'Menunjukkan cara bilangan disimpan sebagai float32 atau float64 IEEE-754. Tidak melakukan aritmetika atau float desimal.')}</Notice>
      <Section title={tx('Input', 'Masukan')}>
        <div className="space-y-3">
          <Seg<FloatKind> value={kind} onChange={setKind} label={tx('Format', 'Format')} options={[{ value: 'f32', label: 'float32' }, { value: 'f64', label: 'float64' }]} />
          <Field id="ieee-dec" label={tx('Decimal (encode)', 'Desimal (encode)')} error={src === 'dec' && !decOk ? tx('Not a number', 'Bukan angka') : undefined}>
            <TextInput id="ieee-dec" mono value={decShown} onChange={(e) => { setSrc('dec'); setDec(e.target.value) }} spellCheck={false} autoComplete="off" />
          </Field>
          <Field id="ieee-hex" label={tx(`Hex, ${total / 4} digits (decode)`, `Hex, ${total / 4} digit (decode)`)} error={src === 'hex' && bits === null ? tx('Not valid hex for this width', 'Hex tidak valid untuk lebar ini') : undefined}>
            <TextInput id="ieee-hex" mono value={hexShown} onChange={(e) => { setSrc('hex'); setHex(e.target.value) }} spellCheck={false} autoComplete="off" />
          </Field>
          <div className="flex flex-wrap gap-2">
            {[['0.1', '0.1'], ['1', '1'], ['-2.5', '-2.5'], ['NaN', 'NaN'], ['Infinity', 'Inf'], [kind === 'f32' ? '1e-45' : '5e-324', 'subnormal']].map(([v, l]) => (
              <Chip key={l} on={false} onClick={() => { setSrc('dec'); setDec(v) }}>{l}</Chip>
            ))}
          </div>
        </div>
      </Section>
      {parts && bits !== null && (
        <>
          <Section title={tx('Bit fields', 'Bidang bit')}>
            <p className="break-all font-mono text-sm leading-relaxed" aria-label={tx('Bit fields', 'Bidang bit')}>
              <span className="rounded bg-red-500/20 px-0.5 text-red-700 dark:text-red-300">{parts.sign}</span>{' '}
              <span className="rounded bg-emerald-500/20 px-0.5 text-emerald-700 dark:text-emerald-300">{parts.expBits}</span>{' '}
              <span className="rounded bg-sky-500/20 px-0.5 text-sky-700 dark:text-sky-300">{parts.manBits}</span>
            </p>
            <p className="mt-2 text-xs text-d-muted">
              <span className="text-red-700 dark:text-red-300">{tx('sign (1 bit)', 'tanda (1 bit)')}</span> · <span className="text-emerald-700 dark:text-emerald-300">{tx(`exponent (${f.exp} bits, bias ${f.bias})`, `eksponen (${f.exp} bit, bias ${f.bias})`)}</span> · <span className="text-sky-700 dark:text-sky-300">{tx(`mantissa (${f.man} bits)`, `mantisa (${f.man} bit)`)}</span>
            </p>
          </Section>
          <Section title={tx('Breakdown', 'Rincian')}>
            <dl className="space-y-2">
              <Row label={tx('Class', 'Kelas')} value={hint === 'nan' ? 'NaN' : hint === 'infinity' ? 'Infinity' : hint === 'zero' ? 'zero' : hint === 'subnormal' ? tx('subnormal (no implicit 1)', 'subnormal (tanpa 1 implisit)') : tx('normal', 'normal')} />
              <Row label={tx('Sign', 'Tanda')} value={parts.sign ? tx('1 = negative', '1 = negatif') : tx('0 = positive', '0 = positif')} />
              <Row label={tx('Exponent', 'Eksponen')} value={`${parts.exp} - ${f.bias} = ${parts.exp - BigInt(f.bias)}${parts.cls === 'subnormal' ? ` (${tx('subnormal uses', 'subnormal memakai')} ${parts.e})` : ''}`} mono />
              <Row label={tx('Mantissa', 'Mantisa')} value={'0x' + parts.man.toString(16).toUpperCase()} mono />
              <Row label={tx('Exact value', 'Nilai tepat')} value={parts.exact} copy mono />
              <Row label="Hex" value={'0x' + bits.toString(16).toUpperCase().padStart(f.total / 4, '0')} copy mono />
              {src === 'dec' && err && <Row label={tx('Rounding error (stored - typed)', 'Galat pembulatan (tersimpan - diketik)')} value={err} copy mono />}
            </dl>
            {src === 'dec' && err && err !== '0' && <p className="mt-2 text-xs text-d-muted">{tx('The typed decimal has no exact binary form, so the nearest float is stored. That is why 0.1 + 0.2 is not 0.3.', 'Desimal yang diketik tidak punya bentuk biner tepat, jadi float terdekat yang disimpan. Itu sebabnya 0.1 + 0.2 bukan 0.3.')}</p>}
          </Section>
        </>
      )}
      {!parts && <Stat label={tx('Waiting for a valid input', 'Menunggu masukan valid')} value="-" />}
    </>
  )
}
