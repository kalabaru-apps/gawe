import type { LetterTemplate } from '../engine.ts'

// Public and school letters, plus English letters. Every template is a draft: wording is not reviewed.

const lamaranKerja: LetterTemplate = {
  id: 'lamaran-kerja', title: 'Job application letter', titleId: 'Surat Lamaran Kerja', audience: 'public', lang: 'id',
  summary: 'Apply for a job position with a short cover letter.', summaryId: 'Lamaran untuk posisi pekerjaan dengan ringkas.',
  fields: [
    { key: 'posisi', label: 'Position applied for', labelId: 'Posisi yang dilamar', type: 'text', required: true },
    { key: 'sumber', label: 'Where you saw the vacancy', labelId: 'Info lowongan dari', type: 'text' },
    { key: 'pengalaman', label: 'Relevant experience (short)', labelId: 'Pengalaman relevan (singkat)', type: 'longtext', required: true },
    { key: 'pendidikan', label: 'Latest education', labelId: 'Pendidikan terakhir', type: 'text', required: true },
  ],
  body: [
    'Dengan hormat,',
    'Melalui surat ini saya mengajukan lamaran untuk posisi {{posisi}} di perusahaan Bapak/Ibu.',
    '?sumber Informasi lowongan ini saya peroleh dari {{sumber}}.',
    'Saya memiliki latar belakang pendidikan {{pendidikan}} dan pengalaman sebagai berikut: {{pengalaman}}',
    'Terlampir daftar riwayat hidup (CV), fotokopi ijazah, dan dokumen pendukung lain. Saya siap mengikuti proses seleksi dan wawancara pada waktu yang Bapak/Ibu tentukan.',
    'Demikian surat lamaran ini saya sampaikan. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.',
  ],
  sources: [{ title: 'Kebiasaan surat resmi Indonesia', note: 'draft, not reviewed; adjust to your situation' }],
  status: 'draft',
}

const pengunduranDiri: LetterTemplate = {
  id: 'pengunduran-diri', title: 'Resignation letter', titleId: 'Surat Pengunduran Diri', audience: 'office', lang: 'id',
  summary: 'Resign from your job with a notice date.', summaryId: 'Mengundurkan diri dari pekerjaan dengan tanggal efektif.',
  fields: [
    { key: 'tanggal_efektif', label: 'Last working day', labelId: 'Tanggal efektif berhenti', type: 'date', required: true },
    { key: 'alasan', label: 'Reason (optional)', labelId: 'Alasan (opsional)', type: 'longtext' },
  ],
  body: [
    'Dengan hormat,',
    'Dengan surat ini saya menyampaikan pengunduran diri sebagai karyawan terhitung sejak tanggal {{tanggal_efektif}}.',
    '?alasan Alasan pengunduran diri saya: {{alasan}}',
    'Saya akan menyelesaikan tugas dan serah terima pekerjaan kepada pihak yang ditunjuk sebelum tanggal tersebut. Mohon bantuan Bapak/Ibu untuk proses administrasi dan hak-hak saya sesuai ketentuan perusahaan dan peraturan perundang-undangan yang berlaku.',
    'Atas kerja sama dan kesempatan yang telah diberikan, saya ucapkan terima kasih.',
  ],
  sources: [{ title: 'UU No. 13 Tahun 2003 tentang Ketenagakerjaan (pengunduran diri)', note: 'check company rules and current labour law' }],
  status: 'draft',
}

