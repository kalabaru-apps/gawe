/** Periodic table data. Values: IUPAC standard atomic weights (abridged), Pauling electronegativity, CRC-style melting/boiling points. null = not known or not meaningful. */

export type Category =
  | 'alkali' | 'alkaline' | 'transition' | 'post-transition' | 'metalloid'
  | 'nonmetal' | 'halogen' | 'noble' | 'lanthanide' | 'actinide' | 'unknown'
export type State = 'solid' | 'liquid' | 'gas' | 'n/a'

export interface Element {
  z: number
  symbol: string
  name: string
  mass: number
  /** true when mass is the mass number of the longest-lived isotope (no standard atomic weight). */
  massApprox: boolean
  group: number | null
  period: number
  block: 's' | 'p' | 'd' | 'f'
  category: Category
  /** 1-based grid row (1..7 main, 9 and 10 for f-block rows) and column (1..18). */
  row: number
  col: number
  en: number | null
  mp: number | null
  bp: number | null
  /** g/cm3 for solids and liquids, g/L for gases at 0 C and 1 atm. */
  density: number | null
  state: State
  config: string
}

// symbol|name|mass|electronegativity|melting K|boiling K|density
const RAW = `H|Hydrogen|1.008|2.20|13.99|20.271|0.08988
He|Helium|4.0026||| 4.222|0.1786
Li|Lithium|6.94|0.98|453.65|1603|0.534
Be|Beryllium|9.0122|1.57|1560|2742|1.85
B|Boron|10.81|2.04|2349|4200|2.34
C|Carbon|12.011|2.55|||2.27
N|Nitrogen|14.007|3.04|63.15|77.36|1.2506
O|Oxygen|15.999|3.44|54.36|90.20|1.429
F|Fluorine|18.998|3.98|53.53|85.03|1.696
Ne|Neon|20.180||24.56|27.07|0.9002
Na|Sodium|22.990|0.93|370.87|1156|0.968
Mg|Magnesium|24.305|1.31|923|1363|1.738
Al|Aluminium|26.982|1.61|933.47|2792|2.70
Si|Silicon|28.085|1.90|1687|3538|2.33
P|Phosphorus|30.974|2.19|317.3|553.7|1.82
S|Sulfur|32.06|2.58|388.36|717.87|2.07
Cl|Chlorine|35.45|3.16|171.6|239.11|3.214
Ar|Argon|39.948||83.80|87.30|1.784
K|Potassium|39.098|0.82|336.53|1032|0.862
Ca|Calcium|40.078|1.00|1115|1757|1.55
Sc|Scandium|44.956|1.36|1814|3109|2.985
Ti|Titanium|47.867|1.54|1941|3560|4.506
V|Vanadium|50.942|1.63|2183|3680|6.0
Cr|Chromium|51.996|1.66|2180|2944|7.15
Mn|Manganese|54.938|1.55|1519|2334|7.21
Fe|Iron|55.845|1.83|1811|3134|7.874
Co|Cobalt|58.933|1.88|1768|3200|8.90
Ni|Nickel|58.693|1.91|1728|3003|8.908
Cu|Copper|63.546|1.90|1357.77|2835|8.96
Zn|Zinc|65.38|1.65|692.68|1180|7.14
Ga|Gallium|69.723|1.81|302.91|2477|5.91
Ge|Germanium|72.630|2.01|1211.4|3106|5.323
As|Arsenic|74.922|2.18|||5.73
Se|Selenium|78.971|2.55|494|958|4.81
Br|Bromine|79.904|2.96|265.8|332.0|3.122
Kr|Krypton|83.798|3.00|115.79|119.93|3.749
Rb|Rubidium|85.468|0.82|312.46|961|1.532
Sr|Strontium|87.62|0.95|1050|1655|2.64
Y|Yttrium|88.906|1.22|1799|3609|4.47
Zr|Zirconium|91.224|1.33|2128|4682|6.52
Nb|Niobium|92.906|1.6|2750|5017|8.57
Mo|Molybdenum|95.95|2.16|2896|4912|10.28
Tc|Technetium|98|1.9|2430|4538|11
Ru|Ruthenium|101.07|2.2|2607|4423|12.45
Rh|Rhodium|102.91|2.28|2237|3968|12.41
Pd|Palladium|106.42|2.20|1828.05|3236|12.02
Ag|Silver|107.87|1.93|1234.93|2435|10.49
Cd|Cadmium|112.41|1.69|594.22|1040|8.65
In|Indium|114.82|1.78|429.75|2345|7.31
Sn|Tin|118.71|1.96|505.08|2875|7.265
Sb|Antimony|121.76|2.05|903.78|1860|6.68
Te|Tellurium|127.60|2.1|722.66|1261|6.24
I|Iodine|126.90|2.66|386.85|457.4|4.93
Xe|Xenon|131.29|2.6|161.4|165.05|5.894
Cs|Caesium|132.91|0.79|301.59|944|1.873
Ba|Barium|137.33|0.89|1000|2170|3.51
La|Lanthanum|138.91|1.10|1193|3737|6.15
Ce|Cerium|140.12|1.12|1068|3716|6.77
Pr|Praseodymium|140.91|1.13|1208|3793|6.77
Nd|Neodymium|144.24|1.14|1297|3347|7.01
Pm|Promethium|145|1.13|1315|3273|7.26
Sm|Samarium|150.36|1.17|1345|2067|7.52
Eu|Europium|151.96|1.2|1099|1802|5.24
Gd|Gadolinium|157.25|1.2|1585|3546|7.90
Tb|Terbium|158.93|1.1|1629|3503|8.23
Dy|Dysprosium|162.50|1.22|1680|2840|8.55
Ho|Holmium|164.93|1.23|1734|2993|8.80
Er|Erbium|167.26|1.24|1802|3141|9.07
Tm|Thulium|168.93|1.25|1818|2223|9.32
Yb|Ytterbium|173.05|1.1|1097|1469|6.90
Lu|Lutetium|174.97|1.27|1925|3675|9.84
Hf|Hafnium|178.49|1.3|2506|4876|13.31
Ta|Tantalum|180.95|1.5|3290|5731|16.69
W|Tungsten|183.84|2.36|3695|5828|19.25
Re|Rhenium|186.21|1.9|3459|5869|21.02
Os|Osmium|190.23|2.2|3306|5285|22.59
Ir|Iridium|192.22|2.20|2719|4701|22.56
Pt|Platinum|195.08|2.28|2041.4|4098|21.45
Au|Gold|196.97|2.54|1337.33|3129|19.30
Hg|Mercury|200.59|2.00|234.32|629.88|13.534
Tl|Thallium|204.38|1.62|577|1746|11.85
Pb|Lead|207.2|1.87|600.61|2022|11.34
Bi|Bismuth|208.98|2.02|544.7|1837|9.78
Po|Polonium|209|2.0|527|1235|9.20
At|Astatine|210|2.2|575||
Rn|Radon|222|2.2|202|211.3|9.73
Fr|Francium|223||||
Ra|Radium|226|0.9|973|2010|5.5
Ac|Actinium|227|1.1|1323|3471|10.07
Th|Thorium|232.04|1.3|2115|5061|11.72
Pa|Protactinium|231.04|1.5|1841||15.37
U|Uranium|238.03|1.38|1405.3|4404|19.1
Np|Neptunium|237|1.36|917|4273|20.45
Pu|Plutonium|244|1.28|912.5|3501|19.85
Am|Americium|243||1449|2880|12
Cm|Curium|247||1613|3383|13.51
Bk|Berkelium|247||1259||14.78
Cf|Californium|251||1173||15.1
Es|Einsteinium|252||1133||8.84
Fm|Fermium|257||||
Md|Mendelevium|258||||
No|Nobelium|259||||
Lr|Lawrencium|266||||
Rf|Rutherfordium|267||||
Db|Dubnium|268||||
Sg|Seaborgium|269||||
Bh|Bohrium|270||||
Hs|Hassium|277||||
Mt|Meitnerium|278||||
Ds|Darmstadtium|281||||
Rg|Roentgenium|282||||
Cn|Copernicium|285||||
Nh|Nihonium|286||||
Fl|Flerovium|289||||
Mc|Moscovium|290||||
Lv|Livermorium|293||||
Ts|Tennessine|294||||
Og|Oganesson|294||||`

