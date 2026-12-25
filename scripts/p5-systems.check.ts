/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import assert from 'node:assert/strict'
import { oklchToHex, oklchToRgb, hexToOklch, parseOklch, parseColor, inSrgb, inDisplayP3, gamutMapSrgb, lightnessRamp, colorMixSnippet, fmtOklch } from '../src/lib/uiux/oklch.ts'
import { flatten, resolveAll, validate, parseDtcg, cssVars, tailwindTheme, scssVars, androidXml, dtcgJson, SAMPLE_TOKENS } from '../src/lib/uiux/tokens.ts'
import { contrastRatio, luminance, mapToDark, mapPalette, parsePalette, darkCss, cssSlug } from '../src/lib/uiux/darkmap.ts'
import { columnGrid, spacingScale, spacingCss, tailwindSpacing } from '../src/lib/uiux/grid.ts'
import { fluidParams, clampCss, sizeAt, charsPerLine, lineHeightFor, typeScale } from '../src/lib/uiux/fluid.ts'

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `expected ${b}, got ${a}`)

// oklch: reference oklch(0.627 0.258 29.23) = #ff0000, within 1 unit per channel
{
  const rgb = oklchToRgb({ l: 0.627, c: 0.258, h: 29.23 }).map((v) => Math.round(v * 255))
  const want = [255, 0, 0]
  rgb.forEach((v, i) => assert.ok(Math.abs(v - want[i]) <= 1, `channel ${i}: ${v}`))
}
{
  const red = hexToOklch('#ff0000')
  near(red.l, 0.628, 0.002)
  near(red.c, 0.258, 0.002)
  near(red.h, 29.23, 0.1)
  assert.equal(oklchToHex(hexToOklch('#3b82f6')), '#3b82f6')
  near(hexToOklch('#ffffff').l, 1, 1e-6)
}
{
  assert.deepEqual(parseOklch('oklch(0.627 0.258 29.23)'), { l: 0.627, c: 0.258, h: 29.23 })
  near(parseOklch('oklch(62.7% 0.258 29.23deg)').l, 0.627, 1e-9)
  assert.equal(parseOklch('oklch(x 1 2)'), null)
  assert.equal(parseColor('#fff').l > 0.99, true)
  assert.equal(parseColor('nonsense'), null)
  // reference red sits on the sRGB edge (green clamps to 0), so use a mid-chroma colour for the in-gamut case
  assert.equal(inSrgb({ l: 0.5, c: 0.1, h: 100 }), true)
  assert.equal(inSrgb({ l: 0.7, c: 0.3, h: 150 }), false)
  // a saturated colour outside sRGB but inside Display-P3
  assert.equal(inDisplayP3({ l: 0.7, c: 0.2, h: 150 }) && !inSrgb({ l: 0.7, c: 0.2, h: 150 }), true)
  const mapped = gamutMapSrgb({ l: 0.7, c: 0.3, h: 150 })
  assert.equal(inSrgb(mapped), true)
  near(mapped.l, 0.7, 1e-9)
  assert.ok(mapped.c < 0.3)
  assert.equal(fmtOklch({ l: 0.62712, c: 0.2581, h: 29.2345 }), 'oklch(0.627 0.258 29.23)')
  assert.equal(colorMixSnippet({ l: 0.5, c: 0.1, h: 200 }, 80, 'black'), 'color-mix(in oklch, oklch(0.5 0.1 200) 80%, black)')
  const ramp = lightnessRamp(0.12, 260)
  assert.deepEqual(ramp.map((r) => r.step), [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950])
  for (let i = 1; i < ramp.length; i++) assert.ok(ramp[i].color.l < ramp[i - 1].color.l)
  near(ramp[0].color.l, 0.98, 1e-9)
  near(ramp[10].color.l, 0.22, 1e-9)
}