const izinTidakMasuk: LetterTemplate = {
  id: 'izin-tidak-masuk', title: 'Absence or leave notice', titleId: 'Surat Izin Tidak Masuk', audience: 'school', lang: 'id',
  summary: 'Tell school or work you cannot attend for a day or more.', summaryId: 'Pemberitahuan tidak masuk sekolah atau kerja untuk beberapa hari.',
  fields: [
    { key: 'nama_siswa', label: 'Name of student or employee', labelId: 'Nama siswa atau karyawan', type: 'text', required: true },
    { key: 'kelas', label: 'Class or unit (optional)', labelId: 'Kelas atau unit (opsional)', type: 'text' },
    { key: 'tanggal_mulai', label: 'First day absent', labelId: 'Tanggal mulai tidak masuk', type: 'date', required: true },
    { key: 'tanggal_selesai', label: 'Last day absent (optional)', labelId: 'Tanggal selesai (opsional)', type: 'date' },
    { key: 'alasan', label: 'Reason', labelId: 'Alasan', type: 'longtext', required: true },
  ],
  body: [
    'Dengan hormat,',
    'Saya yang bertanda tangan di bawah ini memberitahukan bahwa {{nama_siswa}} tidak dapat hadir.',
    '?kelas Kelas atau unit: {{kelas}}.',
    'Ketidakhadiran ini disebabkan oleh {{alasan}}, terhitung sejak tanggal {{tanggal_mulai}}.',
    '?tanggal_selesai Diperkirakan kembali masuk sampai dengan tanggal {{tanggal_selesai}}.',
    'Demikian surat izin ini saya sampaikan. Atas perhatian dan pengertian Bapak/Ibu, saya ucapkan terima kasih.',
  ],
  sources: [{ title: 'Kebiasaan surat resmi Indonesia', note: 'draft, not reviewed; adjust to your situation' }],
  status: 'draft',
}

const permohonanCuti: LetterTemplate = {
  id: 'permohonan-cuti', title: 'Leave request', titleId: 'Surat Permohonan Cuti', audience: 'office', lang: 'id',
  summary: 'Ask your employer for annual or special leave.', summaryId: 'Permohonan cuti tahunan atau cuti khusus kepada atasan.',
  fields: [
    { key: 'jenis_cuti', label: 'Type of leave', labelId: 'Jenis cuti', type: 'choice', required: true, options: [
      { value: 'tahunan', label: 'Annual leave', labelId: 'Cuti tahunan' },
      { value: 'khusus', label: 'Special leave', labelId: 'Cuti khusus' },
      { value: 'lainnya', label: 'Other', labelId: 'Lainnya' },
    ] },
    { key: 'tanggal_mulai', label: 'Start date', labelId: 'Tanggal mulai', type: 'date', required: true },
    { key: 'tanggal_selesai', label: 'End date', labelId: 'Tanggal selesai', type: 'date', required: true },
    { key: 'jumlah_hari', label: 'Number of days', labelId: 'Jumlah hari', type: 'number', required: true },
    { key: 'pengganti', label: 'Person covering your work (optional)', labelId: 'Pengganti sementara (opsional)', type: 'text' },
  ],
  body: [
    'Dengan hormat,',
    'Saya mengajukan permohonan {{jenis_cuti}} selama {{jumlah_hari}} hari kerja, terhitung sejak tanggal {{tanggal_mulai}} sampai dengan tanggal {{tanggal_selesai}}.',
    '?pengganti Selama cuti, pekerjaan saya akan dilanjutkan oleh {{pengganti}}.',
    'Sebelum cuti, saya akan menyelesaikan tugas yang mendesak dan menyerahkan catatan kerja yang diperlukan. Mohon persetujuan Bapak/Ibu.',
    'Atas perhatian dan persetujuannya, saya ucapkan terima kasih.',
  ],
  sources: [{ title: 'UU No. 13 Tahun 2003 tentang Ketenagakerjaan (cuti)', note: 'the amount of annual leave follows company rules and labour law' }],
  status: 'draft',
}

