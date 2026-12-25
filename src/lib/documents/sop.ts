// SOP and checklist model, numbering, serialisers and generic starter templates. Pure.

export type Lang = 'en' | 'id'
export type Step = { id: string; text: string; who: string; when: string; duration: string; warning: string; evidence: string; branch: string; children: Step[] }
export type Revision = { version: string; date: string; author: string; approver: string }
export type Sop = { title: string; purpose: string; scope: string; roles: string; steps: Step[]; revisions: Revision[] }
export type Flat = { no: string; depth: number; step: Step }

let counter = 0
export const sid = () => `s${(++counter).toString(36)}`

export function newStep(text = ''): Step {
  return { id: sid(), text, who: '', when: '', duration: '', warning: '', evidence: '', branch: '', children: [] }
}
export const emptySop = (): Sop => ({ title: '', purpose: '', scope: '', roles: '', steps: [newStep()], revisions: [{ version: '1.0', date: '', author: '', approver: '' }] })

/** Depth-first list with outline numbers 1, 1.1, 1.2, 2 ... */
export function flatten(steps: Step[], prefix = '', depth = 0): Flat[] {
  const out: Flat[] = []
  steps.forEach((s, i) => {
    const no = prefix ? `${prefix}.${i + 1}` : `${i + 1}`
    out.push({ no, depth, step: s })
    out.push(...flatten(s.children, no, depth + 1))
  })
  return out
}

export function progress(flat: Flat[], done: Record<string, boolean>): { done: number; total: number; pct: number } {
  const total = flat.length
  const d = flat.filter((f) => done[f.step.id]).length
  return { done: d, total, pct: total ? Math.round((d / total) * 100) : 0 }
}

export const LABELS = {
  en: { purpose: 'Purpose', scope: 'Scope', roles: 'Roles', procedure: 'Procedure', revisions: 'Version and approval', who: 'Who', when: 'When', duration: 'Duration', warning: 'Warning', evidence: 'Evidence required', branch: 'Decision', version: 'Version', date: 'Date', author: 'Author', approver: 'Approver', untitled: 'Untitled SOP' },
  id: { purpose: 'Tujuan', scope: 'Ruang lingkup', roles: 'Peran', procedure: 'Prosedur', revisions: 'Versi dan persetujuan', who: 'Pelaksana', when: 'Kapan', duration: 'Durasi', warning: 'Peringatan', evidence: 'Bukti yang diperlukan', branch: 'Keputusan', version: 'Versi', date: 'Tanggal', author: 'Penyusun', approver: 'Penyetuju', untitled: 'SOP tanpa judul' },
} as const

function meta(s: Step, L: (typeof LABELS)[Lang]): string[] {
  const m: string[] = []
  const line = [s.who && `${L.who}: ${s.who}`, s.when && `${L.when}: ${s.when}`, s.duration && `${L.duration}: ${s.duration}`].filter(Boolean).join(' | ')
  if (line) m.push(line)
  if (s.warning) m.push(`${L.warning}: ${s.warning}`)
  if (s.evidence) m.push(`${L.evidence}: ${s.evidence}`)
  if (s.branch) m.push(`${L.branch}: ${s.branch}`)
  return m
}

export function toMarkdown(d: Sop, lang: Lang): string {
  const L = LABELS[lang]
  const o: string[] = [`# ${d.title.trim() || L.untitled}`, '']
  const sec = (h: string, t: string) => { if (t.trim()) o.push(`## ${h}`, '', t.trim(), '') }
  sec(L.purpose, d.purpose)
  sec(L.scope, d.scope)
  const roles = d.roles.split('\n').map((r) => r.trim()).filter(Boolean)
  if (roles.length) o.push(`## ${L.roles}`, '', ...roles.map((r) => `- ${r}`), '')
  o.push(`## ${L.procedure}`, '')
  for (const f of flatten(d.steps)) {
    if (!f.step.text.trim() && !meta(f.step, L).length) continue
    const pad = '  '.repeat(f.depth)
    o.push(`${pad}- [ ] **${f.no}** ${f.step.text.trim()}`)
    for (const m of meta(f.step, L)) o.push(`${pad}  - ${m}`)
  }
  const revs = d.revisions.filter((r) => r.version || r.date || r.author || r.approver)
  if (revs.length) {
    o.push('', `## ${L.revisions}`, '', `| ${L.version} | ${L.date} | ${L.author} | ${L.approver} |`, '| --- | --- | --- | --- |')
    for (const r of revs) o.push(`| ${[r.version, r.date, r.author, r.approver].map((c) => c.replace(/\|/g, '/')).join(' | ')} |`)
  }
  return `${o.join('\n')}\n`
}