// ---- electron configuration (Aufbau + known exceptions) ----
const ORDER = ['1s', '2s', '2p', '3s', '3p', '4s', '3d', '4p', '5s', '4d', '5p', '6s', '4f', '5d', '6p', '7s', '5f', '6d', '7p']
const CAP: Record<string, number> = { s: 2, p: 6, d: 10, f: 14 }
const NOBLE_Z = [2, 10, 18, 36, 54, 86]
const NOBLE_SYM: Record<number, string> = { 2: 'He', 10: 'Ne', 18: 'Ar', 36: 'Kr', 54: 'Xe', 86: 'Rn' }

// full subshell overrides on top of the Aufbau result
const EXCEPTIONS: Record<string, Record<string, number>> = {
  Cr: { '4s': 1, '3d': 5 }, Cu: { '4s': 1, '3d': 10 },
  Nb: { '5s': 1, '4d': 4 }, Mo: { '5s': 1, '4d': 5 }, Ru: { '5s': 1, '4d': 7 },
  Rh: { '5s': 1, '4d': 8 }, Pd: { '5s': 0, '4d': 10 }, Ag: { '5s': 1, '4d': 10 },
  La: { '4f': 0, '5d': 1 }, Ce: { '4f': 1, '5d': 1 }, Gd: { '4f': 7, '5d': 1 },
  Pt: { '6s': 1, '5d': 9 }, Au: { '6s': 1, '5d': 10 },
  Ac: { '5f': 0, '6d': 1 }, Th: { '5f': 0, '6d': 2 }, Pa: { '5f': 2, '6d': 1 },
  U: { '5f': 3, '6d': 1 }, Np: { '5f': 4, '6d': 1 }, Cm: { '5f': 7, '6d': 1 },
}