const suratKeterangan: LetterTemplate = {
  id: 'surat-keterangan', title: 'Statement or certificate letter', titleId: 'Surat Keterangan', audience: 'public', lang: 'id',
  summary: 'Request or issue a simple statement from an office or RT/RW.', summaryId: 'Surat keterangan sederhana dari RT, RW, kelurahan, atau instansi.',
  fields: [
    { key: 'nama_subjek', label: 'Name of the person described', labelId: 'Nama orang yang dinyatakan', type: 'text', required: true },
    { key: 'nik', label: 'NIK (ID number, optional)', labelId: 'NIK (opsional)', type: 'text' },
    { key: 'alamat', label: 'Address', labelId: 'Alamat', type: 'longtext', required: true },
    { key: 'keperluan', label: 'Purpose of the statement', labelId: 'Keperluan', type: 'text', required: true },
  ],
  body: [
    'Yang bertanda tangan di bawah ini menerangkan bahwa:',
    'Nama: {{nama_subjek}}',
    '?nik NIK: {{nik}}',
    'Alamat: {{alamat}}',
    'Adalah benar warga/karyawan yang tercatat pada wilayah atau instansi kami. Surat keterangan ini dibuat untuk keperluan {{keperluan}}.',
    'Demikian surat keterangan ini dibuat untuk dipergunakan sebagaimana mestinya.',
  ],
  sources: [{ title: 'Pemerintah daerah atau RT/RW setempat', note: 'format and stamp rules vary by kelurahan or office' }],
  status: 'draft',
}

const suratPernyataan: LetterTemplate = {
  id: 'surat-pernyataan', title: 'Statement of truth letter', titleId: 'Surat Pernyataan', audience: 'public', lang: 'id',
  summary: 'Sign a personal statement of facts for an office or bank.', summaryId: 'Pernyataan tertulis tentang fakta pribadi untuk instansi atau bank.',
  fields: [
    { key: 'isi_pernyataan', label: 'Statement content', labelId: 'Isi pernyataan', type: 'longtext', required: true },
    { key: 'nik', label: 'NIK (ID number)', labelId: 'NIK', type: 'text', required: true },
    { key: 'alamat', label: 'Address', labelId: 'Alamat', type: 'longtext', required: true },
  ],
  body: [
    'Yang bertanda tangan di bawah ini {{nama_pengirim}}, NIK {{nik}}, beralamat di {{alamat}}, dengan ini menyatakan dengan sebenarnya bahwa:',
    '{{isi_pernyataan}}',
    'Pernyataan ini saya buat dengan sadar dan tanpa paksaan. Apabila di kemudian hari pernyataan ini terbukti tidak benar, saya bersedia menanggung segala akibat hukum yang berlaku.',
  ],
  sources: [{ title: 'KUHP tentang keterangan palsu', note: 'verify the wording before signing; a false statement carries legal risk' }],
  status: 'draft',
}

const permohonanUmum: LetterTemplate = {
  id: 'permohonan-umum', title: 'General request letter', titleId: 'Surat Permohonan Umum', audience: 'public', lang: 'id',
  summary: 'Ask an office or company for a service or approval.', summaryId: 'Permohonan kepada instansi atau perusahaan untuk layanan atau persetujuan.',
  fields: [
    { key: 'uraian', label: 'What you are requesting', labelId: 'Permohonan Anda', type: 'longtext', required: true },
    { key: 'alasan', label: 'Reason', labelId: 'Alasan', type: 'longtext', required: true },
    { key: 'lampiran', label: 'Attachments (optional)', labelId: 'Lampiran (opsional)', type: 'text' },
  ],
  body: [
    'Dengan hormat,',
    'Melalui surat ini saya mengajukan permohonan sebagai berikut: {{uraian}}',
    'Permohonan ini saya ajukan karena {{alasan}}.',
    '?lampiran Sebagai kelengkapan, bersama surat ini saya lampirkan {{lampiran}}.',
    'Atas perhatian dan kebijaksanaan Bapak/Ibu, saya ucapkan terima kasih.',
  ],
  sources: [{ title: 'Kebiasaan surat resmi Indonesia', note: 'draft, not reviewed; adjust to your situation' }],
  status: 'draft',
}

