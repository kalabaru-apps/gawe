export interface ParsedSeq {
  header: string
  seq: string
  /** true when input used U and no T: seq is stored with T so one set of tools works. */
  wasRna: boolean
  error: string | null
}

const IUPAC = 'ACGTRYSWKMBDHVN'

export function parseSequence(raw: string): ParsedSeq {
  let header = ''
  const body: string[] = []
  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith('>')) { if (!header) header = line.slice(1).trim(); continue }
    body.push(line)
  }
  const cleaned = body.join('').replace(/[\s\d]/g, '').toUpperCase()
  const hasU = cleaned.includes('U'), hasT = cleaned.includes('T')
  if (hasU && hasT) return { header, seq: '', wasRna: false, error: 'Both T and U found. A sequence is either DNA (T) or RNA (U), not both.' }
  const seq = hasU ? cleaned.replace(/U/g, 'T') : cleaned
  for (let i = 0; i < seq.length; i++) {
    if (!IUPAC.includes(seq[i])) {
      return { header, seq: '', wasRna: hasU, error: `Letter "${cleaned[i]}" at position ${i + 1} is not a DNA/RNA code. Allowed: A C G T (or U) and the ambiguity codes R Y S W K M B D H V N.` }
    }
  }
  return { header, seq, wasRna: hasU, error: null }
}

const COMP: Record<string, string> = { A: 'T', T: 'A', C: 'G', G: 'C', R: 'Y', Y: 'R', S: 'S', W: 'W', K: 'M', M: 'K', B: 'V', V: 'B', D: 'H', H: 'D', N: 'N' }

export const complement = (s: string) => s.split('').map((c) => COMP[c] ?? 'N').join('')
export const reverse = (s: string) => s.split('').reverse().join('')
export const reverseComplement = (s: string) => reverse(complement(s))
export const transcribe = (s: string) => s.replace(/T/g, 'U')

export function baseCounts(s: string): Record<string, number> {
  const c: Record<string, number> = { A: 0, C: 0, G: 0, T: 0, other: 0 }
  for (const ch of s) { if (ch in c && ch !== 'other') c[ch]++; else c.other++ }
  return c
}

/** GC% over unambiguous bases A, C, G, T. Returns null when there are none. */
export function gcPercent(s: string): number | null {
  const c = baseCounts(s)
  const n = c.A + c.C + c.G + c.T
  return n ? ((c.G + c.C) / n) * 100 : null
}

export function meltingTemp(s: string): { tm: number; method: string } | null {
  const c = baseCounts(s)
  const n = c.A + c.C + c.G + c.T
  if (n === 0) return null
  if (n < 14) return { tm: 2 * (c.A + c.T) + 4 * (c.G + c.C), method: 'Wallace rule 2(A+T) + 4(G+C), for primers shorter than 14 nt' }
  return { tm: 64.9 + (41 * (c.G + c.C - 16.4)) / n, method: 'Basic formula 64.9 + 41(G+C-16.4)/N, for 14 nt or longer (no salt correction)' }
}

// ---- genetic code ----
const BASES = 'TCAG'
const AA = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG'
export const CODON_TABLE: Record<string, string> = {}
for (let i = 0; i < 64; i++) CODON_TABLE[BASES[i >> 4] + BASES[(i >> 2) & 3] + BASES[i & 3]] = AA[i]

export const THREE: Record<string, string> = {
  A: 'Ala', R: 'Arg', N: 'Asn', D: 'Asp', C: 'Cys', E: 'Glu', Q: 'Gln', G: 'Gly', H: 'His', I: 'Ile',
  L: 'Leu', K: 'Lys', M: 'Met', F: 'Phe', P: 'Pro', S: 'Ser', T: 'Thr', W: 'Trp', Y: 'Tyr', V: 'Val', '*': 'Stop', X: 'Xaa',
}

export function translateCodon(c: string): string {
  return CODON_TABLE[c] ?? 'X'
}