function aufbau(z: number): Record<string, number> {
  const out: Record<string, number> = {}
  let left = z
  for (const sub of ORDER) {
    if (left <= 0) break
    const take = Math.min(left, CAP[sub[1]])
    out[sub] = take
    left -= take
  }
  return out
}

function subOrder(a: string, b: string): number {
  const na = +a[0], nb = +b[0]
  return na !== nb ? na - nb : 'spdf'.indexOf(a[1]) - 'spdf'.indexOf(b[1])
}

export function electronConfig(z: number, symbol: string): string {
  const cfg = aufbau(z)
  const ex = EXCEPTIONS[symbol]
  if (ex) for (const k of Object.keys(ex)) cfg[k] = ex[k]
  let core = ''
  let coreCfg: Record<string, number> = {}
  for (const nz of NOBLE_Z) if (nz < z) { core = NOBLE_SYM[nz]; coreCfg = aufbau(nz) }
  const parts = Object.keys(cfg)
    .filter((k) => cfg[k] > 0 && (coreCfg[k] ?? 0) !== cfg[k])
    .sort(subOrder)
    .map((k) => k + cfg[k])
  return (core ? `[${core}] ` : '') + parts.join(' ')
}

// ---- classification and layout ----
function placeOf(z: number): { row: number; col: number; period: number } {
  if (z === 1) return { row: 1, col: 1, period: 1 }
  if (z === 2) return { row: 1, col: 18, period: 1 }
  if (z <= 4) return { row: 2, col: z - 2, period: 2 }
  if (z <= 10) return { row: 2, col: z + 8, period: 2 }
  if (z <= 12) return { row: 3, col: z - 10, period: 3 }
  if (z <= 18) return { row: 3, col: z, period: 3 }
  if (z <= 36) return { row: 4, col: z - 18, period: 4 }
  if (z <= 54) return { row: 5, col: z - 36, period: 5 }
  if (z <= 56) return { row: 6, col: z - 54, period: 6 }
  if (z <= 71) return { row: 9, col: z - 54, period: 6 }
  if (z <= 86) return { row: 6, col: z - 68, period: 6 }
  if (z <= 88) return { row: 7, col: z - 86, period: 7 }
  if (z <= 103) return { row: 10, col: z - 86, period: 7 }
  return { row: 7, col: z - 100, period: 7 }
}

