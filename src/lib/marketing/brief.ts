// Campaign brief model, validators and serialisers. Pure.

export type Lang = 'en' | 'id'
export interface Dated { item: string; date: string }
export interface Channel { channel: string; percent: number }
export interface Kpi { kpi: string; target: string }

export interface Brief {
  title: string
  background: string
  objective: string
  audience: string
  message: string
  tone: string
  channels: Channel[]
  budget: number
  deliverables: Dated[]
  kpis: Kpi[]
  timeline: Dated[]
  approvals: string
  risks: string
  dos: string
  donts: string
}

export const emptyBrief = (): Brief => ({
  title: '', background: '', objective: '', audience: '', message: '', tone: '',
  channels: [], budget: 0, deliverables: [], kpis: [], timeline: [], approvals: '', risks: '', dos: '', donts: '',
})

export const LABELS: Record<Lang, Record<string, string>> = {
  en: { brief: 'Campaign brief', background: 'Background', objective: 'Objective (SMART)', audience: 'Target audience', message: 'Key message', tone: 'Tone of voice', channels: 'Channels and budget split', budget: 'Total budget', deliverables: 'Deliverables', kpis: 'KPIs and targets', timeline: 'Timeline', approvals: 'Approvals', risks: 'Risks', dos: "Do", donts: "Don't", channel: 'Channel', share: 'Share', amount: 'Amount', item: 'Item', date: 'Date', kpi: 'KPI', target: 'Target' },
  id: { brief: 'Brief kampanye', background: 'Latar belakang', objective: 'Tujuan (SMART)', audience: 'Target audiens', message: 'Pesan utama', tone: 'Gaya bahasa', channels: 'Kanal dan pembagian anggaran', budget: 'Total anggaran', deliverables: 'Deliverables', kpis: 'KPI dan target', timeline: 'Linimasa', approvals: 'Persetujuan', risks: 'Risiko', dos: 'Lakukan', donts: 'Hindari', channel: 'Kanal', share: 'Porsi', amount: 'Jumlah', item: 'Butir', date: 'Tanggal', kpi: 'KPI', target: 'Target' },
}

export function formatMoney(n: number, lang: Lang): string {
  const s = Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'id' ? '.' : ',')
  return lang === 'id' ? `Rp ${s}` : s
}

export const channelTotal = (b: Brief) => b.channels.reduce((s, c) => s + (Number(c.percent) || 0), 0)

export interface Issue { field: string; code: 'title' | 'objective' | 'audience' | 'percent' | 'date-order' }
export function validate(b: Brief): Issue[] {
  const out: Issue[] = []
  if (!b.title.trim()) out.push({ field: 'title', code: 'title' })
  if (!b.objective.trim()) out.push({ field: 'objective', code: 'objective' })
  if (!b.audience.trim()) out.push({ field: 'audience', code: 'audience' })
  if (b.channels.length && Math.abs(channelTotal(b) - 100) > 1e-9) out.push({ field: 'channels', code: 'percent' })
  const dates = b.timeline.map((t) => t.date).filter(Boolean)
  if (dates.some((d, i) => i > 0 && d < dates[i - 1])) out.push({ field: 'timeline', code: 'date-order' })
  return out
}

const lines = (s: string) => s.split(/\r?\n/).map((x) => x.replace(/^\s*[-*]\s*/, '').trim()).filter(Boolean)