/** Translate from offset (0..2) in whole codons. */
export function translate(s: string, offset = 0): string {
  let out = ''
  for (let i = offset; i + 3 <= s.length; i += 3) out += translateCodon(s.slice(i, i + 3))
  return out
}

export const FRAMES = ['+1', '+2', '+3', '-1', '-2', '-3'] as const
export type Frame = (typeof FRAMES)[number]

export function translateFrame(s: string, frame: Frame): string {
  const off = Number(frame[1]) - 1
  return translate(frame[0] === '+' ? s : reverseComplement(s), off)
}

export interface Orf { strand: '+' | '-'; frame: number; start: number; end: number; lengthNt: number; lengthAa: number; protein: string }

/** ATG..stop on both strands. start/end are 1-based inclusive positions on the forward sequence (end includes the stop codon). Open-ended ORFs without a stop are not listed. */
export function findOrfs(s: string, minAa = 30): Orf[] {
  const L = s.length
  const out: Orf[] = []
  for (const strand of ['+', '-'] as const) {
    const t = strand === '+' ? s : reverseComplement(s)
    for (let f = 0; f < 3; f++) {
      let i = f
      while (i + 3 <= t.length) {
        if (t.slice(i, i + 3) === 'ATG') {
          let j = i
          let prot = ''
          let found = false
          while (j + 3 <= t.length) {
            const aa = translateCodon(t.slice(j, j + 3))
            if (aa === '*') { found = true; break }
            prot += aa
            j += 3
          }
          if (found) {
            const endExcl = j + 3
            if (prot.length >= minAa) {
              out.push(strand === '+'
                ? { strand, frame: f + 1, start: i + 1, end: endExcl, lengthNt: endExcl - i, lengthAa: prot.length, protein: prot }
                : { strand, frame: f + 1, start: L - endExcl + 1, end: L - i, lengthNt: endExcl - i, lengthAa: prot.length, protein: prot })
            }
            i = endExcl
          } else break
        } else i += 3
      }
    }
  }
  return out.sort((a, b) => b.lengthNt - a.lengthNt)
}

// ---- restriction enzymes (cut = bases from site start to the top-strand cut) ----
export interface Enzyme { name: string; site: string; cut: number }
export const ENZYMES: Enzyme[] = [
  { name: 'EcoRI', site: 'GAATTC', cut: 1 }, { name: 'BamHI', site: 'GGATCC', cut: 1 },
  { name: 'HindIII', site: 'AAGCTT', cut: 1 }, { name: 'NotI', site: 'GCGGCCGC', cut: 2 },
  { name: 'XhoI', site: 'CTCGAG', cut: 1 }, { name: 'SmaI', site: 'CCCGGG', cut: 3 },
  { name: 'KpnI', site: 'GGTACC', cut: 5 }, { name: 'SacI', site: 'GAGCTC', cut: 5 },
  { name: 'PstI', site: 'CTGCAG', cut: 5 }, { name: 'NcoI', site: 'CCATGG', cut: 1 },
  { name: 'XbaI', site: 'TCTAGA', cut: 1 }, { name: 'SalI', site: 'GTCGAC', cut: 1 },
  { name: 'EcoRV', site: 'GATATC', cut: 3 },
]

export interface Cut { enzyme: string; site: number; cutAfter: number }

/** site = 0-based index of first base; cutAfter = number of bases to the left of the cut (the cut sits between base cutAfter and cutAfter+1, 1-based). */
export function findCuts(s: string, enz: Enzyme[]): Cut[] {
  const out: Cut[] = []
  for (const e of enz) {
    let i = s.indexOf(e.site)
    while (i !== -1) { out.push({ enzyme: e.name, site: i, cutAfter: i + e.cut }); i = s.indexOf(e.site, i + 1) }
  }
  return out.sort((a, b) => a.cutAfter - b.cutAfter)
}