const undangan: LetterTemplate = {
  id: 'undangan', title: 'Invitation letter', titleId: 'Surat Undangan', audience: 'public', lang: 'id',
  summary: 'Invite people to a meeting, event, or celebration.', summaryId: 'Undangan untuk rapat, acara, atau kegiatan.',
  fields: [
    { key: 'nama_acara', label: 'Event name', labelId: 'Nama acara', type: 'text', required: true },
    { key: 'tanggal_acara', label: 'Event date', labelId: 'Tanggal acara', type: 'date', required: true },
    { key: 'waktu', label: 'Time', labelId: 'Waktu', type: 'text', required: true, placeholder: '09.00 - 11.00 WIB' },
    { key: 'tempat_acara', label: 'Venue and address', labelId: 'Tempat dan alamat', type: 'longtext', required: true },
    { key: 'rsvp', label: 'Reply by (optional)', labelId: 'Mohon konfirmasi paling lambat (opsional)', type: 'text' },
  ],
  body: [
    'Dengan hormat,',
    'Kami mengundang Bapak/Ibu/Saudara untuk hadir pada acara {{nama_acara}}.',
    'Hari dan tanggal: {{tanggal_acara}}. Waktu: {{waktu}}. Tempat: {{tempat_acara}}.',
    '?rsvp Mohon konfirmasi kehadiran Bapak/Ibu/Saudara paling lambat {{rsvp}}.',
    'Atas perhatian dan kehadiran Bapak/Ibu/Saudara, kami ucapkan terima kasih.',
  ],
  sources: [{ title: 'Kebiasaan surat resmi Indonesia', note: 'draft, not reviewed; adjust to your situation' }],
  status: 'draft',
}

const keberatan: LetterTemplate = {
  id: 'keberatan', title: 'Objection letter', titleId: 'Surat Keberatan', audience: 'public', lang: 'id',
  summary: 'Object formally to a decision, fee, or notice.', summaryId: 'Keberatan resmi atas suatu keputusan, tagihan, atau pemberitahuan.',
  fields: [
    { key: 'tanggal_keputusan', label: 'Date of decision or notice', labelId: 'Tanggal keputusan atau surat', type: 'date', required: true },
    { key: 'uraian_keberatan', label: 'Why you object', labelId: 'Alasan keberatan', type: 'longtext', required: true },
    { key: 'permintaan', label: 'What you ask for', labelId: 'Yang Anda minta', type: 'longtext', required: true },
  ],
  body: [
    'Dengan hormat,',
    'Dengan ini saya mengajukan keberatan atas keputusan atau surat tertanggal {{tanggal_keputusan}}.',
    'Keberatan ini saya sampaikan karena {{uraian_keberatan}}.',
    'Berdasarkan hal tersebut, saya mohon agar {{permintaan}}.',
    'Bersama surat ini saya lampirkan dokumen pendukung. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.',
  ],
  sources: [{ title: 'Kebiasaan surat resmi Indonesia', note: 'check the appeal deadline in the decision itself' }],
  status: 'draft',
}

const pengaduanKonsumen: LetterTemplate = {
  id: 'pengaduan-konsumen', title: 'Consumer complaint letter', titleId: 'Surat Pengaduan Konsumen', audience: 'public', lang: 'id',
  summary: 'Complain to a seller or service provider about a product or service.', summaryId: 'Pengaduan kepada penjual atau penyedia jasa atas produk atau layanan.',
  fields: [
    { key: 'produk', label: 'Product or service', labelId: 'Produk atau jasa', type: 'text', required: true },
    { key: 'tanggal_beli', label: 'Date of purchase', labelId: 'Tanggal pembelian', type: 'date' },
    { key: 'nilai', label: 'Amount paid (digits only)', labelId: 'Nilai pembayaran (angka saja)', type: 'money' },
    { key: 'masalah', label: 'What went wrong', labelId: 'Permasalahan', type: 'longtext', required: true },
    { key: 'tuntutan', label: 'What you want (refund, repair, replacement)', labelId: 'Tuntutan Anda', type: 'longtext', required: true },
  ],
  body: [
    'Dengan hormat,',
    'Saya telah membeli {{produk}}.',
    '?tanggal_beli Pembelian dilakukan pada tanggal {{tanggal_beli}}.',
    '?nilai Nilai pembayaran saya: {{nilai}}.',
    'Permasalahan yang saya alami adalah: {{masalah}}.',
    'Saya mohon agar pihak Bapak/Ibu menindaklanjuti dengan cara: {{tuntutan}}.',
    'Saya berharap pengaduan ini dapat ditanggapi dalam waktu yang wajar. Terima kasih atas perhatian Bapak/Ibu.',
  ],
  sources: [{ title: 'UU No. 8 Tahun 1999 tentang Perlindungan Konsumen', note: 'consumers may also contact BPSK or the Ministry of Trade' }],
  status: 'draft',
}