// tokens
{
  assert.deepEqual(validate(SAMPLE_TOKENS), [])
  const light = resolveAll(flatten(SAMPLE_TOKENS).tokens, 'light')
  const dark = resolveAll(flatten(SAMPLE_TOKENS).tokens, 'dark')
  const get = (rs, p) => rs.find((r) => r.path === p).value
  assert.equal(get(light, 'color.brand.500'), '#3b82f6')
  assert.equal(get(dark, 'color.brand.500'), '#60a5fa')
  assert.equal(get(light, 'color.accent'), '#3b82f6')
  assert.equal(get(dark, 'color.accent'), '#60a5fa')
  assert.equal(get(dark, 'color.surface'), '#0f172a')
  assert.equal(get(light, 'color.surface'), '#ffffff')
  assert.equal(get(light, 'space.base'), '4px')
  // cycle, broken alias, missing value, structure
  const cyc = { a: { $value: '{b}' }, b: { $value: '{a}' } }
  assert.ok(validate(cyc).some((i) => i.message.startsWith('Cycle: a -> b -> a')))
  assert.ok(validate({ x: { $value: '{nope}' } }).some((i) => i.message.startsWith('Broken alias')))
  assert.ok(validate({ x: { $type: 'color' } }).some((i) => i.message === 'Missing $value'))
  assert.ok(validate({ x: 'loose' }).some((i) => i.message.startsWith('Not a group')))
  assert.ok(validate({ x: { $value: '{x}' } }).some((i) => i.message.startsWith('Cycle')))
  assert.ok(parseDtcg('{').error.startsWith('Invalid JSON'))
  assert.ok(parseDtcg('[]').error)
  const parsed = parseDtcg(dtcgJson(SAMPLE_TOKENS))
  assert.deepEqual(parsed.tree, SAMPLE_TOKENS)
  // exporters
  const lr = resolveAll(flatten(SAMPLE_TOKENS).tokens, 'light')
  assert.ok(cssVars(lr).includes('  --color-brand-500: #3b82f6;'))
  assert.ok(cssVars(lr).startsWith(':root {'))
  assert.ok(tailwindTheme(lr).includes('  --color-brand-500: #3b82f6;'))
  assert.ok(tailwindTheme(lr).includes('  --spacing-space-base: 4px;'))
  assert.ok(tailwindTheme(lr).includes('  --font-family-sans: Inter, system-ui, sans-serif;'))
  assert.ok(scssVars(lr).includes('$color-brand-500: #3b82f6;'))
  const xml = androidXml(lr)
  assert.ok(xml.includes('<color name="color_brand_500">#3B82F6</color>'))
  assert.ok(!xml.includes('space_base'))
  const alpha = androidXml(resolveAll(flatten({ c: { $type: 'color', a: { $value: '#11223380' } } }).tokens, 'light'))
  assert.ok(alpha.includes('>#80112233</color>'))
}

// darkmap
{
  near(contrastRatio('#000000', '#ffffff'), 21, 1e-9)
  near(luminance('#ffffff'), 1, 1e-9)
  assert.equal(contrastRatio('#zzz', '#fff'), null)
  const dark = mapToDark('#111111', '#0b0b0f', 4.5)
  assert.equal(dark.ok, true)
  assert.ok(dark.ratio >= 4.5)
  const onBlack = mapToDark('#ffffff', '#000000', 4.5)
  assert.equal(onBlack.ok, true)
  assert.ok(onBlack.ratio >= 4.5)
  const onWhite = mapToDark('#000000', '#ffffff', 4.5)
  assert.equal(onWhite.ok, true)
  const palette = [{ role: 'text', hex: '#111111' }, { role: 'muted', hex: '#6b7280' }, { role: 'accent', hex: '#2563eb' }]
  const mapped = mapPalette(palette, '#0b0b0f', 4.5)
  assert.equal(mapped.length, 3)
  mapped.forEach((m) => assert.ok(!m.ok || m.ratio >= 4.5))
  const parsed = parsePalette('text #111111\nbg: #ffffff\nfoo\n#ff0000 accent\n')
  assert.equal(parsed.colours.length, 3)
  assert.equal(parsed.colours[1].role, 'bg')
  assert.equal(parsed.colours[2].role, 'accent')
  assert.equal(parsed.errors.length, 1)
  assert.ok(parsed.errors[0].startsWith('Line 3'))
  assert.equal(cssSlug('Text Primary!'), 'text-primary')
  const css = darkCss(parsed.colours, [{ role: 'text', to: '#eeeeee' }])
  assert.ok(css.includes('@media (prefers-color-scheme: dark)'))
  assert.ok(css.includes(':root:not([data-theme="light"])'))
  assert.ok(css.includes(':root[data-theme="dark"]'))
  assert.ok(css.includes('  --color-text: #111111;'))
  assert.ok(css.includes('  --color-text: #eeeeee;'))
}

