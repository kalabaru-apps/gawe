import type { AgreementTemplate } from '../engine.ts'

const KUH = { title: 'KUHPerdata Buku III (perjanjian)', note: 'draft, verify with a licensed advocate' }
const UU_ARB = { title: 'UU No. 30 Tahun 1999 tentang Arbitrase dan Alternatif Penyelesaian Sengketa', note: 'draft, verify with a licensed advocate' }
const UU_PDP = { title: 'UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi', note: 'draft, verify with a licensed advocate' }

const PREAMBLE_EN = { en: 'The parties below agree as follows.', id: 'Para pihak di bawah ini sepakat sebagai berikut.' }

export const GROUP_B_AGREEMENTS: AgreementTemplate[] = [
  {
    id: 'jual-beli',
    title: { en: 'Sale and purchase agreement', id: 'Perjanjian Jual Beli' },
    summary: { en: 'Sale and purchase of goods with price, delivery, warranty and default terms.', id: 'Jual beli barang dengan harga, penyerahan, jaminan, dan wanprestasi.' },
    category: 'sale',
    partyLabels: [{ en: 'First Party (Seller)', id: 'Pihak Pertama (Penjual)' }, { en: 'Second Party (Buyer)', id: 'Pihak Kedua (Pembeli)' }],
    fields: [
      { key: 'objek', label: { en: 'Goods sold (description)', id: 'Barang yang dijual (uraian umum)' }, type: 'longtext', required: true },
      { key: 'barang', label: { en: 'Goods detail', id: 'Rincian barang' }, type: 'table', total: true,
        columns: [
          { key: 'uraian', label: { en: 'Item', id: 'Uraian' }, type: 'text' },
          { key: 'jumlah', label: { en: 'Quantity', id: 'Jumlah' }, type: 'number' },
          { key: 'nilai', label: { en: 'Amount', id: 'Nilai' }, type: 'money' },
        ] },
      { key: 'harga', label: { en: 'Total price', id: 'Total harga jual' }, type: 'money', required: true },
      { key: 'batasBayar', label: { en: 'Full payment deadline (days after signing)', id: 'Batas waktu pelunasan (hari sejak penandatanganan)' }, type: 'number', required: true },
      { key: 'serah', label: { en: 'Delivery date', id: 'Tanggal penyerahan barang' }, type: 'date', required: true },
      { key: 'lokasi', label: { en: 'Delivery place', id: 'Tempat penyerahan' }, type: 'longtext', required: true },
      { key: 'keluhan', label: { en: 'Complaint period for visible defects (days)', id: 'Batas keluhan cacat tampak (hari sejak penyerahan)' }, type: 'number' },
      { key: 'denda', label: { en: 'Late payment penalty per day (%, must be agreed)', id: 'Denda keterlambatan per hari (%, wajib disepakati)' }, type: 'number', hint: { en: 'Not a default. The parties must agree it.', id: 'Bukan standar. Harus disepakati para pihak.' } },
    ],
    preamble: [PREAMBLE_EN],
    clauses: [
      {
        id: 'objek', title: { en: 'Goods', id: 'Objek jual beli' },
        variants: [{ id: 'rincian', label: { en: 'Itemized list', id: 'Rincian per barang' },
          text: {
            en: 'The First Party sells to the Second Party the following goods: {{objek}}, as itemized below.\n{{table:barang}}',
            id: 'Pihak Pertama menjual kepada Pihak Kedua barang berikut: {{objek}}, dengan rincian sebagai berikut.\n{{table:barang}}',
          } }],
      },
      {
        id: 'bayar', title: { en: 'Price and payment', id: 'Harga dan pembayaran' }, optional: false,
        note: { en: 'Choose full payment on signing or payment in installments.', id: 'Pilih pelunasan saat penandatanganan atau pembayaran bertahap.' },
        variants: [
          { id: 'lunas', label: { en: 'Paid in full on signing', id: 'Lunas saat penandatanganan' },
            text: {
              en: 'The price of {{harga}} is paid in full by the Second Party to the First Party upon signing of this agreement.',
              id: 'Harga jual sebesar {{harga}} dibayar lunas oleh Pihak Kedua kepada Pihak Pertama pada saat penandatanganan perjanjian ini.',
            } },
          { id: 'cicilan', label: { en: 'Installments', id: 'Cicilan' },
            text: {
              en: 'The price of {{harga}} is paid by installments according to the schedule the parties agree in writing.\n?denda Late payment incurs a penalty of {{denda}} per day on the overdue amount.',
              id: 'Harga jual sebesar {{harga}} dibayar secara bertahap sesuai jadwal yang disepakati para pihak secara tertulis.\n?denda Keterlambatan pembayaran dikenakan denda {{denda}} per hari atas jumlah yang tertunggak.',
            } },
        ],
      },
      {
        id: 'serah', title: { en: 'Delivery and ownership', id: 'Penyerahan dan kepemilikan' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The First Party delivers the goods to the Second Party no later than {{serah}} at {{lokasi}}. Ownership passes to the Second Party upon delivery and full payment.',
            id: 'Pihak Pertama menyerahkan barang kepada Pihak Kedua paling lambat pada {{serah}} di {{lokasi}}. Hak milik atas barang beralih kepada Pihak Kedua setelah penyerahan dan pelunasan harga.',
          } }],
      },
      {
        id: 'jaminan', title: { en: 'Warranty', id: 'Jaminan' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The First Party warrants that the goods are its lawful property, free from third-party claims, and suitable for ordinary use. The Second Party inspects the goods on delivery. Complaints about visible defects must be made within {{keluhan}} days of delivery.',
            id: 'Pihak Pertama menjamin bahwa barang merupakan miliknya yang sah, bebas dari klaim pihak ketiga, dan layak digunakan sebagaimana mestinya. Pihak Kedua wajib memeriksa barang saat penyerahan. Keluhan atas cacat yang tampak disampaikan paling lambat {{keluhan}} hari sejak penyerahan.',
          } }],
      },
      {
        id: 'wanprestasi', title: { en: 'Default', id: 'Wanprestasi' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'If a party fails to perform its obligations, that party is in default (wanprestasi). The other party may demand performance, compensation, or termination under KUHPerdata Book III.',
            id: 'Apabila salah satu pihak tidak memenuhi kewajibannya, pihak tersebut dianggap wanprestasi. Pihak yang lain berhak menuntut pemenuhan kewajiban, ganti rugi, atau pembatalan perjanjian sesuai KUHPerdata Buku III.',
          } }],
      },
      {
        id: 'akhir', title: { en: 'Termination', id: 'Pengakhiran' }, optional: false,
        note: { en: 'Choose how the agreement can end if the buyer does not pay.', id: 'Pilih cara perjanjian dapat berakhir jika pembeli tidak membayar.' },
        variants: [
          { id: 'selesai', label: { en: 'Ends on performance', id: 'Berakhir setelah prestasi selesai' },
            text: {
              en: 'This agreement ends when the goods are delivered and the price is paid in full.',
              id: 'Perjanjian ini berakhir setelah barang diserahkan dan harga dibayar lunas.',
            } },
          { id: 'batal', label: { en: 'Cancellable for non-payment', id: 'Dapat dibatalkan jika tidak dibayar' },
            text: {
              en: 'The First Party may cancel this agreement by written notice if the price is not paid in full within {{batasBayar}} days of signing.',
              id: 'Pihak Pertama dapat membatalkan perjanjian ini dengan pemberitahuan tertulis apabila harga belum dibayar lunas dalam {{batasBayar}} hari sejak penandatanganan.',
            } },
        ],
      },
      {
        id: 'sengketa', title: { en: 'Disputes and governing law', id: 'Penyelesaian sengketa dan hukum yang berlaku' }, optional: false,
        variants: [
          { id: 'pengadilan', label: { en: 'District court', id: 'Pengadilan negeri' },
            text: {
              en: 'The parties first settle any dispute by deliberation (musyawarah). If no agreement is reached, the dispute is brought before the District Court (Pengadilan Negeri) at {{kota}}. This agreement is governed by the laws of the Republic of Indonesia.',
              id: 'Para pihak terlebih dahulu menyelesaikan setiap perselisihan secara musyawarah. Apabila tidak tercapai kesepakatan, perselisihan diajukan ke Pengadilan Negeri di {{kota}}. Perjanjian ini tunduk pada hukum Republik Indonesia.',
            } },
          { id: 'arbitrase', label: { en: 'Arbitration', id: 'Arbitrase' },
            text: {
              en: 'The parties first settle any dispute by deliberation (musyawarah). If no agreement is reached, the dispute is settled by arbitration under Law No. 30 of 1999 on Arbitration and Alternative Dispute Resolution. This agreement is governed by the laws of the Republic of Indonesia.',
              id: 'Para pihak terlebih dahulu menyelesaikan setiap perselisihan secara musyawarah. Apabila tidak tercapai kesepakatan, perselisihan diselesaikan melalui arbitrase sesuai Undang-Undang Nomor 30 Tahun 1999 tentang Arbitrase dan Alternatif Penyelesaian Sengketa. Perjanjian ini tunduk pada hukum Republik Indonesia.',
            } },
        ],
      },
    ],
    sources: [KUH, UU_ARB],
    status: 'draft',
  },
  {
    id: 'nda',
    title: { en: 'Non-disclosure agreement', id: 'Perjanjian Kerahasiaan (NDA)' },
    summary: { en: 'Mutual or one-way confidentiality agreement for sharing sensitive information.', id: 'Perjanjian kerahasiaan sepihak atau dua pihak untuk berbagi informasi sensitif.' },
    category: 'confidentiality',
    partyLabels: [{ en: 'Disclosing party', id: 'Pihak Pertama' }, { en: 'Receiving party', id: 'Pihak Kedua' }],
    fields: [
      { key: 'tujuan', label: { en: 'Purpose of disclosure', id: 'Tujuan pengungkapan informasi' }, type: 'longtext', required: true },
      { key: 'informasi', label: { en: 'Kinds of confidential information', id: 'Jenis informasi rahasia' }, type: 'longtext', required: true },
      { key: 'durasi', label: { en: 'Confidentiality period (years)', id: 'Jangka waktu kerahasiaan (tahun)' }, type: 'number', required: true },
      { key: 'ganti', label: { en: 'Agreed compensation for breach (optional)', id: 'Ganti rugi yang disepakati jika ada pelanggaran (opsional)' }, type: 'money' },
    ],
    preamble: [
      PREAMBLE_EN,
      { en: 'The parties wish to share confidential information for the purpose stated below.', id: 'Para pihak hendak bertukar informasi rahasia untuk tujuan yang ditentukan di bawah ini.' },
    ],
    clauses: [
      {
        id: 'para', title: { en: 'Roles of the parties', id: 'Peran para pihak' },
        variants: [
          { id: 'satu-arah', label: { en: 'One-way', id: 'Satu arah' },
            text: {
              en: 'The First Party discloses confidential information to the Second Party, which receives it under this agreement.',
              id: 'Pihak Pertama mengungkapkan informasi rahasia kepada Pihak Kedua, yang menerimanya berdasarkan perjanjian ini.',
            } },
          { id: 'dua-arah', label: { en: 'Mutual', id: 'Dua arah' },
            text: {
              en: 'Each party may disclose confidential information to the other and receive it from the other under this agreement.',
              id: 'Masing-masing pihak dapat mengungkapkan dan menerima informasi rahasia dari pihak lain berdasarkan perjanjian ini.',
            } },
        ],
      },
      {
        id: 'definisi', title: { en: 'Confidential information', id: 'Informasi rahasia' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'Confidential information means any data, document, or material that is marked or reasonably understood as confidential, including {{informasi}}, whether disclosed orally, in writing, or electronically.',
            id: 'Informasi rahasia adalah setiap data, dokumen, atau bahan yang ditandai atau secara wajar dipahami sebagai rahasia, termasuk {{informasi}}, baik diungkapkan secara lisan, tertulis, maupun elektronik.',
          } }],
      },
      {
        id: 'guna', title: { en: 'Permitted use', id: 'Penggunaan yang diizinkan' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The receiving party uses confidential information only for {{tujuan}} and for no other purpose.',
            id: 'Pihak penerima hanya menggunakan informasi rahasia untuk {{tujuan}} dan tidak untuk tujuan lain.',
          } }],
      },
      {
        id: 'kewajiban', title: { en: 'Obligations', id: 'Kewajiban kerahasiaan' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The receiving party keeps confidential information secret, does not disclose it to third parties without the written consent of the disclosing party, and protects it with at least the care it uses for its own confidential information.',
            id: 'Pihak penerima wajib menjaga kerahasiaan informasi rahasia, tidak mengungkapkannya kepada pihak ketiga tanpa persetujuan tertulis dari pihak pengungkap, dan melindunginya dengan kehati-hatian yang sama seperti informasinya sendiri.',
          } }],
      },
      {
        id: 'kecualian', title: { en: 'Exceptions', id: 'Pengecualian' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'These obligations do not apply to information that (a) is or becomes public other than through the receiving party\'s fault; (b) was lawfully known to the receiving party before disclosure; (c) is lawfully received from a third party without a duty of confidentiality; or (d) must be disclosed under law or court order.',
            id: 'Kewajiban ini tidak berlaku terhadap informasi yang (a) menjadi milik umum bukan karena kesalahan pihak penerima; (b) telah diketahui secara sah oleh pihak penerima sebelum diungkapkan; (c) diterima secara sah dari pihak ketiga tanpa kewajiban kerahasiaan; atau (d) wajib diungkapkan berdasarkan peraturan perundang-undangan atau perintah pengadilan.',
          } }],
      },
      {
        id: 'jangka', title: { en: 'Term', id: 'Jangka waktu' }, optional: false,
        note: { en: 'Choose a fixed period, or no end date for trade secrets.', id: 'Pilih jangka waktu tetap, atau tanpa batas waktu untuk rahasia dagang.' },
        variants: [
          { id: 'tetap', label: { en: 'Fixed period', id: 'Jangka waktu tetap' },
            text: {
              en: 'The obligations in this agreement last for {{durasi}} years from the date of signing.',
              id: 'Kewajiban dalam perjanjian ini berlaku selama {{durasi}} tahun sejak tanggal penandatanganan.',
            } },
          { id: 'selamanya', label: { en: 'Fixed period, trade secrets indefinite', id: 'Tetap, rahasia dagang tanpa batas' },
            text: {
              en: 'The obligations in this agreement last for {{durasi}} years from the date of signing. For information that is a trade secret, the obligations last without time limit.',
              id: 'Kewajiban dalam perjanjian ini berlaku selama {{durasi}} tahun sejak tanggal penandatanganan. Untuk informasi yang merupakan rahasia dagang, kewajiban berlaku tanpa batas waktu.',
            } },
        ],
      },
      {
        id: 'kembali', title: { en: 'Return or destruction', id: 'Pengembalian atau pemusnahan' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'On written request from the disclosing party, the receiving party returns or destroys all confidential information and confirms in writing that it has done so.',
            id: 'Atas permintaan tertulis dari pihak pengungkap, pihak penerima wajib mengembalikan atau memusnahkan seluruh informasi rahasia dan menyatakan secara tertulis bahwa hal tersebut telah dilakukan.',
          } }],
      },
      {
        id: 'ganti', title: { en: 'Breach', id: 'Pelanggaran' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'Any breach of this agreement entitles the injured party to claim compensation under KUHPerdata Book III.\n?ganti The agreed compensation is {{ganti}}.',
            id: 'Setiap pelanggaran atas perjanjian ini memberi hak kepada pihak yang dirugikan untuk menuntut ganti rugi sesuai KUHPerdata Buku III.\n?ganti Ganti rugi yang disepakati sebesar {{ganti}}.',
          } }],
      },
      {
        id: 'sengketa', title: { en: 'Disputes and governing law', id: 'Penyelesaian sengketa dan hukum yang berlaku' }, optional: false,
        variants: [
          { id: 'pengadilan', label: { en: 'District court', id: 'Pengadilan negeri' },
            text: {
              en: 'The parties first settle any dispute by deliberation (musyawarah). If no agreement is reached, the dispute is brought before the District Court (Pengadilan Negeri) at {{kota}}. This agreement is governed by the laws of the Republic of Indonesia.',
              id: 'Para pihak terlebih dahulu menyelesaikan setiap perselisihan secara musyawarah. Apabila tidak tercapai kesepakatan, perselisihan diajukan ke Pengadilan Negeri di {{kota}}. Perjanjian ini tunduk pada hukum Republik Indonesia.',
            } },
          { id: 'arbitrase', label: { en: 'Arbitration', id: 'Arbitrase' },
            text: {
              en: 'The parties first settle any dispute by deliberation (musyawarah). If no agreement is reached, the dispute is settled by arbitration under Law No. 30 of 1999 on Arbitration and Alternative Dispute Resolution. This agreement is governed by the laws of the Republic of Indonesia.',
              id: 'Para pihak terlebih dahulu menyelesaikan setiap perselisihan secara musyawarah. Apabila tidak tercapai kesepakatan, perselisihan diselesaikan melalui arbitrase sesuai Undang-Undang Nomor 30 Tahun 1999 tentang Arbitrase dan Alternatif Penyelesaian Sengketa. Perjanjian ini tunduk pada hukum Republik Indonesia.',
            } },
        ],
      },
    ],
    sources: [KUH, UU_ARB, UU_PDP],
    status: 'draft',
  },
  {
    id: 'msa',
    title: { en: 'Master service agreement', id: 'Perjanjian Induk Jasa (MSA)' },
    summary: { en: 'Framework contract for repeated services, with fees, IP ownership, and termination.', id: 'Kerangka kontrak untuk jasa berulang, dengan biaya, kepemilikan hasil kerja, dan pengakhiran.' },
    category: 'services',
    partyLabels: [{ en: 'First Party (Provider)', id: 'Pihak Pertama (Penyedia Jasa)' }, { en: 'Second Party (Client)', id: 'Pihak Kedua (Pengguna Jasa)' }],
    fields: [
      { key: 'lingkup', label: { en: 'Scope of services', id: 'Lingkup jasa' }, type: 'longtext', required: true },
      { key: 'tarif', label: { en: 'Base fee', id: 'Tarif dasar' }, type: 'money', required: true },
      { key: 'tempo', label: { en: 'Payment due (days after invoice)', id: 'Jatuh tempo pembayaran (hari sejak faktur)' }, type: 'number', required: true },
      { key: 'mulai', label: { en: 'Start date', id: 'Tanggal mulai' }, type: 'date', required: true },
      { key: 'lama', label: { en: 'Term (months)', id: 'Jangka waktu (bulan)' }, type: 'number', required: true },
      { key: 'pemberitahuan', label: { en: 'Notice period for termination (days)', id: 'Jangka pemberitahuan pengakhiran (hari)' }, type: 'number', required: true },
      { key: 'denda', label: { en: 'Late payment penalty per day (%, must be agreed)', id: 'Denda keterlambatan per hari (%, wajib disepakati)' }, type: 'number', hint: { en: 'Not a default. The parties must agree it.', id: 'Bukan standar. Harus disepakati para pihak.' } },
    ],
    preamble: [
      PREAMBLE_EN,
      { en: 'This master agreement sets the terms for services ordered under separate statements of work.', id: 'Perjanjian induk ini mengatur syarat jasa yang dipesan melalui dokumen kerja (statement of work) terpisah.' },
    ],
    clauses: [
      {
        id: 'lingkup', title: { en: 'Services', id: 'Lingkup jasa' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The First Party provides the following services: {{lingkup}}. Each specific job is set out in a written statement of work agreed by both parties, which is subject to this master agreement.',
            id: 'Pihak Pertama menyediakan jasa berikut: {{lingkup}}. Setiap pekerjaan dirinci dalam dokumen kerja (statement of work) tertulis yang disepakati kedua pihak dan tunduk pada perjanjian induk ini.',
          } }],
      },
      {
        id: 'jangka', title: { en: 'Term', id: 'Jangka waktu' }, optional: false,
        note: { en: 'Choose a fixed term, or automatic renewal.', id: 'Pilih jangka waktu tetap, atau perpanjangan otomatis.' },
        variants: [
          { id: 'tetap', label: { en: 'Fixed term', id: 'Jangka tetap' },
            text: {
              en: 'This agreement takes effect on {{mulai}} and lasts for {{lama}} months.',
              id: 'Perjanjian ini berlaku mulai {{mulai}} dan berlangsung selama {{lama}} bulan.',
            } },
          { id: 'perpanjang', label: { en: 'Renews automatically', id: 'Diperpanjang otomatis' },
            text: {
              en: 'This agreement takes effect on {{mulai}} for {{lama}} months and renews automatically for periods of the same length unless either party gives notice under the termination clause.',
              id: 'Perjanjian ini berlaku mulai {{mulai}} selama {{lama}} bulan dan diperpanjang otomatis untuk periode yang sama, kecuali salah satu pihak memberitahukan pengakhiran sesuai pasal pengakhiran.',
            } },
        ],
      },
      {
        id: 'biaya', title: { en: 'Fees and payment', id: 'Biaya dan pembayaran' }, optional: false,
        note: { en: 'Choose fees per statement of work, or a monthly retainer.', id: 'Pilih biaya per dokumen kerja, atau retainer bulanan.' },
        variants: [
          { id: 'per-sow', label: { en: 'Per statement of work', id: 'Per dokumen kerja' },
            text: {
              en: 'Fees are calculated at the base fee of {{tarif}} as set out in each statement of work. The First Party issues an invoice, and the Second Party pays within {{tempo}} days of receiving it.',
              id: 'Biaya jasa dihitung berdasarkan tarif dasar {{tarif}} sebagaimana tercantum dalam setiap dokumen kerja. Pihak Pertama menerbitkan faktur, dan Pihak Kedua membayar dalam {{tempo}} hari sejak faktur diterima.',
            } },
          { id: 'retainer', label: { en: 'Monthly retainer', id: 'Retainer bulanan' },
            text: {
              en: 'The Second Party pays a monthly retainer of {{tarif}} for the availability of the services. Payment is due within {{tempo}} days of receiving the invoice.',
              id: 'Pihak Kedua membayar retainer bulanan sebesar {{tarif}} untuk ketersediaan jasa. Pembayaran jatuh tempo dalam {{tempo}} hari sejak faktur diterima.',
            } },
        ],
      },
      {
        id: 'kekayaan', title: { en: 'Ownership of work product', id: 'Kepemilikan hasil kerja' }, optional: false,
        note: { en: 'Choose who owns the deliverables.', id: 'Pilih siapa yang memiliki hasil kerja.' },
        variants: [
          { id: 'penyedia', label: { en: 'Provider keeps ownership, client gets a licence', id: 'Penyedia tetap memiliki, pengguna mendapat lisensi' },
            text: {
              en: 'The First Party keeps ownership of its pre-existing materials and tools. The Second Party receives a non-exclusive licence to use the deliverables for its internal business.',
              id: 'Pihak Pertama tetap memiliki bahan dan alat yang sudah ada sebelumnya. Pihak Kedua memperoleh lisensi non-eksklusif untuk menggunakan hasil kerja untuk keperluan usahanya sendiri.',
            } },
          { id: 'pelanggan', label: { en: 'Client owns deliverables after payment', id: 'Pengguna jasa memiliki hasil kerja setelah lunas' },
            text: {
              en: 'Deliverables become the property of the Second Party once the related fees are paid in full. The First Party keeps its pre-existing materials and tools.',
              id: 'Hasil kerja menjadi milik Pihak Kedua setelah biaya terkait dibayar lunas. Pihak Pertama tetap memiliki bahan dan alat yang sudah ada sebelumnya.',
            } },
        ],
      },
      {
        id: 'kerahasiaan', title: { en: 'Confidentiality and personal data', id: 'Kerahasiaan dan data pribadi' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'Each party keeps the other party\'s confidential information secret and uses it only to perform this agreement. Where personal data is processed, the parties comply with Law No. 27 of 2022 on Personal Data Protection.',
            id: 'Masing-masing pihak menjaga kerahasiaan informasi pihak lain dan hanya menggunakannya untuk melaksanakan perjanjian ini. Apabila data pribadi diproses, para pihak mematuhi Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi.',
          } }],
      },
      {
        id: 'wanprestasi', title: { en: 'Default', id: 'Wanprestasi' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'If a party fails to perform its obligations, that party is in default (wanprestasi), and the other party may demand performance or compensation under KUHPerdata Book III. Liability of the First Party is limited as agreed in the relevant statement of work.\n?denda Late payment incurs a penalty of {{denda}} per day on the overdue amount.',
            id: 'Apabila salah satu pihak tidak memenuhi kewajibannya, pihak tersebut dianggap wanprestasi, dan pihak yang lain berhak menuntut pemenuhan kewajiban atau ganti rugi sesuai KUHPerdata Buku III. Tanggung jawab Pihak Pertama dibatasi sebagaimana disepakati dalam dokumen kerja terkait.\n?denda Keterlambatan pembayaran dikenakan denda {{denda}} per hari atas jumlah yang tertunggak.',
          } }],
      },
      {
        id: 'keadaan', title: { en: 'Force majeure', id: 'Keadaan memaksa' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'Neither party is liable for failure to perform caused by events beyond its reasonable control (force majeure, keadaan memaksa). The affected party notifies the other promptly in writing.',
            id: 'Tidak ada pihak yang bertanggung jawab atas kegagalan pemenuhan kewajiban yang disebabkan oleh peristiwa di luar kendali yang wajar (keadaan memaksa). Pihak yang terdampak wajib segera memberitahukan pihak lain secara tertulis.',
          } }],
      },
      {
        id: 'akhir', title: { en: 'Termination', id: 'Pengakhiran' }, optional: false,
        note: { en: 'Choose whether either party can end the agreement without cause.', id: 'Pilih apakah salah satu pihak dapat mengakhiri tanpa alasan.' },
        variants: [
          { id: 'bebas', label: { en: 'Either party, with notice', id: 'Salah satu pihak, dengan pemberitahuan' },
            text: {
              en: 'Either party may end this agreement by giving written notice of {{pemberitahuan}} days. Work already ordered under a statement of work is paid for up to the termination date.',
              id: 'Salah satu pihak dapat mengakhiri perjanjian ini dengan pemberitahuan tertulis {{pemberitahuan}} hari. Pekerjaan yang sudah dipesan melalui dokumen kerja dibayar hingga tanggal pengakhiran.',
            } },
          { id: 'sebab', label: { en: 'Only for cause', id: 'Hanya karena sebab' },
            text: {
              en: 'Either party may end this agreement only for default by the other party that is not remedied within {{pemberitahuan}} days of written notice of the default.',
              id: 'Salah satu pihak hanya dapat mengakhiri perjanjian ini karena wanprestasi pihak lain yang tidak diperbaiki dalam {{pemberitahuan}} hari sejak pemberitahuan tertulis atas wanprestasi tersebut.',
            } },
        ],
      },
      {
        id: 'sengketa', title: { en: 'Disputes and governing law', id: 'Penyelesaian sengketa dan hukum yang berlaku' }, optional: false,
        variants: [
          { id: 'pengadilan', label: { en: 'District court', id: 'Pengadilan negeri' },
            text: {
              en: 'The parties first settle any dispute by deliberation (musyawarah). If no agreement is reached, the dispute is brought before the District Court (Pengadilan Negeri) at {{kota}}. This agreement is governed by the laws of the Republic of Indonesia.',
              id: 'Para pihak terlebih dahulu menyelesaikan setiap perselisihan secara musyawarah. Apabila tidak tercapai kesepakatan, perselisihan diajukan ke Pengadilan Negeri di {{kota}}. Perjanjian ini tunduk pada hukum Republik Indonesia.',
            } },
          { id: 'arbitrase', label: { en: 'Arbitration', id: 'Arbitrase' },
            text: {
              en: 'The parties first settle any dispute by deliberation (musyawarah). If no agreement is reached, the dispute is settled by arbitration under Law No. 30 of 1999 on Arbitration and Alternative Dispute Resolution. This agreement is governed by the laws of the Republic of Indonesia.',
              id: 'Para pihak terlebih dahulu menyelesaikan setiap perselisihan secara musyawarah. Apabila tidak tercapai kesepakatan, perselisihan diselesaikan melalui arbitrase sesuai Undang-Undang Nomor 30 Tahun 1999 tentang Arbitrase dan Alternatif Penyelesaian Sengketa. Perjanjian ini tunduk pada hukum Republik Indonesia.',
            } },
        ],
      },
    ],
    sources: [KUH, UU_PDP, UU_ARB],
    status: 'draft',
  },
  {
    id: 'sla',
    title: { en: 'Service level agreement', id: 'Perjanjian Tingkat Layanan (SLA)' },
    summary: { en: 'Service targets for uptime and response or resolution time, with service credits.', id: 'Target layanan untuk ketersediaan dan waktu respons atau penyelesaian, dengan kredit layanan.' },
    category: 'services',
    partyLabels: [{ en: 'First Party (Provider)', id: 'Pihak Pertama (Penyedia Layanan)' }, { en: 'Second Party (Customer)', id: 'Pihak Kedua (Pelanggan)' }],
    fields: [
      { key: 'layanan', label: { en: 'Covered service', id: 'Layanan yang dicakup' }, type: 'longtext', required: true },
      { key: 'jamLayanan', label: { en: 'Service hours (e.g. 08.00-17.00 WIB)', id: 'Jam layanan (mis. 08.00-17.00 WIB)' }, type: 'text', required: true },
      { key: 'uptime', label: { en: 'Target availability (%)', id: 'Target ketersediaan layanan (%)' }, type: 'number', required: true },
      { key: 'respon', label: { en: 'Target first response time (hours)', id: 'Target waktu respons awal (jam)' }, type: 'number', required: true },
      { key: 'resolusi', label: { en: 'Target resolution time (hours)', id: 'Target waktu penyelesaian (jam)' }, type: 'number', required: true },
      { key: 'biaya', label: { en: 'Monthly service fee', id: 'Biaya layanan per bulan' }, type: 'money', required: true },
      { key: 'kredit', label: { en: 'Service credit if target missed (% of monthly fee, must be agreed)', id: 'Kredit layanan jika target tidak tercapai (% biaya bulanan, wajib disepakati)' }, type: 'number', hint: { en: 'Not a default. The parties must agree it.', id: 'Bukan standar. Harus disepakati para pihak.' } },
      { key: 'mulai', label: { en: 'Start date', id: 'Tanggal mulai' }, type: 'date', required: true },
      { key: 'lama', label: { en: 'Term (months)', id: 'Jangka waktu (bulan)' }, type: 'number', required: true },
      { key: 'pemberitahuan', label: { en: 'Notice period for termination (days)', id: 'Jangka pemberitahuan pengakhiran (hari)' }, type: 'number', required: true },
      { key: 'pemeliharaan', label: { en: 'Planned maintenance window (optional)', id: 'Jadwal pemeliharaan terencana (opsional)' }, type: 'text' },
    ],
    preamble: [
      PREAMBLE_EN,
      { en: 'This agreement sets the service levels that the First Party commits to deliver.', id: 'Perjanjian ini menetapkan tingkat layanan yang wajib dipenuhi Pihak Pertama.' },
    ],
    clauses: [
      {
        id: 'layanan', title: { en: 'Service', id: 'Layanan' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The First Party provides {{layanan}} to the Second Party during service hours of {{jamLayanan}}, at the service levels set out in this agreement.',
            id: 'Pihak Pertama menyediakan {{layanan}} kepada Pihak Kedua pada jam layanan {{jamLayanan}}, dengan tingkat layanan sebagaimana diatur dalam perjanjian ini.',
          } }],
      },
      {
        id: 'target', title: { en: 'Service targets', id: 'Target layanan' },
        variants: [
          { id: 'bulanan', label: { en: 'Measured monthly', id: 'Diukur bulanan' },
            text: {
              en: 'The availability target is {{uptime}}% per calendar month. The first response target is {{respon}} hours and the resolution target is {{resolusi}} hours from the time a request is received.',
              id: 'Target ketersediaan layanan adalah {{uptime}}% per bulan kalender. Target waktu respons awal adalah {{respon}} jam dan target waktu penyelesaian adalah {{resolusi}} jam sejak permintaan diterima.',
            } },
          { id: 'kuartalan', label: { en: 'Measured quarterly', id: 'Diukur triwulan' },
            text: {
              en: 'The availability target is {{uptime}}% per calendar quarter. The first response target is {{respon}} hours and the resolution target is {{resolusi}} hours from the time a request is received.',
              id: 'Target ketersediaan layanan adalah {{uptime}}% per triwulan kalender. Target waktu respons awal adalah {{respon}} jam dan target waktu penyelesaian adalah {{resolusi}} jam sejak permintaan diterima.',
            } },
        ],
      },
      {
        id: 'pemantauan', title: { en: 'Monitoring and reporting', id: 'Pemantauan dan pelaporan' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The First Party monitors availability, records each outage and each request, and gives the Second Party a periodic report of performance against the targets.',
            id: 'Pihak Pertama memantau ketersediaan, mencatat setiap gangguan dan permintaan, serta memberikan laporan berkala kepada Pihak Kedua mengenai kinerja terhadap target.',
          } }],
      },
      {
        id: 'pemeliharaan', title: { en: 'Planned maintenance', id: 'Pemeliharaan terencana' }, optional: true,
        note: { en: 'Turn off if there is no planned maintenance window.', id: 'Matikan jika tidak ada jadwal pemeliharaan terencana.' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: '?pemeliharaan Planned maintenance is carried out in the window {{pemeliharaan}} and is not counted as an outage.',
            id: '?pemeliharaan Pemeliharaan terencana dilakukan pada jadwal {{pemeliharaan}} dan tidak dihitung sebagai gangguan.',
          } }],
      },
      {
        id: 'biaya', title: { en: 'Fees and service credits', id: 'Biaya dan kredit layanan' }, optional: false,
        note: { en: 'Choose whether service credits apply when targets are missed.', id: 'Pilih apakah kredit layanan berlaku jika target tidak tercapai.' },
        variants: [
          { id: 'kredit', label: { en: 'With service credits', id: 'Dengan kredit layanan' },
            text: {
              en: 'The Second Party pays a monthly fee of {{biaya}}. If a target is missed in a period, the Second Party receives a service credit of {{kredit}}% of the monthly fee for that period.',
              id: 'Pihak Kedua membayar biaya layanan bulanan sebesar {{biaya}}. Apabila suatu target tidak tercapai dalam satu periode, Pihak Kedua berhak atas kredit layanan sebesar {{kredit}}% dari biaya bulanan untuk periode tersebut.',
            } },
          { id: 'tanpa-kredit', label: { en: 'Fee only, no credits', id: 'Biaya saja, tanpa kredit' },
            text: {
              en: 'The Second Party pays a monthly fee of {{biaya}}. Missed targets are reviewed by the parties in good faith, without service credits.',
              id: 'Pihak Kedua membayar biaya layanan bulanan sebesar {{biaya}}. Target yang tidak tercapai ditinjau oleh para pihak dengan itikad baik, tanpa kredit layanan.',
            } },
        ],
      },
      {
        id: 'pengecualian', title: { en: 'Exclusions', id: 'Pengecualian' },
        variants: [{ id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'Targets do not apply to outages caused by the Second Party, by third parties outside the First Party\'s control, or by force majeure.',
            id: 'Target tidak berlaku untuk gangguan yang disebabkan oleh Pihak Kedua, pihak ketiga di luar kendali Pihak Pertama, atau keadaan memaksa.',
          } }],
      },
      {
        id: 'jangka', title: { en: 'Term', id: 'Jangka waktu' }, optional: false,
        note: { en: 'Choose a fixed term, or automatic renewal.', id: 'Pilih jangka waktu tetap, atau perpanjangan otomatis.' },
        variants: [
          { id: 'tetap', label: { en: 'Fixed term', id: 'Jangka tetap' },
            text: {
              en: 'This agreement takes effect on {{mulai}} and lasts for {{lama}} months.',
              id: 'Perjanjian ini berlaku mulai {{mulai}} dan berlangsung selama {{lama}} bulan.',
            } },
          { id: 'perpanjang', label: { en: 'Renews automatically', id: 'Diperpanjang otomatis' },
            text: {
              en: 'This agreement takes effect on {{mulai}} for {{lama}} months and renews automatically for periods of the same length unless either party gives notice of termination.',
              id: 'Perjanjian ini berlaku mulai {{mulai}} selama {{lama}} bulan dan diperpanjang otomatis untuk periode yang sama, kecuali salah satu pihak memberitahukan pengakhiran.',
            } },
        ],
      },
      {
        id: 'akhir', title: { en: 'Termination', id: 'Pengakhiran' }, optional: false,
        variants: [
          { id: 'bebas', label: { en: 'Either party, with notice', id: 'Salah satu pihak, dengan pemberitahuan' },
            text: {
              en: 'Either party may end this agreement by giving written notice of {{pemberitahuan}} days.',
              id: 'Salah satu pihak dapat mengakhiri perjanjian ini dengan pemberitahuan tertulis {{pemberitahuan}} hari.',
            } },
          { id: 'sebab', label: { en: 'Only for cause', id: 'Hanya karena sebab' },
            text: {
              en: 'Either party may end this agreement only if the other party repeatedly misses the targets and does not remedy the failure within {{pemberitahuan}} days of written notice.',
              id: 'Salah satu pihak hanya dapat mengakhiri perjanjian ini apabila pihak lain berulang kali gagal memenuhi target dan tidak memperbaikinya dalam {{pemberitahuan}} hari sejak pemberitahuan tertulis.',
            } },
        ],
      },
      {
        id: 'sengketa', title: { en: 'Disputes and governing law', id: 'Penyelesaian sengketa dan hukum yang berlaku' }, optional: false,
        variants: [
          { id: 'pengadilan', label: { en: 'District court', id: 'Pengadilan negeri' },
            text: {
              en: 'The parties first settle any dispute by deliberation (musyawarah). If no agreement is reached, the dispute is brought before the District Court (Pengadilan Negeri) at {{kota}}. This agreement is governed by the laws of the Republic of Indonesia.',
              id: 'Para pihak terlebih dahulu menyelesaikan setiap perselisihan secara musyawarah. Apabila tidak tercapai kesepakatan, perselisihan diajukan ke Pengadilan Negeri di {{kota}}. Perjanjian ini tunduk pada hukum Republik Indonesia.',
            } },
          { id: 'arbitrase', label: { en: 'Arbitration', id: 'Arbitrase' },
            text: {
              en: 'The parties first settle any dispute by deliberation (musyawarah). If no agreement is reached, the dispute is settled by arbitration under Law No. 30 of 1999 on Arbitration and Alternative Dispute Resolution. This agreement is governed by the laws of the Republic of Indonesia.',
              id: 'Para pihak terlebih dahulu menyelesaikan setiap perselisihan secara musyawarah. Apabila tidak tercapai kesepakatan, perselisihan diselesaikan melalui arbitrase sesuai Undang-Undang Nomor 30 Tahun 1999 tentang Arbitrase dan Alternatif Penyelesaian Sengketa. Perjanjian ini tunduk pada hukum Republik Indonesia.',
            } },
        ],
      },
    ],
    sources: [KUH, UU_ARB],
    status: 'draft',
  },
]