const permohonanInformasiPublik: LetterTemplate = {
  id: 'permohonan-informasi-publik', title: 'Public information request', titleId: 'Surat Permohonan Informasi Publik', audience: 'public', lang: 'id',
  summary: 'Ask a public body for information under the openness law.', summaryId: 'Permohonan informasi kepada badan publik berdasarkan UU Keterbukaan Informasi Publik.',
  fields: [
    { key: 'informasi', label: 'Information requested', labelId: 'Informasi yang diminta', type: 'longtext', required: true },
    { key: 'tujuan', label: 'Purpose of use', labelId: 'Tujuan penggunaan', type: 'text', required: true },
    { key: 'cara', label: 'How you want to receive it', labelId: 'Cara menerima informasi', type: 'choice', required: true, options: [
      { value: 'softcopy', label: 'Soft copy (email)', labelId: 'Salinan digital (email)' },
      { value: 'hardcopy', label: 'Hard copy (pick up or post)', labelId: 'Salinan cetak (ambil atau pos)' },
    ] },
  ],
  body: [
    'Dengan hormat,',
    'Berdasarkan Undang-Undang Nomor 14 Tahun 2008 tentang Keterbukaan Informasi Publik, dengan ini saya mengajukan permohonan informasi sebagai berikut: {{informasi}}.',
    'Informasi tersebut akan saya gunakan untuk {{tujuan}}. Saya memilih untuk menerima informasi dalam bentuk {{cara}}.',
    'Mohon permohonan ini diproses sesuai batas waktu yang ditentukan undang-undang. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.',
  ],
  sources: [{ title: 'UU No. 14 Tahun 2008 tentang Keterbukaan Informasi Publik' }],
  status: 'draft',
}

const keberatanInformasiPublik: LetterTemplate = {
  id: 'keberatan-informasi-publik', title: 'Objection to information refusal', titleId: 'Surat Keberatan atas Penolakan Informasi', audience: 'public', lang: 'id',
  summary: 'Appeal a public body that refused or ignored your information request.', summaryId: 'Keberatan karena permintaan informasi ditolak atau tidak ditanggapi.',
  fields: [
    { key: 'tanggal_permohonan', label: 'Date of your original request', labelId: 'Tanggal permohonan awal', type: 'date', required: true },
    { key: 'alasan_tolak', label: 'Reason given for refusal (or none)', labelId: 'Alasan penolakan (atau belum ada tanggapan)', type: 'longtext', required: true },
    { key: 'alasan_keberatan', label: 'Why you disagree', labelId: 'Alasan keberatan Anda', type: 'longtext', required: true },
  ],
  body: [
    'Dengan hormat,',
    'Pada tanggal {{tanggal_permohonan}} saya mengajukan permohonan informasi publik kepada Bapak/Ibu. Permohonan tersebut ditolak atau belum ditanggapi dengan alasan: {{alasan_tolak}}.',
    'Dengan ini saya mengajukan keberatan karena {{alasan_keberatan}}, sesuai ketentuan Undang-Undang Nomor 14 Tahun 2008 tentang Keterbukaan Informasi Publik.',
    'Mohon keberatan ini diproses dan diberikan keputusan tertulis. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.',
  ],
  sources: [{ title: 'UU No. 14 Tahun 2008 tentang Keterbukaan Informasi Publik', note: 'check the appeal deadline in the regulation text before sending' }],
  status: 'draft',
}