// grid
{
  // 1200 px, 12 columns, 24 px gutter, 0 margin: (1200 - 11 * 24) / 12 = 78 px
  const g = columnGrid({ width: 1200, columns: 12, gutter: 24, margin: 0, maxWidth: 1200 })
  near(g.columnWidth, 78, 1e-9)
  near(g.columns[1].left, 102, 1e-9)
  near(g.columns[11].left + g.columns[11].width, 1200, 1e-9)
  const centred = columnGrid({ width: 1440, columns: 12, gutter: 24, margin: 0, maxWidth: 1200 })
  near(centred.columns[0].left, 120, 1e-9)
  assert.ok(columnGrid({ width: 1200, columns: 0, gutter: 24, margin: 0, maxWidth: 1200 }).error)
  assert.ok(columnGrid({ width: 100, columns: 12, gutter: 24, margin: 0, maxWidth: 1200 }).error)
  const s = spacingScale(4, 'multiples', 1.5, 6)
  assert.deepEqual(s.map((x) => x.key), ['0', '0.5', '1', '1.5', '2', '3'])
  assert.deepEqual(s.map((x) => x.px), [0, 2, 4, 6, 8, 12])
  assert.ok(spacingCss(s).includes('  --space-0_5: 2px;'))
  assert.ok(tailwindSpacing(s).includes('"1.5": "6px",'))
  const m = spacingScale(16, 'modular', 1.25, 3)
  assert.deepEqual(m.map((x) => x.px), [12.8, 16, 20])
}

// fluid: 16 px at 320 px, 20 px at 1280 px
{
  const spec = { minSize: 16, maxSize: 20, minVw: 320, maxVw: 1280 }
  const p = fluidParams(spec).params
  near(p.slopeVw, 0.416667, 1e-5)
  near(p.interceptRem, 0.916667, 1e-5)
  near(p.interceptPx + p.slope * 320, 16, 1e-9)
  near(p.interceptPx + p.slope * 1280, 20, 1e-9)
  assert.equal(clampCss(spec), 'clamp(1rem, 0.9167rem + 0.4167vw, 1.25rem)')
  near(sizeAt(spec, 320), 16, 1e-9)
  near(sizeAt(spec, 1280), 20, 1e-9)
  near(sizeAt(spec, 800), 18, 1e-9)
  near(sizeAt(spec, 100), 16, 1e-9)
  near(sizeAt(spec, 2000), 20, 1e-9)
  assert.ok(fluidParams({ minSize: 16, maxSize: 20, minVw: 1280, maxVw: 320 }).error)
  assert.equal(charsPerLine(600, 16).chars, 75)
  assert.equal(charsPerLine(600, 16).status, 'ideal')
  assert.equal(charsPerLine(300, 16).status, 'short')
  assert.equal(charsPerLine(900, 16).status, 'long')
  assert.equal(lineHeightFor(16), 1.6)
  assert.equal(lineHeightFor(48), 1.15)
  assert.equal(typeScale(spec).length, 6)
}

console.log('OK')