export function toText(d: Sop, lang: Lang): string {
  const L = LABELS[lang]
  const o: string[] = [(d.title.trim() || L.untitled).toUpperCase(), '']
  const sec = (h: string, t: string) => { if (t.trim()) o.push(`${h}:`, t.trim(), '') }
  sec(L.purpose, d.purpose)
  sec(L.scope, d.scope)
  sec(L.roles, d.roles)
  o.push(`${L.procedure}:`)
  for (const f of flatten(d.steps)) {
    if (!f.step.text.trim() && !meta(f.step, L).length) continue
    const pad = '   '.repeat(f.depth)
    o.push(`${pad}[ ] ${f.no} ${f.step.text.trim()}`)
    for (const m of meta(f.step, L)) o.push(`${pad}      ${m}`)
  }
  const revs = d.revisions.filter((r) => r.version || r.date || r.author || r.approver)
  if (revs.length) { o.push('', `${L.revisions}:`); for (const r of revs) o.push(`  ${r.version} | ${r.date} | ${r.author} | ${r.approver}`) }
  return `${o.join('\n')}\n`
}

/** Read a saved JSON file. Returns an error string instead of throwing. Unknown fields are dropped, ids are regenerated. */
export function fromJson(text: string): Sop | string {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return 'not-json' }
  if (!raw || typeof raw !== 'object') return 'not-sop'
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.steps)) return 'not-sop'
  const s = (v: unknown) => (typeof v === 'string' ? v : '')
  const step = (v: unknown, depth: number): Step => {
    const x = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
    return { id: sid(), text: s(x.text), who: s(x.who), when: s(x.when), duration: s(x.duration), warning: s(x.warning), evidence: s(x.evidence), branch: s(x.branch), children: Array.isArray(x.children) && depth < 4 ? x.children.map((c) => step(c, depth + 1)) : [] }
  }
  const revs = Array.isArray(r.revisions) ? r.revisions.map((v) => { const x = (v ?? {}) as Record<string, unknown>; return { version: s(x.version), date: s(x.date), author: s(x.author), approver: s(x.approver) } }) : []
  return { title: s(r.title), purpose: s(r.purpose), scope: s(r.scope), roles: s(r.roles), steps: r.steps.map((v) => step(v, 0)), revisions: revs.length ? revs : emptySop().revisions }
}

// ---- starter templates (original, generic wording) ----
type B = [string, string]
type TS = { t: B; w?: B; e?: B; x?: B; a?: B; d?: string; c?: TS[] }
const S = (t: B, o: Omit<TS, 't'> = {}): TS => ({ t, ...o })

type Tpl = { id: string; name: B; title: B; purpose: B; scope: B; roles: B; steps: TS[] }