export function toMarkdown(b: Brief, lang: Lang): string {
  const L = LABELS[lang]
  const o: string[] = [`# ${b.title.trim() || L.brief}`, '']
  const sec = (h: string, body: string) => body.trim() && o.push(`## ${h}`, '', body.trim(), '')
  sec(L.background, b.background)
  sec(L.objective, b.objective)
  sec(L.audience, b.audience)
  sec(L.message, b.message)
  sec(L.tone, b.tone)
  if (b.channels.length) {
    o.push(`## ${L.channels}`, '', `${L.budget}: ${formatMoney(b.budget, lang)}`, '', `| ${L.channel} | ${L.share} | ${L.amount} |`, '| --- | ---: | ---: |')
    for (const c of b.channels) o.push(`| ${c.channel} | ${c.percent}% | ${formatMoney((b.budget * c.percent) / 100, lang)} |`)
    o.push('')
  }
  if (b.deliverables.length) o.push(`## ${L.deliverables}`, '', ...b.deliverables.map((d) => `- ${d.item}${d.date ? ` (${d.date})` : ''}`), '')
  if (b.kpis.length) o.push(`## ${L.kpis}`, '', ...b.kpis.map((k) => `- ${k.kpi}: ${k.target}`), '')
  if (b.timeline.length) o.push(`## ${L.timeline}`, '', ...b.timeline.map((t) => `- ${t.date}: ${t.item}`), '')
  sec(L.approvals, b.approvals)
  sec(L.risks, b.risks)
  if (lines(b.dos).length) o.push(`## ${L.dos}`, '', ...lines(b.dos).map((x) => `- ${x}`), '')
  if (lines(b.donts).length) o.push(`## ${L.donts}`, '', ...lines(b.donts).map((x) => `- ${x}`), '')
  return o.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}