const rekomendasi: LetterTemplate = {
  id: 'rekomendasi', title: 'Letter of recommendation', titleId: 'Surat Rekomendasi', audience: 'public', lang: 'id',
  summary: 'Write a recommendation for a person you know well.', summaryId: 'Surat rekomendasi untuk seseorang yang Anda kenal dengan baik.',
  fields: [
    { key: 'nama_direkomendasikan', label: 'Name of the person', labelId: 'Nama yang direkomendasikan', type: 'text', required: true },
    { key: 'hubungan', label: 'How you know them', labelId: 'Hubungan Anda dengan yang bersangkutan', type: 'text', required: true },
    { key: 'kelebihan', label: 'Strengths and track record', labelId: 'Kelebihan dan rekam jejak', type: 'longtext', required: true },
    { key: 'tujuan_rek', label: 'Purpose of recommendation', labelId: 'Untuk keperluan', type: 'text', required: true },
  ],
  body: [
    'Dengan hormat,',
    'Saya yang bertanda tangan di bawah ini menyatakan bahwa {{nama_direkomendasikan}} adalah pribadi yang saya kenal sebagai {{hubungan}}.',
    'Selama kami bekerja sama atau berinteraksi, {{nama_direkomendasikan}} menunjukkan kelebihan berikut: {{kelebihan}}.',
    'Saya dengan yakin merekomendasikan beliau untuk {{tujuan_rek}}. Demikian surat rekomendasi ini saya buat dengan sebenarnya.',
  ],
  sources: [{ title: 'Kebiasaan surat resmi Indonesia', note: 'draft, not reviewed; adjust to your situation' }],
  status: 'draft',
}

const suratKehilangan: LetterTemplate = {
  id: 'surat-kehilangan', title: 'Lost item statement', titleId: 'Surat Keterangan Kehilangan', audience: 'public', lang: 'id',
  summary: 'Report lost documents or items to police or an office for a replacement.', summaryId: 'Keterangan kehilangan dokumen atau barang untuk pengurusan penggantian.',
  fields: [
    { key: 'barang', label: 'Lost item or document', labelId: 'Barang atau dokumen yang hilang', type: 'text', required: true },
    { key: 'nomor_dokumen', label: 'Document number (optional)', labelId: 'Nomor dokumen (opsional)', type: 'text' },
    { key: 'tanggal_hilang', label: 'Date lost', labelId: 'Tanggal kehilangan', type: 'date', required: true },
    { key: 'lokasi', label: 'Where and how it was lost', labelId: 'Lokasi dan kronologi', type: 'longtext', required: true },
  ],
  body: [
    'Yang bertanda tangan di bawah ini {{nama_pengirim}} menerangkan bahwa telah kehilangan {{barang}}.',
    '?nomor_dokumen Nomor dokumen: {{nomor_dokumen}}.',
    'Kehilangan tersebut terjadi pada tanggal {{tanggal_hilang}} di {{lokasi}}.',
    'Surat keterangan ini saya buat untuk keperluan pengurusan penggantian dokumen. Apabila barang tersebut ditemukan, saya akan segera mengembalikannya kepada pihak yang berwenang.',
  ],
  sources: [{ title: 'Kepolisian Negara Republik Indonesia (laporan kehilangan)', note: 'some agencies need a police report first; check their rules' }],
  status: 'draft',
}

const keringananBayar: LetterTemplate = {
  id: 'permohonan-keringanan-pembayaran', title: 'Payment relief request', titleId: 'Surat Permohonan Keringanan Pembayaran', audience: 'public', lang: 'id',
  summary: 'Ask a creditor or service provider for a payment plan or reduced fee.', summaryId: 'Permohonan cicilan atau keringanan kepada kreditur atau penyedia layanan.',
  fields: [
    { key: 'nomor_tagihan', label: 'Invoice or account number (optional)', labelId: 'Nomor tagihan atau rekening (opsional)', type: 'text' },
    { key: 'jumlah_tagihan', label: 'Amount owed (digits only)', labelId: 'Jumlah tagihan (angka saja)', type: 'money', required: true },
    { key: 'alasan_kesulitan', label: 'Reason for the difficulty', labelId: 'Alasan kesulitan', type: 'longtext', required: true },
    { key: 'usulan', label: 'Your proposal (installments, date)', labelId: 'Usulan Anda (cicilan, tanggal)', type: 'longtext', required: true },
  ],
  body: [
    'Dengan hormat,',
    '?nomor_tagihan Terkait tagihan nomor {{nomor_tagihan}}.',
    'Saat ini saya menghadapi kesulitan keuangan sehingga belum dapat melunasi tagihan sebesar {{jumlah_tagihan}}. Kesulitan tersebut disebabkan oleh {{alasan_kesulitan}}.',
    'Dengan ini saya mengajukan usulan sebagai berikut: {{usulan}}.',
    'Saya berkomitmen untuk memenuhi kewajiban sesuai kesepakatan yang disetujui. Atas perhatian dan kebijaksanaan Bapak/Ibu, saya ucapkan terima kasih.',
  ],
  sources: [{ title: 'Kebiasaan surat resmi Indonesia', note: 'a written agreement is needed before any change to the debt' }],
  status: 'draft',
}