const METALLOID = new Set([5, 14, 32, 33, 51, 52])
const NONMETAL = new Set([1, 6, 7, 8, 15, 16, 34])
const POST = new Set([13, 31, 49, 50, 81, 82, 83, 84])
const HALOGEN = new Set([9, 17, 35, 53, 85])
const GAS = new Set([1, 2, 7, 8, 9, 10, 17, 18, 36, 54, 86])

function categoryOf(z: number, col: number): Category {
  if (z >= 57 && z <= 71) return 'lanthanide'
  if (z >= 89 && z <= 103) return 'actinide'
  if (z >= 109) return 'unknown'
  if (METALLOID.has(z)) return 'metalloid'
  if (NONMETAL.has(z)) return 'nonmetal'
  if (POST.has(z)) return 'post-transition'
  if (HALOGEN.has(z)) return 'halogen'
  if (col === 18) return 'noble'
  if (col === 1) return 'alkali'
  if (col === 2) return 'alkaline'
  return 'transition'
}

function blockOf(z: number, col: number): Element['block'] {
  if ((z >= 57 && z <= 71) || (z >= 89 && z <= 103)) return 'f'
  if (z === 2 || col <= 2) return 's'
  if (col >= 13) return 'p'
  return 'd'
}

function stateOf(z: number): State {
  if (z >= 104) return 'n/a'
  if (GAS.has(z)) return 'gas'
  if (z === 35 || z === 80) return 'liquid'
  return 'solid'
}

const num = (s: string): number | null => (s.trim() === '' ? null : Number(s))

export const ELEMENTS: Element[] = RAW.split('\n').map((line, i) => {
  const [symbol, name, mass, en, mp, bp, dens] = line.split('|')
  const z = i + 1
  const { row, col, period } = placeOf(z)
  const f = (z >= 57 && z <= 71) || (z >= 89 && z <= 103)
  return {
    z, symbol, name, mass: Number(mass),
    massApprox: z === 43 || z === 61 || (z >= 84 && z <= 89) || z >= 93,
    group: f ? null : col,
    period,
    block: blockOf(z, col),
    category: categoryOf(z, col),
    row, col,
    en: num(en), mp: num(mp), bp: num(bp), density: num(dens),
    state: stateOf(z),
    config: electronConfig(z, symbol),
  }
})

export const BY_SYMBOL: Record<string, Element> = Object.fromEntries(ELEMENTS.map((e) => [e.symbol, e]))

export const CATEGORY_LABEL: Record<Category, string> = {
  alkali: 'Alkali metal', alkaline: 'Alkaline earth', transition: 'Transition metal',
  'post-transition': 'Post-transition metal', metalloid: 'Metalloid', nonmetal: 'Reactive nonmetal',
  halogen: 'Halogen', noble: 'Noble gas', lanthanide: 'Lanthanide', actinide: 'Actinide', unknown: 'Unknown properties',
}
export const CATEGORY_ABBR: Record<Category, string> = {
  alkali: 'AM', alkaline: 'AE', transition: 'TM', 'post-transition': 'PT', metalloid: 'MD',
  nonmetal: 'NM', halogen: 'HL', noble: 'NG', lanthanide: 'LN', actinide: 'AC', unknown: '??',
}
