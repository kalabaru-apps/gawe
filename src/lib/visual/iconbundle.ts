/** SVG icon pack normaliser and code generators (TSX, Vue, sprite). Pure strings. */
// ponytail: '.ts' suffix keeps node-run checks working; drop it once checks run through a bundler
/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */
// @ts-ignore
import { sanitizeSvg, extractColors, toCurrentColor, getRootAttr, parseViewBox, intrinsicSize } from './svgstudio.ts'

export function toPascal(name: string): string {
  const base = name.replace(/\.svg$/i, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  const s = base.split(/[^a-zA-Z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('')
  return /^[A-Za-z]/.test(s) ? s : `Icon${s}`
}

export function toKebab(pascal: string): string {
  return pascal.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2').toLowerCase()
}

/** Make names unique, case-insensitively: Home, Home2, Home3. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>()
  return names.map((n) => {
    const k = n.toLowerCase(), c = (seen.get(k) ?? 0) + 1
    seen.set(k, c)
    return c === 1 ? n : `${n}${c}`
  })
}

export interface Normalized { svg: string; viewBox: string; mono: boolean; error?: string }

export function normalizeSvg(src: string, opts: { currentColor: boolean; idPrefix: string }): Normalized {
  let s = sanitizeSvg(src)
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '')
    .replace(/<(?:sodipodi|inkscape):[^>]*\/>/gi, '')
    .replace(/<(sodipodi|inkscape):(\w+)[^>]*>[\s\S]*?<\/\1:\2>/gi, '')
    .replace(/\s(?:sodipodi|inkscape):[\w-]+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/\sxml:space\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/\sxmlns:(?!xlink)[\w-]+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .trim()
  if (!/<svg[\s>]/i.test(s)) return { svg: '', viewBox: '', mono: false, error: 'No <svg> element found' }
  let vb = parseViewBox(s)
  if (!vb) { const z = intrinsicSize(s); vb = [0, 0, z.w, z.h] }
  const viewBox = vb.join(' ')
  // Root: drop width/height/version, keep viewBox, normalise xmlns.
  s = s.replace(/<svg\b[^>]*>/i, (tag) => {
    const keep = [...tag.matchAll(/\s([\w:-]+)\s*=\s*("[^"]*"|'[^']*')/g)]
      .filter((m) => !/^(width|height|version|viewbox|xmlns|x|y|id|style|class|enable-background|baseprofile|xml:space)$/i.test(m[1]))
      .map((m) => `${m[1]}=${m[2]}`)
    const xlink = /xlink:/.test(s.replace(tag, '')) ? ' xmlns:xlink="http://www.w3.org/1999/xlink"' : ''
    return `<svg xmlns="http://www.w3.org/2000/svg"${xlink} viewBox="${viewBox}"${keep.length ? ' ' + keep.join(' ') : ''}>`
  })
  // ids: drop unused, prefix referenced
  const ids = [...s.matchAll(/\sid\s*=\s*["']([^"']+)["']/g)].map((m) => m[1])
  for (const id of new Set(ids)) {
    const esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const used = new RegExp(`url\\(\\s*#${esc}\\s*\\)|href\\s*=\\s*["']#${esc}["']`).test(s)
    if (!used) s = s.replace(new RegExp(`\\sid\\s*=\\s*["']${esc}["']`, 'g'), '')
    else {
      const nid = `${opts.idPrefix}-${id}`
      s = s.replace(new RegExp(`(\\sid\\s*=\\s*["'])${esc}(["'])`, 'g'), `$1${nid}$2`)
        .replace(new RegExp(`url\\(\\s*#${esc}\\s*\\)`, 'g'), `url(#${nid})`)
        .replace(new RegExp(`(href\\s*=\\s*["'])#${esc}(["'])`, 'g'), `$1#${nid}$2`)
    }
  }
  s = s.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ')
  const colors = extractColors(s)
  const mono = colors.length <= 1
  if (opts.currentColor && mono) {
    if (colors.length === 1) s = toCurrentColor(s)
    else if (!/\s(?:fill|stroke)\s*=/.test(s)) s = s.replace(/^<svg\b/, '<svg fill="currentColor"')
  }
  return { svg: s, viewBox, mono }
}

const inner = (svg: string) => svg.replace(/^<svg\b[^>]*>/i, '').replace(/<\/svg\s*>\s*$/i, '')
const rootAttrs = (svg: string) => (/^<svg\b([^>]*)>/i.exec(svg)?.[1] ?? '').trim()

// ---------- JSX ----------

const camel = (n: string) => (/^(data|aria)-/.test(n) ? n : n.replace(/[-:]([a-z])/g, (_, c) => c.toUpperCase()))

function jsxAttr(name: string, raw: string): string {
  const val = raw.slice(1, -1)
  if (name === 'class') return `className="${val}"`
  if (name === 'style') {
    const o = val.split(';').map((x) => x.trim()).filter(Boolean).map((x) => {
      const i = x.indexOf(':')
      return `${camel(x.slice(0, i).trim())}: '${x.slice(i + 1).trim().replace(/'/g, "\\'")}'`
    })
    return `style={{ ${o.join(', ')} }}`
  }
  return val.includes('"') ? `${camel(name)}={'${val.replace(/'/g, "\\'")}'}` : `${camel(name)}="${val}"`
}

export function svgToJsx(svg: string): string {
  return svg
    .replace(/<style([^>]*)>([\s\S]*?)<\/style>/gi, (_, a, c) => `<style${a}>{\`${c.replace(/[`\\]|\$\{/g, '\\$&')}\`}</style>`)
    .replace(/<([a-zA-Z][\w:-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g, (_, tag, attrs, close) => {
      const out = [...attrs.matchAll(/([\w:.-]+)\s*=\s*("[^"]*"|'[^']*')/g)].map((m) => jsxAttr(m[1], m[2]))
      return `<${tag}${out.length ? ' ' + out.join(' ') : ''}${close ? ' /' : ''}>`
    })
}

export function tsxComponent(name: string, svg: string, forward: boolean): string {
  const jsx = svgToJsx(svg)
  const attrs = rootAttrs(jsx).replace(/^xmlns="[^"]*"\s*/, '')
  const body = `<svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" ${attrs.replace(/xmlns="[^"]*"\s*/, '')}${forward ? ' ref={ref}' : ''} {...props}>${inner(jsx)}</svg>`.replace(/\s{2,}/g, ' ')
  if (forward) {
    return `import { forwardRef, type SVGProps } from 'react'\n\nconst ${name} = forwardRef<SVGSVGElement, SVGProps<SVGSVGElement>>((props, ref) => (\n  ${body}\n))\n${name}.displayName = '${name}'\n\nexport default ${name}\n`
  }
  return `import type { SVGProps } from 'react'\n\nconst ${name} = (props: SVGProps<SVGSVGElement>) => (\n  ${body}\n)\n\nexport default ${name}\n`
}

export function vueComponent(name: string, svg: string): string {
  const attrs = rootAttrs(svg).replace(/xmlns="[^"]*"\s*/, '')
  return `<script setup lang="ts">\ndefineOptions({ name: '${name}', inheritAttrs: true })\n</script>\n\n<template>\n  <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" ${attrs}>${inner(svg)}</svg>\n</template>\n`
}

export function barrel(names: string[]): string {
  return names.map((n) => `export { default as ${n} } from './${n}'`).join('\n') + '\n'
}

export function spriteSheet(icons: { id: string; svg: string }[]): string {
  const hasXlink = icons.some((i) => /xlink:/.test(i.svg))
  const syms = icons.map((i) => `  <symbol id="${i.id}" viewBox="${getRootAttr(i.svg, 'viewBox') ?? '0 0 24 24'}">${inner(i.svg)}</symbol>`)
  return `<svg xmlns="http://www.w3.org/2000/svg"${hasXlink ? ' xmlns:xlink="http://www.w3.org/1999/xlink"' : ''} style="display:none">\n${syms.join('\n')}\n</svg>\n`
}

export function usageMd(icons: { name: string; id: string }[], o: { tsx: boolean; vue: boolean; sprite: boolean; svg: boolean }): string {
  const a = icons[0]
  const parts = [`# Icon pack\n\n${icons.length} icons: ${icons.map((i) => i.name).join(', ')}.\n`]
  if (o.tsx) parts.push(`## React\n\n\`\`\`tsx\nimport { ${a.name} } from './react'\n\n<${a.name} className="size-6 text-blue-600" />\n\`\`\`\n\nIcons are 1em square and inherit the text colour through currentColor.\n`)
  if (o.vue) parts.push(`## Vue\n\n\`\`\`vue\n<script setup>\nimport ${a.name} from './vue/${a.name}.vue'\n</script>\n<template><${a.name} class="icon" /></template>\n\`\`\`\n`)
  if (o.sprite) parts.push(`## Sprite\n\nInline sprite.svg once near the top of <body>, then:\n\n\`\`\`html\n<svg width="24" height="24"><use href="#${a.id}"/></svg>\n\`\`\`\n`)
  if (o.svg) parts.push(`## Plain SVG\n\nCleaned files are in svg/. Set colour with CSS \`color\` when the file uses currentColor.\n`)
  return parts.join('\n')
}