const perpanjanganWaktu: LetterTemplate = {
  id: 'permohonan-perpanjangan-waktu', title: 'Deadline extension request', titleId: 'Surat Permohonan Perpanjangan Waktu', audience: 'public', lang: 'id',
  summary: 'Ask for more time to submit or finish something.', summaryId: 'Permohonan tambahan waktu untuk menyerahkan atau menyelesaikan sesuatu.',
  fields: [
    { key: 'kegiatan', label: 'What needs more time', labelId: 'Kegiatan atau dokumen', type: 'text', required: true },
    { key: 'batas_awal', label: 'Original deadline', labelId: 'Batas waktu awal', type: 'date', required: true },
    { key: 'batas_baru', label: 'Requested new deadline', labelId: 'Batas waktu baru yang diminta', type: 'date', required: true },
    { key: 'alasan', label: 'Reason', labelId: 'Alasan', type: 'longtext', required: true },
  ],
  body: [
    'Dengan hormat,',
    'Sehubungan dengan {{kegiatan}} yang seharusnya diselesaikan paling lambat tanggal {{batas_awal}}, dengan ini saya mengajukan permohonan perpanjangan waktu.',
    'Permohonan ini saya ajukan karena {{alasan}}.',
    'Saya mohon perpanjangan waktu sampai dengan tanggal {{batas_baru}}. Atas perhatian dan persetujuan Bapak/Ibu, saya ucapkan terima kasih.',
  ],
  sources: [{ title: 'Kebiasaan surat resmi Indonesia', note: 'draft, not reviewed; adjust to your situation' }],
  status: 'draft',
}

const beasiswa: LetterTemplate = {
  id: 'permohonan-beasiswa', title: 'Scholarship application letter', titleId: 'Surat Permohonan Beasiswa', audience: 'school', lang: 'id',
  summary: 'Apply for a scholarship with your background and goals.', summaryId: 'Lamaran beasiswa dengan latar belakang dan tujuan studi.',
  fields: [
    { key: 'nama_program', label: 'Scholarship or program name', labelId: 'Nama beasiswa atau program', type: 'text', required: true },
    { key: 'institusi', label: 'Your school or university', labelId: 'Sekolah atau universitas Anda', type: 'text', required: true },
    { key: 'ipk', label: 'GPA or grade average (optional)', labelId: 'IPK atau nilai rata-rata (opsional)', type: 'text' },
    { key: 'motivasi', label: 'Why you apply and your goals', labelId: 'Alasan dan tujuan studi', type: 'longtext', required: true },
    { key: 'penghasilan', label: 'Financial need (short)', labelId: 'Kebutuhan biaya (singkat)', type: 'longtext' },
  ],
  body: [
    'Dengan hormat,',
    'Saya yang bertanda tangan di bawah ini, mahasiswa atau pelajar dari {{institusi}}, mengajukan permohonan untuk program {{nama_program}}.',
    '?ipk Prestasi akademik saya: IPK atau nilai rata-rata {{ipk}}.',
    'Alasan dan tujuan saya adalah {{motivasi}}.',
    '?penghasilan Saat ini saya memerlukan dukungan biaya studi karena {{penghasilan}}.',
    'Saya siap memenuhi seluruh persyaratan dan melampirkan dokumen pendukung. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.',
  ],
  sources: [{ title: 'Kebiasaan surat resmi Indonesia', note: 'check the scholarship provider\'s own rules and deadlines' }],
  status: 'draft',
}

