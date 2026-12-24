/** GLSL shader studio helpers: wrapper assembly, slider comments, compiler-log remapping. DOM-free. */

export interface Slider { name: string; min: number; max: number; def: number }

/** `// @slider name min max default`, first 4 only. */
export function parseSliders(src: string): Slider[] {
  const out: Slider[] = []
  const re = /^\s*\/\/\s*@slider\s+([A-Za-z_]\w*)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)/gm
  let m: RegExpExecArray | null
  while ((m = re.exec(src)) && out.length < 4) {
    const [min, max, def] = [m[2], m[3], m[4]].map(Number)
    if (![min, max, def].every(Number.isFinite) || min >= max) continue
    if (out.some((s) => s.name === m![1])) continue
    out.push({ name: m[1], min, max, def: Math.min(max, Math.max(min, def)) })
  }
  return out
}

/** Full fragment source plus the number of wrapper lines before the user's first line. */
export function buildFragment(user: string, sliders: Slider[], gl2: boolean): { source: string; lineOffset: number } {
  const head: string[] = []
  if (gl2) head.push('#version 300 es')
  head.push('#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif')
  head.push('uniform vec3 iResolution;', 'uniform float iTime;', 'uniform vec4 iMouse;', 'uniform int iFrame;')
  for (const s of sliders) {
    // user may declare the uniform themselves
    if (!new RegExp(`uniform\\s+float\\s+${s.name}\\b`).test(user)) head.push(`uniform float ${s.name};`)
  }
  if (gl2) head.push('out vec4 shaderOut;', '#define texture2D texture')
  const tail = gl2
    ? '\nvoid main() { vec4 c = vec4(0.0, 0.0, 0.0, 1.0); mainImage(c, gl_FragCoord.xy); shaderOut = vec4(c.rgb, 1.0); }\n'
    : '\nvoid main() { vec4 c = vec4(0.0, 0.0, 0.0, 1.0); mainImage(c, gl_FragCoord.xy); gl_FragColor = vec4(c.rgb, 1.0); }\n'
  return { source: head.join('\n') + '\n' + user + tail, lineOffset: head.length }
}

/** Turn a WebGL info log into readable lines with user-source line numbers. Wrapper lines become "wrapper". */
export function remapLog(log: string, lineOffset: number): string[] {
  const out: string[] = []
  for (const raw of log.split('\n')) {
    const l = raw.replace(/\0/g, '').trim()
    if (!l) continue
    const m = /^(?:ERROR|WARNING):\s*\d+:(\d+):\s*(.*)$/.exec(l) ?? /^\d+:(\d+)(?:\(\d+\))?:\s*(.*)$/.exec(l)
    if (!m) { out.push(l); continue }
    const line = Number(m[1]) - lineOffset
    out.push(line >= 1 ? `Line ${line}: ${m[2]}` : `Wrapper: ${m[2]}`)
  }
  return out
}

const MAIN = (body: string) => `void mainImage(out vec4 fragColor, in vec2 fragCoord) {\n${body}\n}\n`