export function toText(b: Brief, lang: Lang): string {
  return toMarkdown(b, lang)
    .replace(/^# (.*)$/gm, (_, t: string) => `${t.toUpperCase()}\n${'='.repeat(t.length)}`)
    .replace(/^## (.*)$/gm, (_, t: string) => `${t}\n${'-'.repeat(t.length)}`)
    .replace(/^\|[ :|-]+\|$/gm, '')
    .replace(/^\| (.*) \|$/gm, (_, r: string) => r.split(' | ').join('  |  '))
    .replace(/\n{3,}/g, '\n\n')
}

export type PresetId = 'launch' | 'event' | 'awareness' | 'promo'
export const PRESET_IDS: PresetId[] = ['launch', 'event', 'awareness', 'promo']

export function preset(id: PresetId, lang: Lang): Brief {
  const en = lang === 'en'
  const ch = (a: [string, number][]) => a.map(([channel, percent]) => ({ channel, percent }))
  const b = emptyBrief()
  if (id === 'launch') {
    return { ...b, title: en ? 'Product launch' : 'Peluncuran produk', background: en ? 'A new product is ready to go to market and few people know it exists.' : 'Produk baru siap dipasarkan dan masih sedikit orang yang mengenalnya.', objective: en ? 'Reach 200,000 people and get 500 first orders within 4 weeks of launch.' : 'Menjangkau 200.000 orang dan mendapat 500 pesanan pertama dalam 4 minggu sejak peluncuran.', audience: en ? 'Adults 22-40 in major cities who already buy similar products online.' : 'Dewasa usia 22-40 di kota besar yang sudah rutin membeli produk sejenis secara daring.', message: en ? 'The new product solves one clear problem better than the usual choice.' : 'Produk baru menyelesaikan satu masalah nyata dengan lebih baik daripada pilihan yang biasa.', tone: en ? 'Confident, friendly, concrete.' : 'Percaya diri, ramah, konkret.', channels: ch([['Instagram', 40], ['TikTok', 30], ['Marketplace ads', 20], ['Email/WhatsApp', 10]]), kpis: [{ kpi: en ? 'Reach' : 'Jangkauan', target: '200.000' }, { kpi: en ? 'First orders' : 'Pesanan pertama', target: '500' }], risks: en ? 'Stock runs out; delivery delays; weak first reviews.' : 'Stok habis; keterlambatan pengiriman; ulasan awal kurang baik.', dos: en ? 'Show the product in use\nAnswer comments within a day' : 'Tampilkan produk saat dipakai\nBalas komentar maksimal sehari', donts: en ? 'Make claims you cannot prove' : 'Membuat klaim yang tidak bisa dibuktikan' }
  }
  if (id === 'event') {
    return { ...b, title: en ? 'Event promotion' : 'Promosi acara', background: en ? 'An event is scheduled and tickets or registrations need to fill.' : 'Acara sudah dijadwalkan dan tiket atau pendaftaran perlu terisi.', objective: en ? 'Fill 300 seats by the day before the event.' : 'Mengisi 300 kursi paling lambat sehari sebelum acara.', audience: en ? 'Past attendees, local communities and followers within reach of the venue.' : 'Peserta sebelumnya, komunitas lokal, dan pengikut yang dekat dengan lokasi.', message: en ? 'What attendees will learn or enjoy, when, where, and how to join.' : 'Apa yang didapat peserta, kapan, di mana, dan cara bergabung.', tone: en ? 'Inviting and clear about date and place.' : 'Mengundang dan jelas soal tanggal dan tempat.', channels: ch([['Instagram', 35], ['WhatsApp groups', 25], ['Email', 20], ['Community partners', 20]]), kpis: [{ kpi: en ? 'Registrations' : 'Pendaftar', target: '300' }], risks: en ? 'Clash with another event; weather; low early registrations.' : 'Bentrok dengan acara lain; cuaca; pendaftar awal sedikit.', dos: en ? 'Repeat date, time and place in every post' : 'Ulangi tanggal, jam, dan tempat di setiap unggahan', donts: en ? 'Leave out the registration link' : 'Lupa mencantumkan tautan pendaftaran' }
  }
  if (id === 'awareness') {
    return { ...b, title: en ? 'Brand awareness' : 'Kesadaran merek', background: en ? 'The brand is known to few people in its target market.' : 'Merek masih sedikit dikenal di pasar sasarannya.', objective: en ? 'Raise branded search and followers by 30 percent in 3 months.' : 'Menaikkan pencarian nama merek dan pengikut sebesar 30 persen dalam 3 bulan.', audience: en ? 'People who fit the ideal customer profile but have not heard of the brand.' : 'Orang yang sesuai profil pelanggan ideal tetapi belum pernah mendengar merek ini.', message: en ? 'One memorable idea the brand stands for.' : 'Satu gagasan yang mudah diingat tentang apa yang diperjuangkan merek.', tone: en ? 'Consistent with brand voice.' : 'Konsisten dengan gaya bahasa merek.', channels: ch([['Video platforms', 40], ['Social ads', 30], ['Creators', 20], ['PR', 10]]), kpis: [{ kpi: en ? 'Follower growth' : 'Pertumbuhan pengikut', target: '+30%' }, { kpi: en ? 'Branded search' : 'Pencarian nama merek', target: '+30%' }], risks: en ? 'Message too vague; results take longer than 3 months.' : 'Pesan terlalu kabur; hasil butuh lebih dari 3 bulan.', dos: en ? 'Repeat one idea in many formats' : 'Ulangi satu gagasan dalam banyak format', donts: en ? 'Change the message every week' : 'Mengganti pesan setiap minggu' }
  }
  return { ...b, title: en ? 'Discount promo for a small business' : 'Promo diskon untuk UMKM', background: en ? 'Sales are slow and a limited-time discount can bring customers back.' : 'Penjualan sedang lesu dan diskon terbatas bisa menarik pelanggan kembali.', objective: en ? 'Raise sales by 25 percent during a 7-day promo without selling below cost.' : 'Menaikkan penjualan 25 persen selama promo 7 hari tanpa menjual di bawah modal.', audience: en ? 'Existing customers and people in the same neighbourhood or city.' : 'Pelanggan lama dan warga di sekitar lokasi atau kota yang sama.', message: en ? 'Discount, end date, how to order.' : 'Besar diskon, tanggal berakhir, dan cara memesan.', tone: en ? 'Warm and direct.' : 'Hangat dan langsung.', channels: ch([['WhatsApp', 40], ['Instagram', 30], ['Marketplace', 20], ['Printed flyers', 10]]), kpis: [{ kpi: en ? 'Orders' : 'Jumlah pesanan', target: '+25%' }], risks: en ? 'Margin too thin; promo ends and sales drop.' : 'Margin terlalu tipis; penjualan turun setelah promo selesai.', dos: en ? 'State the end date' : 'Cantumkan tanggal berakhir', donts: en ? 'Run the promo without checking margin' : 'Menjalankan promo tanpa menghitung margin' }
}
