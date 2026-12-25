// Port reference search. Pure; no DOM, no network. The table itself lives in src/data/ports.ts.

export interface PortEntry {
  port: number
  proto: 'tcp' | 'udp' | 'tcp/udp'
  service: string
  en: string
  id: string
  /** Widely used default, not a registered IANA name. */
  common?: boolean
}

/** Numeric query matches the port exactly; anything else matches service name, proto or description. */
export function searchPorts(entries: PortEntry[], query: string): PortEntry[] {
  const q = query.trim().toLowerCase()
  const sorted = [...entries].sort((a, b) => a.port - b.port || a.proto.localeCompare(b.proto))
  if (q === '') return sorted
  if (/^\d+$/.test(q)) return sorted.filter((e) => e.port === Number(q))
  return sorted.filter((e) =>
    [e.service, e.proto, e.en, e.id].some((s) => s.toLowerCase().includes(q)),
  )
}