export const PRESETS: { id: string; name: string; code: string }[] = [
  {
    id: 'plasma', name: 'Plasma',
    code: `// @slider speed 0 3 1\n// @slider scale 1 12 4\n` + MAIN(`  vec2 uv = fragCoord / iResolution.xy;
  vec2 p = (uv - 0.5) * scale;
  float t = iTime * speed;
  float v = sin(p.x + t) + sin(p.y * 1.3 + t * 0.7) + sin((p.x + p.y) * 0.8 + t * 1.2) + sin(length(p) * 1.5 - t);
  vec3 col = 0.5 + 0.5 * cos(v + vec3(0.0, 2.1, 4.2));
  fragColor = vec4(col, 1.0);`),
  },
  {
    id: 'tunnel', name: 'Tunnel',
    code: `// @slider speed 0 4 1\n// @slider twist 0 3 1\n` + MAIN(`  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float r = length(p);
  float a = atan(p.y, p.x);
  float z = 0.3 / (r + 0.001);
  float t = iTime * speed;
  float stripes = sin(a * 6.0 + z * twist * 2.0 + t) * 0.5 + 0.5;
  float rings = sin(z * 6.0 - t * 3.0) * 0.5 + 0.5;
  float fade = smoothstep(0.0, 0.5, r);
  vec3 col = mix(vec3(0.05, 0.1, 0.4), vec3(1.0, 0.5, 0.2), stripes * rings) * fade;
  fragColor = vec4(col, 1.0);`),
  },
  {
    id: 'sphere', name: 'Sphere',
    code: `// @slider radius 0.2 0.9 0.6\n// @slider shine 4 128 32\n` + MAIN(`  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  vec3 ro = vec3(0.0, 0.0, -2.0);
  vec3 rd = normalize(vec3(p, 1.5));
  float b = dot(ro, rd);
  float cc = dot(ro, ro) - radius * radius;
  float h = b * b - cc;
  vec3 col = mix(vec3(0.1, 0.12, 0.2), vec3(0.02, 0.02, 0.06), length(p));
  if (h > 0.0) {
    float t = -b - sqrt(h);
    vec3 pos = ro + rd * t;
    vec3 n = normalize(pos);
    vec3 l = normalize(vec3(sin(iTime), 0.7, -0.6));
    float dif = max(dot(n, l), 0.0);
    vec3 hv = normalize(l - rd);
    float spe = pow(max(dot(n, hv), 0.0), shine);
    float chk = mod(floor(n.x * 6.0 + iTime) + floor(n.y * 6.0), 2.0);
    vec3 base = mix(vec3(0.9, 0.3, 0.2), vec3(0.95, 0.85, 0.7), chk);
    col = base * (0.15 + 0.85 * dif) + spe;
  }
  fragColor = vec4(col, 1.0);`),
  },
  {
    id: 'metaballs', name: 'Metaballs',
    code: `// @slider threshold 0.5 3 1.2\n// @slider speed 0 3 1\n` + MAIN(`  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  float f = 0.0;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 c = 0.35 * vec2(sin(iTime * speed * 0.6 + fi * 1.7), cos(iTime * speed * 0.5 + fi * 2.3));
    float d = length(p - c);
    f += 0.012 / (d * d + 0.002);
  }
  float edge = smoothstep(threshold - 0.1, threshold + 0.1, f);
  vec3 col = mix(vec3(0.05, 0.06, 0.12), vec3(0.95, 0.35, 0.55), edge);
  col += 0.25 * vec3(0.3, 0.6, 1.0) * smoothstep(threshold + 0.1, threshold + 1.5, f);
  fragColor = vec4(col, 1.0);`),
  },
  {
    id: 'clouds', name: 'Noise clouds',
    code: `// @slider drift 0 2 0.5\n// @slider zoom 1 10 3\n` + `float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.0 + vec2(17.0, 31.0);
    a *= 0.5;
  }
  return v;
}
` + MAIN(`  vec2 uv = fragCoord / iResolution.xy;
  vec2 p = vec2(uv.x * iResolution.x / iResolution.y, uv.y) * zoom;
  float n = fbm(p + vec2(iTime * drift, 0.0));
  vec3 sky = mix(vec3(0.25, 0.5, 0.9), vec3(0.65, 0.8, 1.0), uv.y);
  vec3 col = mix(sky, vec3(1.0), smoothstep(0.45, 0.8, n));
  fragColor = vec4(col, 1.0);`),
  },
  {
    id: 'grid', name: 'Grid waves',
    code: `// @slider freq 2 30 12\n// @slider amp 0 1 0.4\n` + MAIN(`  vec2 uv = fragCoord / iResolution.xy;
  vec2 p = uv * freq;
  p.y += sin(p.x * 0.8 + iTime * 1.5) * amp * 3.0;
  vec2 g = abs(fract(p) - 0.5);
  float line = smoothstep(0.44, 0.5, max(g.x, g.y));
  vec3 col = mix(vec3(0.04, 0.05, 0.12), vec3(0.2, 0.9, 0.8), line);
  col *= 0.6 + 0.4 * sin(uv.x * 6.0 + iTime);
  fragColor = vec4(col, 1.0);`),
  },
  {
    id: 'rings', name: 'Rings',
    code: `// @slider count 2 40 14\n// @slider speed 0 6 3\n` + MAIN(`  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  vec2 m = vec2(0.0);
  if (length(iMouse.xy) > 0.0) m = (iMouse.xy - 0.5 * iResolution.xy) / iResolution.y;
  float d = length(p - m);
  float w = sin(d * count * 6.2831 - iTime * speed);
  float edge = smoothstep(0.0, 0.3, w);
  vec3 col = mix(vec3(0.95, 0.9, 0.8), vec3(0.1, 0.1, 0.25), edge);
  col *= 1.0 - 0.6 * d;
  fragColor = vec4(col, 1.0);`),
  },
  {
    id: 'fractal', name: 'Julia fractal',
    code: `// @slider iterations 8 80 48\n// @slider zoom 0.5 4 2.4\n` + MAIN(`  vec2 p = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  vec2 c = vec2(-0.8 + 0.1 * cos(iTime * 0.4), 0.156 + 0.1 * sin(iTime * 0.3));
  vec2 z = p * zoom;
  float n = 0.0;
  for (int i = 0; i < 100; i++) {
    if (float(i) >= iterations) break;
    z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
    if (dot(z, z) > 16.0) break;
    n += 1.0;
  }
  float t = n / iterations;
  vec3 col = vec3(0.0);
  if (n < iterations) col = 0.5 + 0.5 * cos(6.2831 * (t * 2.0 + vec3(0.0, 0.33, 0.67)));
  fragColor = vec4(col, 1.0);`),
  },
]