export const TEMPLATES: Tpl[] = [
  {
    id: 'onboarding', name: ['Employee onboarding', 'Orientasi karyawan baru'], title: ['Employee onboarding', 'Orientasi karyawan baru'],
    purpose: ['Get a new employee productive and settled in the first weeks.', 'Membantu karyawan baru siap bekerja dan nyaman pada minggu-minggu pertama.'],
    scope: ['All new full-time and part-time staff.', 'Semua karyawan baru, penuh waktu maupun paruh waktu.'], roles: ['HR\nLine manager\nIT support\nBuddy', 'HRD\nAtasan langsung\nDukungan TI\nRekan pendamping'],
    steps: [
      S(['Before day one', 'Sebelum hari pertama'], { c: [S(['Send the welcome message and the first-day schedule', 'Kirim pesan sambutan dan jadwal hari pertama'], { w: ['HR', 'HRD'] }), S(['Prepare laptop, accounts and workspace', 'Siapkan laptop, akun, dan meja kerja'], { w: ['IT support', 'Dukungan TI'], e: ['Account list ticked', 'Daftar akun tercentang'] })] }),
      S(['Day one', 'Hari pertama'], { c: [S(['Welcome and office tour', 'Sambutan dan keliling kantor'], { w: ['Line manager', 'Atasan langsung'], d: '30 min' }), S(['Collect signed documents', 'Kumpulkan dokumen yang sudah ditandatangani'], { w: ['HR', 'HRD'], e: ['Signed copies filed', 'Salinan bertanda tangan diarsipkan'] }), S(['Introduce the buddy', 'Perkenalkan rekan pendamping'])] }),
      S(['First week', 'Minggu pertama'], { c: [S(['Review role goals and the 30-day plan', 'Tinjau tujuan peran dan rencana 30 hari'], { w: ['Line manager', 'Atasan langsung'] }), S(['Complete required safety and policy training', 'Selesaikan pelatihan wajib keselamatan dan kebijakan'], { a: ['Do not give system access beyond the role', 'Jangan beri akses sistem melebihi perannya'] })] }),
      S(['Check-in after 30 days', 'Tinjauan setelah 30 hari'], { w: ['Line manager', 'Atasan langsung'], x: ['If goals are off track, agree a support plan; otherwise confirm the next goals', 'Jika target belum tercapai, sepakati rencana dukungan; jika sudah, tetapkan target berikutnya'] }),
    ],
  },
  {
    id: 'office', name: ['Office opening and closing', 'Buka dan tutup kantor'], title: ['Office opening and closing checklist', 'Daftar periksa buka dan tutup kantor'],
    purpose: ['Open and close the office the same safe way every day.', 'Membuka dan menutup kantor dengan cara aman yang sama setiap hari.'],
    scope: ['Anyone holding keys or the alarm code.', 'Siapa pun yang memegang kunci atau kode alarm.'], roles: ['Opener\nCloser', 'Petugas buka\nPetugas tutup'],
    steps: [
      S(['Opening', 'Pembukaan'], { c: [S(['Check doors and windows for signs of forced entry', 'Periksa pintu dan jendela dari tanda dibobol'], { a: ['If anything looks wrong, do not enter; call the manager', 'Jika ada yang janggal, jangan masuk; hubungi atasan'] }), S(['Disarm the alarm and turn on lights', 'Matikan alarm dan nyalakan lampu']), S(['Power up shared equipment and check supplies', 'Nyalakan peralatan bersama dan periksa persediaan'])] }),
      S(['Closing', 'Penutupan'], { c: [S(['Tidy shared areas and empty bins', 'Rapikan area bersama dan kosongkan tempat sampah']), S(['Switch off equipment, lights and air conditioning', 'Matikan peralatan, lampu, dan pendingin ruangan']), S(['Lock windows and doors, arm the alarm', 'Kunci jendela dan pintu, aktifkan alarm'], { e: ['Alarm confirmation', 'Konfirmasi alarm aktif'] })] }),
    ],
  },
  {
    id: 'incident', name: ['Incident report', 'Laporan insiden'], title: ['Incident report procedure', 'Prosedur laporan insiden'],
    purpose: ['Record what happened, make things safe and learn from it.', 'Mencatat kejadian, mengamankan situasi, dan belajar darinya.'],
    scope: ['Safety, security and service incidents.', 'Insiden keselamatan, keamanan, dan layanan.'], roles: ['Reporter\nSupervisor\nIncident owner', 'Pelapor\nPenyelia\nPenanggung jawab insiden'],
    steps: [
      S(['Make the situation safe and get help if anyone is hurt', 'Amankan situasi dan minta bantuan jika ada yang terluka'], { a: ['People first, paperwork second', 'Keselamatan orang lebih dulu, dokumen kemudian'] }),
      S(['Notify the supervisor', 'Beri tahu penyelia'], { w: ['Reporter', 'Pelapor'], d: '15 min' }),
      S(['Write down facts: time, place, people involved, what was seen', 'Catat fakta: waktu, tempat, pihak terlibat, apa yang terlihat'], { e: ['Photos or notes if safe to take', 'Foto atau catatan jika aman'] }),
      S(['Decide severity', 'Tentukan tingkat keparahan'], { w: ['Supervisor', 'Penyelia'], x: ['If serious go to step 5; if minor go to step 6', 'Jika serius ke langkah 5; jika ringan ke langkah 6'] }),
      S(['Escalate to management and inform affected people', 'Eskalasi ke manajemen dan beri tahu pihak terdampak'], { w: ['Incident owner', 'Penanggung jawab insiden'] }),
      S(['Agree the fix and review it after one week', 'Sepakati perbaikan dan tinjau setelah satu minggu'], { w: ['Incident owner', 'Penanggung jawab insiden'] }),
    ],
  },
  {
    id: 'vendor', name: ['Vendor onboarding', 'Penerimaan vendor baru'], title: ['Vendor onboarding', 'Penerimaan vendor baru'],
    purpose: ['Check and register a new vendor before the first order.', 'Memeriksa dan mendaftarkan vendor baru sebelum pesanan pertama.'],
    scope: ['New suppliers and service providers.', 'Pemasok dan penyedia jasa baru.'], roles: ['Requester\nProcurement\nFinance', 'Peminta\nPengadaan\nKeuangan'],
    steps: [
      S(['Record the business need and compare at least two options', 'Catat kebutuhan bisnis dan bandingkan minimal dua pilihan'], { w: ['Requester', 'Peminta'] }),
      S(['Collect vendor documents', 'Kumpulkan dokumen vendor'], { w: ['Procurement', 'Pengadaan'], e: ['Company registration, tax ID, bank details on letterhead', 'Legalitas usaha, NPWP, data rekening di atas kop surat'] }),
      S(['Verify bank details by a call-back to a known number', 'Verifikasi data rekening dengan menelepon balik ke nomor yang dikenal'], { w: ['Finance', 'Keuangan'], a: ['Never trust bank detail changes sent only by email', 'Jangan percaya perubahan rekening yang hanya dikirim lewat email'] }),
      S(['Agree contract and payment terms, then approve', 'Sepakati kontrak dan syarat pembayaran, lalu setujui'], { x: ['If the amount exceeds your approval limit go to the next approver', 'Jika nilai melebihi batas persetujuan, teruskan ke penyetuju berikutnya'] }),
      S(['Add the vendor to the register', 'Tambahkan vendor ke daftar vendor'], { w: ['Finance', 'Keuangan'] }),
    ],
  },
  {
    id: 'event', name: ['Event checklist', 'Daftar periksa acara'], title: ['Event checklist', 'Daftar periksa acara'],
    purpose: ['Make sure nothing is forgotten before, during and after an event.', 'Memastikan tidak ada yang terlewat sebelum, saat, dan sesudah acara.'],
    scope: ['Meetings, workshops and small events.', 'Rapat, lokakarya, dan acara kecil.'], roles: ['Organiser\nVenue contact\nHelpers', 'Penyelenggara\nKontak lokasi\nPembantu acara'],
    steps: [
      S(['Four weeks before', 'Empat minggu sebelumnya'], { c: [S(['Set goal, date and budget', 'Tetapkan tujuan, tanggal, dan anggaran']), S(['Book venue and send invitations', 'Pesan lokasi dan kirim undangan'], { e: ['Booking confirmation', 'Konfirmasi pemesanan'] })] }),
      S(['One week before', 'Satu minggu sebelumnya'], { c: [S(['Confirm catering, equipment and attendee count', 'Konfirmasi konsumsi, peralatan, dan jumlah peserta']), S(['Print schedule and name tags', 'Cetak jadwal dan tanda nama'])] }),
      S(['Event day', 'Hari acara'], { c: [S(['Arrive early and test sound, screen and internet', 'Datang lebih awal dan uji suara, layar, dan internet'], { d: '60 min' }), S(['Run registration and follow the schedule', 'Jalankan registrasi dan ikuti jadwal'])] }),
      S(['After the event', 'Setelah acara'], { c: [S(['Thank attendees and share materials', 'Ucapkan terima kasih dan bagikan materi']), S(['Settle invoices and note lessons learned', 'Selesaikan tagihan dan catat pelajaran'])] }),
    ],
  },
  {
    id: 'deploy', name: ['Server deployment', 'Deployment server'], title: ['Server deployment checklist', 'Daftar periksa deployment server'],
    purpose: ['Release a change to production in a repeatable, reversible way.', 'Merilis perubahan ke produksi dengan cara berulang dan bisa dibatalkan.'],
    scope: ['Planned releases of one application.', 'Rilis terencana untuk satu aplikasi.'], roles: ['Engineer\nReviewer\nOn-call', 'Engineer\nPeninjau\nPetugas siaga'],
    steps: [
      S(['Confirm the change is reviewed and tests pass', 'Pastikan perubahan sudah ditinjau dan tes lulus'], { w: ['Reviewer', 'Peninjau'], e: ['Link to the passing run', 'Tautan ke proses yang lulus'] }),
      S(['Back up the data and note the current version', 'Cadangkan data dan catat versi saat ini'], { a: ['No backup, no deploy', 'Tanpa cadangan, jangan deploy'] }),
      S(['Deploy to staging and run a smoke test', 'Deploy ke staging dan jalankan smoke test'], { x: ['If the smoke test fails go to step 6; otherwise continue', 'Jika smoke test gagal ke langkah 6; jika lulus lanjutkan'] }),
      S(['Deploy to production and watch errors and latency', 'Deploy ke produksi dan pantau galat dan latensi'], { w: ['Engineer', 'Engineer'], d: '30 min' }),
      S(['Announce completion and close the ticket', 'Umumkan selesai dan tutup tiket']),
      S(['Roll back to the noted version and write down the cause', 'Kembalikan ke versi yang dicatat dan tulis penyebabnya'], { w: ['On-call', 'Petugas siaga'] }),
    ],
  },
]

export function fromTemplate(id: string, lang: Lang): Sop {
  const t = TEMPLATES.find((x) => x.id === id)
  if (!t) return emptySop()
  const i = lang === 'en' ? 0 : 1
  const conv = (s: TS): Step => ({ ...newStep(s.t[i]), who: s.w?.[i] ?? '', evidence: s.e?.[i] ?? '', branch: s.x?.[i] ?? '', warning: s.a?.[i] ?? '', duration: s.d ?? '', children: (s.c ?? []).map(conv) })
  return { title: t.title[i], purpose: t.purpose[i], scope: t.scope[i], roles: t.roles[i], steps: t.steps.map(conv), revisions: [{ version: '1.0', date: '', author: '', approver: '' }] }
}
