/** Caret marker inside a snippet: removed on insert, the caret lands there. */
export const CARET = '\u00A6'

export interface Sym { tab: string; label: string; latex: string }
export interface Snippet { id: string; en: string; idn: string; latex: string }
export interface Formula { id: string; en: string; idn: string; latex: string }

export const TABS: { id: string; en: string; idn: string }[] = [
  { id: 'greek', en: 'Greek', idn: 'Yunani' },
  { id: 'operators', en: 'Operators', idn: 'Operator' },
  { id: 'relations', en: 'Relations', idn: 'Relasi' },
  { id: 'arrows', en: 'Arrows', idn: 'Panah' },
  { id: 'calculus', en: 'Calculus', idn: 'Kalkulus' },
  { id: 'sets', en: 'Sets and logic', idn: 'Himpunan dan logika' },
  { id: 'matrices', en: 'Matrices', idn: 'Matriks' },
  { id: 'fonts', en: 'Fonts', idn: 'Huruf' },
]

const s = (tab: string, items: [string, string][]): Sym[] => items.map(([label, latex]) => ({ tab, label, latex }))
const g = (names: string[]) => names.map((n) => [`\\${n}`, `\\${n}`] as [string, string])

export const PALETTE: Sym[] = [
  ...s('greek', g(['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'vartheta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'rho', 'sigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega', 'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Phi', 'Psi', 'Omega'])),
  ...s('operators', [['+', '+'], ['-', '-'], ['\\pm', '\\pm'], ['\\mp', '\\mp'], ['\\times', '\\times'], ['\\div', '\\div'], ['\\cdot', '\\cdot'], ['\\ast', '\\ast'], ['\\circ', '\\circ'], ['\\oplus', '\\oplus'], ['\\otimes', '\\otimes'], ['\\sqrt{}', `\\sqrt{${CARET}}`], ['\\frac{}{}', `\\frac{${CARET}}{}`], ['x^{}', `^{${CARET}}`], ['x_{}', `_{${CARET}}`], ['\\bar{x}', `\\bar{${CARET}}`], ['\\hat{x}', `\\hat{${CARET}}`], ['\\vec{x}', `\\vec{${CARET}}`], ['\\dots', '\\dots'], ['\\cdots', '\\cdots']]),
  ...s('relations', g(['leq', 'geq', 'neq', 'approx', 'equiv', 'sim', 'simeq', 'cong', 'propto', 'll', 'gg', 'perp', 'parallel', 'mid', 'doteq']).concat([['=', '=']])),
  ...s('arrows', g(['to', 'leftarrow', 'rightarrow', 'leftrightarrow', 'Rightarrow', 'Leftarrow', 'Leftrightarrow', 'mapsto', 'uparrow', 'downarrow', 'implies', 'iff', 'rightleftharpoons', 'longrightarrow'])),
  ...s('calculus', [['\\int', '\\int'], ['\\iint', '\\iint'], ['\\oint', '\\oint'], ['\\int_a^b', `\\int_{${CARET}}^{} \\, dx`], ['\\sum', '\\sum'], ['\\prod', '\\prod'], ['\\lim', `\\lim_{${CARET} \\to \\infty}`], ['\\partial', '\\partial'], ['\\nabla', '\\nabla'], ['\\infty', '\\infty'], ['\\frac{d}{dx}', '\\frac{d}{dx}'], ['\\frac{\\partial}{\\partial x}', '\\frac{\\partial}{\\partial x}'], ['\\sin', '\\sin'], ['\\cos', '\\cos'], ['\\tan', '\\tan'], ['\\ln', '\\ln'], ['\\log', '\\log'], ['\\exp', '\\exp']]),
  ...s('sets', g(['in', 'notin', 'subset', 'subseteq', 'supset', 'supseteq', 'cup', 'cap', 'setminus', 'emptyset', 'forall', 'exists', 'nexists', 'neg', 'land', 'lor', 'therefore', 'because', 'mathbb{R}', 'mathbb{N}', 'mathbb{Z}', 'mathbb{Q}', 'mathbb{C}'])),
  ...s('matrices', [['pmatrix 2x2', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'], ['bmatrix 2x2', '\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}'], ['vmatrix 2x2', '\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}'], ['pmatrix 3x3', '\\begin{pmatrix} a & b & c \\\\ d & e & f \\\\ g & h & i \\end{pmatrix}'], ['column vector', '\\begin{pmatrix} x \\\\ y \\\\ z \\end{pmatrix}'], ['cases', '\\begin{cases} a & \\text{if } x > 0 \\\\ b & \\text{otherwise} \\end{cases}'], ['\\\\ (new row)', ' \\\\ '], ['& (column)', ' & ']]),
  ...s('fonts', [['\\mathbf{}', `\\mathbf{${CARET}}`], ['\\mathit{}', `\\mathit{${CARET}}`], ['\\mathrm{}', `\\mathrm{${CARET}}`], ['\\mathbb{}', `\\mathbb{${CARET}}`], ['\\mathcal{}', `\\mathcal{${CARET}}`], ['\\mathfrak{}', `\\mathfrak{${CARET}}`], ['\\mathsf{}', `\\mathsf{${CARET}}`], ['\\mathtt{}', `\\mathtt{${CARET}}`], ['\\text{}', `\\text{${CARET}}`], ['\\boldsymbol{}', `\\boldsymbol{${CARET}}`]]),
]

export const SNIPPETS: Snippet[] = [
  { id: 'frac', en: 'Fraction', idn: 'Pecahan', latex: `\\frac{${CARET}}{}` },
  { id: 'sqrt', en: 'Square root', idn: 'Akar kuadrat', latex: `\\sqrt{${CARET}}` },
  { id: 'sum', en: 'Sum', idn: 'Sigma', latex: `\\sum_{i=1}^{n} ${CARET}` },
  { id: 'int', en: 'Integral', idn: 'Integral', latex: `\\int_{a}^{b} ${CARET} \\, dx` },
  { id: 'matrix', en: 'Matrix 2x2', idn: 'Matriks 2x2', latex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
  { id: 'cases', en: 'Cases', idn: 'Kasus', latex: `f(x) = \\begin{cases} ${CARET} & x \\ge 0 \\\\ & x < 0 \\end{cases}` },
  { id: 'aligned', en: 'Aligned equations', idn: 'Persamaan sejajar', latex: `\\begin{aligned} ${CARET} &= \\\\ &= \\end{aligned}` },
  { id: 'limit', en: 'Limit', idn: 'Limit', latex: `\\lim_{x \\to ${CARET}} f(x)` },
]

export const FORMULAS: Formula[] = [
  { id: 'quadratic', en: 'Quadratic formula', idn: 'Rumus kuadrat', latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
  { id: 'euler', en: 'Euler identity', idn: 'Identitas Euler', latex: 'e^{i\\pi} + 1 = 0' },
  { id: 'gauss', en: 'Gaussian integral', idn: 'Integral Gauss', latex: '\\int_{-\\infty}^{\\infty} e^{-x^2} \\, dx = \\sqrt{\\pi}' },
  { id: 'bayes', en: 'Bayes theorem', idn: 'Teorema Bayes', latex: 'P(A \\mid B) = \\frac{P(B \\mid A)\\, P(A)}{P(B)}' },
  { id: 'maxwell', en: 'Maxwell equations', idn: 'Persamaan Maxwell', latex: '\\begin{aligned} \\nabla \\cdot \\mathbf{E} &= \\frac{\\rho}{\\varepsilon_0} \\\\ \\nabla \\cdot \\mathbf{B} &= 0 \\\\ \\nabla \\times \\mathbf{E} &= -\\frac{\\partial \\mathbf{B}}{\\partial t} \\\\ \\nabla \\times \\mathbf{B} &= \\mu_0 \\mathbf{J} + \\mu_0 \\varepsilon_0 \\frac{\\partial \\mathbf{E}}{\\partial t} \\end{aligned}' },
  { id: 'normal', en: 'Normal distribution', idn: 'Distribusi normal', latex: 'f(x) = \\frac{1}{\\sigma \\sqrt{2\\pi}} e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}' },
  { id: 'taylor', en: 'Taylor series', idn: 'Deret Taylor', latex: 'f(x) = \\sum_{n=0}^{\\infty} \\frac{f^{(n)}(a)}{n!} (x-a)^n' },
  { id: 'det', en: 'Matrix determinant', idn: 'Determinan matriks', latex: '\\det \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} = ad - bc' },
]

/** Replace text[start..end] with ins; the caret marker in ins (if any) sets the caret, else caret goes after ins. */
export function insertAt(text: string, start: number, end: number, ins: string): { text: string; caret: number } {
  const a = Math.max(0, Math.min(start, text.length))
  const b = Math.max(a, Math.min(end, text.length))
  const k = ins.indexOf(CARET)
  const clean = ins.split(CARET).join('')
  return { text: text.slice(0, a) + clean + text.slice(b), caret: a + (k >= 0 ? k : clean.length) }
}

export const KATEX_CDN_VERSION = '0.16.11'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Standalone page; needs network to fetch the KaTeX stylesheet and fonts from the CDN. */
export function buildStandaloneHtml(renderedHtml: string, title: string, display: boolean): string {
  // ponytail: stylesheet is linked from a CDN, add bundled CSS + base64 fonts when offline files are needed
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@${KATEX_CDN_VERSION}/dist/katex.min.css">
<style>body{margin:0;padding:2rem;font-family:system-ui,sans-serif;font-size:${display ? '1.5' : '1.2'}rem}</style>
</head><body>
${renderedHtml}
</body></html>
`
}
