// Property transfer fee estimate. Indonesian rules: BPHTB (buyer, regional tax, max 5% under UU No. 1 Tahun 2022),
// PPh final on seller (PP No. 34 Tahun 2017, 2.5%). Rates come from src/data, not here. Estimate only.
export interface PropertyInput {
  price: number
  njop: number
  /** NPOPTKP: tax-free threshold set by the region. Default 0 means no reduction; enter the local figure. */
  npoptkp: number
  bphtbPct: number
  pphPct: number
  notary: number
}

export type PropertyResult =
  | { ok: false; error: 'price' | 'njop' | 'pct' | 'npoptkp' }
  | { ok: true; basis: number; bphtb: number; pph: number; notary: number; buyerTax: number; sellerTax: number; total: number }

export function estimateProperty(i: PropertyInput, maxBphtbPct = 5): PropertyResult {
  if (!Number.isFinite(i.price) || i.price <= 0) return { ok: false, error: 'price' }
  if (!Number.isFinite(i.njop) || i.njop < 0) return { ok: false, error: 'njop' }
  if (!Number.isFinite(i.npoptkp) || i.npoptkp < 0) return { ok: false, error: 'npoptkp' }
  if (!Number.isFinite(i.bphtbPct) || i.bphtbPct < 0 || i.bphtbPct > maxBphtbPct) return { ok: false, error: 'pct' }
  if (!Number.isFinite(i.pphPct) || i.pphPct < 0 || i.pphPct > 100) return { ok: false, error: 'pct' }
  if (!Number.isFinite(i.notary) || i.notary < 0) return { ok: false, error: 'price' }
  // ponytail: basis = higher of transaction value and NJOP. Confirm the basis rule for your case before filing.
  const basis = Math.max(i.price, i.njop)
  const bphtb = Math.round(Math.max(0, basis - i.npoptkp) * i.bphtbPct / 100)
  const pph = Math.round(basis * i.pphPct / 100)
  const notary = Math.round(i.notary)
  return { ok: true, basis, bphtb, pph, notary, buyerTax: bphtb, sellerTax: pph, total: bphtb + pph + notary }
}