export function fragments(length: number, cuts: Cut[]): { start: number; end: number; length: number }[] {
  const pos = [...new Set(cuts.map((c) => c.cutAfter).filter((p) => p > 0 && p < length))].sort((a, b) => a - b)
  const edges = [0, ...pos, length]
  const out = []
  for (let i = 0; i < edges.length - 1; i++) out.push({ start: edges[i] + 1, end: edges[i + 1], length: edges[i + 1] - edges[i] })
  return out
}

// ---- codon usage and protein ----
export function codonUsage(s: string, offset = 0): { codon: string; aa: string; count: number; fraction: number }[] {
  const counts: Record<string, number> = {}
  for (let i = offset; i + 3 <= s.length; i += 3) { const c = s.slice(i, i + 3); counts[c] = (counts[c] ?? 0) + 1 }
  const perAa: Record<string, number> = {}
  for (const c of Object.keys(counts)) { const a = translateCodon(c); perAa[a] = (perAa[a] ?? 0) + counts[c] }
  return Object.keys(counts).map((c) => ({ codon: c, aa: translateCodon(c), count: counts[c], fraction: counts[c] / perAa[translateCodon(c)] }))
    .sort((a, b) => (a.aa === b.aa ? a.codon.localeCompare(b.codon) : a.aa.localeCompare(b.aa)))
}

// average residue masses (Da)
const RES: Record<string, number> = {
  A: 71.0788, R: 156.1875, N: 114.1038, D: 115.0886, C: 103.1388, E: 129.1155, Q: 128.1307, G: 57.0519, H: 137.1411, I: 113.1594,
  L: 113.1594, K: 128.1741, M: 131.1926, F: 147.1766, P: 97.1167, S: 87.0782, T: 101.1051, W: 186.2132, Y: 163.1760, V: 99.1326,
}
const WATER = 18.01524

export function proteinMass(p: string): { mass: number; unknown: number } {
  let m = WATER, unknown = 0
  for (const a of p) { if (a === '*') continue; if (RES[a]) m += RES[a]; else unknown++ }
  return { mass: m, unknown }
}

export function toFasta(header: string, seq: string, width = 60): string {
  const lines: string[] = [`>${header || 'sequence'}`]
  for (let i = 0; i < seq.length; i += width) lines.push(seq.slice(i, i + width))
  return lines.join('\n') + '\n'
}

export const SAMPLES = [
  {
    id: 'gfp', label: 'GFP-like fragment (example)',
    text: '>example GFP-like coding fragment, illustrative only\nATGAGTAAAGGAGAAGAACTTTTCACTGGAGTTGTCCCAATTCTTGTTGAATTAGATGGTGATGTTAATGGGCACAAATTTTCTGTCAGTGGAGAGGGTGAAGGTGATGCAACATACGGAAAACTTACCCTTAAATTTATTTGCACTACTGGAAAACTACCTGTTCCATGGCCAACACTTGTCACTACTTTCTCTTATGGTGTTCAATGCTTTTCAAGATACCCAGATCATATGAAACAGCATGACTTTTTCAAGAGTGCCATGCCCGAAGGTTATGTACAGGAAAGAACTATATTTTTCAAAGATGACGGGAACTACAAGACACGTGCTGAAGTCAAGTTTGAAGGTGATACCCTTGTTAATAGAATCGAGTTAAAAGGTATTGATTTTAAAGAAGATGGAAACATTCTTGGACACAAATTGGAATAC',
  },
  {
    id: 'insulin', label: 'Insulin A chain gene (example)',
    text: '>example back-translated insulin A chain, illustrative only\nATGGGCATTGTGGAACAGTGCTGCACCAGCATTTGCAGCCTGTATCAGCTGGAAAACTATTGCAACTAA',
  },
  { id: 'short', label: 'Short with EcoRI site (example)', text: '>example\nAAGAATTCAATGGCCTGAGGATCCTT' },
]