const enResignation: LetterTemplate = {
  id: 'en-resignation-letter', title: 'Resignation letter (English)', titleId: 'Surat Pengunduran Diri (Inggris)', audience: 'english', lang: 'en',
  summary: 'Formal resignation in English with a last working day.', summaryId: 'Surat pengunduran diri formal dalam Bahasa Inggris.',
  fields: [
    { key: 'last_day', label: 'Last working day', labelId: 'Hari kerja terakhir', type: 'date', required: true },
    { key: 'reason', label: 'Reason (optional)', labelId: 'Alasan (opsional)', type: 'longtext' },
  ],
  body: [
    'Dear Sir or Madam,',
    'Please accept this letter as formal notice of my resignation. My last working day will be {{last_day}}.',
    '?reason My reason for leaving is: {{reason}}.',
    'During the remaining time I will complete my current tasks and hand over my work to the team. Thank you for the opportunities I have had here.',
  ],
  sources: [{ title: 'Standard English business letter practice', note: 'check your contract for the required notice period' }],
  status: 'draft',
}

const enComplaint: LetterTemplate = {
  id: 'en-complaint-letter', title: 'Complaint letter (English)', titleId: 'Surat Keluhan (Inggris)', audience: 'english', lang: 'en',
  summary: 'Formal written complaint about a product or service.', summaryId: 'Keluhan tertulis formal atas produk atau layanan.',
  fields: [
    { key: 'order_ref', label: 'Order or reference number (optional)', labelId: 'Nomor pesanan atau referensi (opsional)', type: 'text' },
    { key: 'problem', label: 'What went wrong', labelId: 'Masalah', type: 'longtext', required: true },
    { key: 'request', label: 'What you want us to do', labelId: 'Tindakan yang diminta', type: 'longtext', required: true },
  ],
  body: [
    'Dear Sir or Madam,',
    '?order_ref I am writing about order or reference {{order_ref}}.',
    'I am writing to complain about the following: {{problem}}.',
    'I would like you to: {{request}}. Please reply within 14 days. Thank you for your attention to this matter.',
  ],
  sources: [{ title: 'Standard English business letter practice', note: 'draft, not reviewed; adjust to your situation' }],
  status: 'draft',
}

const enReference: LetterTemplate = {
  id: 'en-reference-request', title: 'Reference request (English)', titleId: 'Permintaan Referensi (Inggris)', audience: 'english', lang: 'en',
  summary: 'Ask a former manager or teacher for a reference letter.', summaryId: 'Meminta surat referensi dari mantan atasan atau guru.',
  fields: [
    { key: 'referee', label: 'Name of the person you ask', labelId: 'Nama yang dimintai referensi', type: 'text', required: true },
    { key: 'purpose', label: 'Purpose (job, school, visa)', labelId: 'Keperluan (kerja, sekolah, visa)', type: 'text', required: true },
    { key: 'period', label: 'Period you worked or studied together', labelId: 'Periode kerja atau belajar bersama', type: 'text', required: true },
  ],
  body: [
    'Dear {{referee}},',
    'I hope you are well. I am applying for {{purpose}} and would be grateful if you could write a reference letter for me.',
    'You supervised or taught me during {{period}}, and I believe you can speak to my work and character.',
    'If you are willing, I can send you my CV and the details of the position. Thank you very much for considering my request.',
  ],
  sources: [{ title: 'Standard English business letter practice', note: 'draft, not reviewed; adjust to your situation' }],
  status: 'draft',
}

export const PUBLIC_LETTERS: LetterTemplate[] = [lamaranKerja, pengunduranDiri, izinTidakMasuk, permohonanCuti, suratKeterangan, suratPernyataan, permohonanUmum, undangan, keberatan, pengaduanKonsumen, permohonanInformasiPublik, keberatanInformasiPublik, rekomendasi, suratKehilangan, keringananBayar, perpanjanganWaktu, beasiswa, enResignation, enComplaint, enReference]
