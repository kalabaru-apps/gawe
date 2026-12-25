import type { AgreementTemplate } from '../engine.ts'

// Group A: employment, lease and lending. Drafts only; a licensed advocate must review before use.
export const GROUP_A_AGREEMENTS: AgreementTemplate[] = [
  {
    id: 'pkwt',
    title: { en: 'Fixed-term employment contract (PKWT)', id: 'Perjanjian Kerja Waktu Tertentu (PKWT)' },
    summary: {
      en: 'Fixed-term employment contract for a defined job, under Indonesian labour law.',
      id: 'Perjanjian kerja untuk pekerjaan tertentu dengan jangka waktu tetap, sesuai hukum ketenagakerjaan Indonesia.',
    },
    category: 'employment',
    partyLabels: [
      { en: 'First Party (Employer)', id: 'Pihak Pertama (Pemberi Kerja)' },
      { en: 'Second Party (Worker)', id: 'Pihak Kedua (Pekerja)' },
    ],
    fields: [
      { key: 'jabatan', label: { en: 'Job title', id: 'Jabatan' }, type: 'text', required: true },
      { key: 'uraian', label: { en: 'Scope of work', id: 'Uraian pekerjaan' }, type: 'longtext', required: true },
      { key: 'mulai', label: { en: 'Start date', id: 'Tanggal mulai' }, type: 'date', required: true },
      { key: 'selesai', label: { en: 'End date', id: 'Tanggal berakhir' }, type: 'date', required: true },
      { key: 'upah', label: { en: 'Monthly wage', id: 'Upah per bulan' }, type: 'money', required: true },
      { key: 'tunjangan', label: { en: 'Allowances per month', id: 'Tunjangan per bulan' }, type: 'money' },
      { key: 'kompensasi', label: { en: 'Contract compensation, if any', id: 'Uang kompensasi, jika ada' }, type: 'money' },
    ],
    preamble: [{
      en: 'The parties below agree to a fixed-term employment relationship on the terms that follow.',
      id: 'Para pihak di bawah ini sepakat mengadakan hubungan kerja waktu tertentu dengan syarat sebagai berikut.',
    }],
    clauses: [
      {
        id: 'objek',
        title: { en: 'Scope of work', id: 'Pekerjaan dan jabatan' },
        variants: [
          {
            id: 'tunggal', label: { en: 'Single project', id: 'Pekerjaan tertentu' },
            text: {
              en: 'The Worker is engaged as {{jabatan}} to carry out this specific work: {{uraian}}. The work is temporary and ends when it is completed.',
              id: 'Pekerja dipekerjakan sebagai {{jabatan}} untuk melaksanakan pekerjaan tertentu berikut: {{uraian}}. Pekerjaan ini bersifat sementara dan berakhir setelah selesai.',
            },
          },
          {
            id: 'musiman', label: { en: 'Seasonal or one-off work', id: 'Pekerjaan musiman atau sekali selesai' },
            text: {
              en: 'The Worker is engaged as {{jabatan}} for seasonal or one-off work: {{uraian}}.',
              id: 'Pekerja dipekerjakan sebagai {{jabatan}} untuk pekerjaan yang bersifat musiman atau sekali selesai, yaitu: {{uraian}}.',
            },
          },
        ],
      },
      {
        id: 'jangka',
        title: { en: 'Term', id: 'Jangka waktu' },
        variants: [
          {
            id: 'tetap', label: { en: 'Fixed end date', id: 'Tanggal berakhir tetap' },
            text: {
              en: 'This agreement runs from {{mulai}} to {{selesai}}. Any extension must be agreed in writing and must not exceed the maximum term set by labour regulations.',
              id: 'Perjanjian ini berlaku dari {{mulai}} sampai {{selesai}}. Perpanjangan harus disepakati secara tertulis dan tidak melebihi batas maksimum yang ditetapkan peraturan ketenagakerjaan.',
            },
          },
          {
            id: 'selesai_kerja', label: { en: 'Ends on completion of work', id: 'Berakhir saat pekerjaan selesai' },
            text: {
              en: 'This agreement starts on {{mulai}} and ends at {{selesai}} or when the work in {{ref:objek}} is completed, whichever comes first.',
              id: 'Perjanjian ini mulai berlaku {{mulai}} dan berakhir pada {{selesai}} atau saat pekerjaan dalam {{ref:objek}} selesai, mana yang lebih dahulu.',
            },
          },
        ],
      },
      {
        id: 'upah',
        title: { en: 'Wage and allowances', id: 'Upah dan tunjangan' },
        variants: [
          {
            id: 'bulanan', label: { en: 'Monthly by bank transfer', id: 'Bulanan melalui transfer' },
            text: {
              en: 'The Worker receives a wage of {{upah}} per month, paid by bank transfer to the Worker account.\n?tunjangan Allowances of {{tunjangan}} per month are paid together with the wage.',
              id: 'Pekerja berhak atas upah {{upah}} per bulan, dibayar melalui transfer ke rekening Pekerja.\n?tunjangan Tunjangan sebesar {{tunjangan}} per bulan dibayarkan bersama upah.',
            },
          },
          {
            id: 'lembur', label: { en: 'Wage plus overtime', id: 'Upah tetap ditambah lembur' },
            text: {
              en: 'The Worker receives a fixed wage of {{upah}} per month. Overtime is paid as required by labour regulations, together with the wage of the same month.',
              id: 'Pekerja berhak atas upah tetap {{upah}} per bulan. Kerja lembur dibayar sesuai peraturan ketenagakerjaan, bersama upah bulan yang bersangkutan.',
            },
          },
          {
            id: 'kompensasi', label: { en: 'Wage plus contract compensation', id: 'Upah ditambah uang kompensasi' },
            text: {
              en: 'The Worker receives a wage of {{upah}} per month.\n?kompensasi Contract compensation of {{kompensasi}} is paid when this agreement ends, as required by PP No. 35 Tahun 2021.',
              id: 'Pekerja berhak atas upah {{upah}} per bulan.\n?kompensasi Uang kompensasi sebesar {{kompensasi}} dibayarkan saat perjanjian berakhir, sesuai PP No. 35 Tahun 2021.',
            },
          },
        ],
      },
      {
        id: 'kewajiban',
        title: { en: 'Rights and obligations', id: 'Hak dan kewajiban' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The Worker must perform the work in good faith and follow reasonable instructions. The Employer must provide safe working conditions and register the Worker in the social security programme required by law.',
            id: 'Pekerja wajib melaksanakan pekerjaan dengan itikad baik dan mengikuti petunjuk kerja yang wajar. Pemberi Kerja wajib menyediakan kondisi kerja yang aman dan mendaftarkan Pekerja pada program jaminan sosial sesuai peraturan perundang-undangan.',
          },
        }],
      },
      {
        id: 'pengakhiran',
        title: { en: 'Early termination', id: 'Pengakhiran sebelum waktunya' },
        variants: [
          {
            id: 'bersama', label: { en: 'By mutual agreement', id: 'Kesepakatan bersama' },
            text: {
              en: 'This agreement may end early by written agreement of both parties. Wages and other rights accrued up to the end date remain payable.',
              id: 'Perjanjian ini dapat diakhiri lebih awal atas kesepakatan tertulis kedua belah pihak. Upah dan hak lain yang timbul sampai tanggal pengakhiran tetap wajib dibayar.',
            },
          },
          {
            id: 'pemberitahuan', label: { en: 'Notice by either party', id: 'Dengan pemberitahuan' },
            text: {
              en: 'Either party may end this agreement early by written notice. If the Employer ends it before the term, the Employer must pay the remaining wages for the contract period, as provided by labour regulations.',
              id: 'Salah satu pihak dapat mengakhiri perjanjian lebih awal dengan pemberitahuan tertulis. Jika Pemberi Kerja mengakhirinya sebelum waktunya, Pemberi Kerja wajib membayar sisa upah sampai akhir jangka waktu, sesuai peraturan ketenagakerjaan.',
            },
          },
          {
            id: 'wanprestasi', label: { en: 'For breach', id: 'Karena wanprestasi' },
            text: {
              en: 'If either party fails to perform its obligations under {{ref:kewajiban}} and does not remedy it after a written warning, the other party may end this agreement. The right to claim damages under KUHPerdata Buku III remains.',
              id: 'Jika salah satu pihak tidak memenuhi kewajibannya sebagaimana dalam {{ref:kewajiban}} dan tidak memperbaikinya setelah diberi peringatan tertulis, pihak lain dapat mengakhiri perjanjian. Hak menuntut ganti rugi menurut KUHPerdata Buku III tetap berlaku.',
            },
          },
        ],
      },
      {
        id: 'force_majeure',
        title: { en: 'Force majeure', id: 'Keadaan memaksa' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'Neither party is liable for delay or failure caused by force majeure beyond its control, such as natural disaster or a government order. The affected party must notify the other party in writing without delay.',
            id: 'Para pihak tidak bertanggung jawab atas keterlambatan atau kegagalan pemenuhan kewajiban akibat keadaan memaksa di luar kendali, seperti bencana alam atau kebijakan pemerintah. Pihak yang terdampak wajib memberitahukan pihak lain secara tertulis tanpa penundaan.',
          },
        }],
      },
      {
        id: 'sengketa',
        title: { en: 'Dispute resolution', id: 'Penyelesaian perselisihan' },
        variants: [
          {
            id: 'phi', label: { en: 'Deliberation, then labour court', id: 'Musyawarah, lalu Pengadilan Hubungan Industrial' },
            text: {
              en: 'Disputes are first settled by deliberation. If no agreement is reached, they are settled through the Industrial Relations Court at the district court in {{kota}}, under labour law.',
              id: 'Perselisihan diselesaikan terlebih dahulu secara musyawarah. Jika tidak tercapai mufakat, perselisihan diselesaikan melalui Pengadilan Hubungan Industrial pada Pengadilan Negeri di wilayah {{kota}}, sesuai peraturan ketenagakerjaan.',
            },
          },
          {
            id: 'mediasi', label: { en: 'Deliberation, mediation, then court', id: 'Musyawarah, mediasi, lalu pengadilan' },
            text: {
              en: 'Disputes are first settled by deliberation. If that fails, the parties attempt industrial relations mediation with an agreed mediator. If mediation fails, the dispute goes to the Industrial Relations Court in {{kota}}.',
              id: 'Perselisihan diselesaikan terlebih dahulu secara musyawarah. Jika gagal, para pihak menempuh mediasi hubungan industrial dengan mediator yang disepakati. Jika mediasi gagal, perselisihan diajukan ke Pengadilan Hubungan Industrial di wilayah {{kota}}.',
            },
          },
        ],
      },
      {
        id: 'hukum',
        title: { en: 'Governing law and closing', id: 'Hukum yang berlaku dan penutup' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'This agreement is governed by the laws of the Republic of Indonesia, including UU No. 13 Tahun 2003 on Manpower, PP No. 35 Tahun 2021 and KUHPerdata Buku III.\nThis agreement is signed at {{kota}} on {{tanggal}}, in two copies that have equal force.',
            id: 'Perjanjian ini tunduk pada hukum Republik Indonesia, termasuk UU No. 13 Tahun 2003 tentang Ketenagakerjaan, PP No. 35 Tahun 2021, dan KUHPerdata Buku III.\nPerjanjian ini dibuat dan ditandatangani di {{kota}} pada {{tanggal}}, dalam dua rangkap yang masing-masing berlaku sama.',
          },
        }],
      },
    ],
    sources: [
      { title: 'UU No. 13 Tahun 2003 tentang Ketenagakerjaan', note: 'draft, verify with a licensed advocate' },
      { title: 'PP No. 35 Tahun 2021 tentang Perjanjian Kerja Waktu Tertentu, Alih Daya, Waktu Kerja dan Istirahat, dan PHK', note: 'draft, verify with a licensed advocate' },
    ],
    status: 'draft',
  },
  {
    id: 'pkwtt',
    title: { en: 'Permanent employment contract (PKWTT)', id: 'Perjanjian Kerja Waktu Tidak Tertentu (PKWTT)' },
    summary: {
      en: 'Open-ended employment contract with probation and termination terms, under Indonesian labour law.',
      id: 'Perjanjian kerja tanpa jangka waktu tertentu, dengan masa percobaan dan ketentuan pengakhiran, sesuai hukum ketenagakerjaan Indonesia.',
    },
    category: 'employment',
    partyLabels: [
      { en: 'First Party (Employer)', id: 'Pihak Pertama (Pemberi Kerja)' },
      { en: 'Second Party (Worker)', id: 'Pihak Kedua (Pekerja)' },
    ],
    fields: [
      { key: 'jabatan', label: { en: 'Job title', id: 'Jabatan' }, type: 'text', required: true },
      { key: 'uraian', label: { en: 'Scope of work', id: 'Uraian pekerjaan' }, type: 'longtext', required: true },
      { key: 'mulai', label: { en: 'Start date', id: 'Tanggal mulai kerja' }, type: 'date', required: true },
      { key: 'upah', label: { en: 'Monthly wage', id: 'Upah per bulan' }, type: 'money', required: true },
      { key: 'tunjangan', label: { en: 'Allowances per month', id: 'Tunjangan per bulan' }, type: 'money' },
    ],
    preamble: [{
      en: 'The parties below agree to an employment relationship of indefinite duration on the terms that follow.',
      id: 'Para pihak di bawah ini sepakat mengadakan hubungan kerja tanpa jangka waktu tertentu dengan syarat sebagai berikut.',
    }],
    clauses: [
      {
        id: 'objek',
        title: { en: 'Position and duties', id: 'Jabatan dan tugas' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The Worker is employed as {{jabatan}}. Duties include: {{uraian}}. The Employer may reasonably adjust these duties in line with the position.',
            id: 'Pekerja dipekerjakan sebagai {{jabatan}}. Tugas meliputi: {{uraian}}. Pemberi Kerja dapat menyesuaikan tugas secara wajar sesuai jabatan tersebut.',
          },
        }],
      },
      {
        id: 'percobaan',
        title: { en: 'Probation', id: 'Masa percobaan' },
        variants: [
          {
            id: 'tiga', label: { en: 'Three months', id: 'Tiga bulan' },
            text: {
              en: 'The Worker serves a probation period of up to three months from {{mulai}}, as allowed by UU No. 13 Tahun 2003. Wages during probation are {{upah}} per month.',
              id: 'Pekerja menjalani masa percobaan paling lama tiga bulan sejak {{mulai}}, sesuai UU No. 13 Tahun 2003. Selama masa percobaan, upah Pekerja sebesar {{upah}} per bulan.',
            },
          },
          {
            id: 'pendek', label: { en: 'Shorter period', id: 'Lebih singkat' },
            text: {
              en: 'The Worker serves a probation period of the length agreed in writing by the parties, starting {{mulai}}, not exceeding the limit set by law.',
              id: 'Pekerja menjalani masa percobaan selama jangka waktu yang disepakati tertulis, dimulai {{mulai}}, dan tidak melebihi batas yang ditetapkan undang-undang.',
            },
          },
          {
            id: 'tanpa', label: { en: 'No probation', id: 'Tanpa masa percobaan' },
            text: {
              en: 'The parties agree there is no probation period. The employment relationship starts on {{mulai}}.',
              id: 'Para pihak sepakat tidak ada masa percobaan. Hubungan kerja berlaku sejak {{mulai}}.',
            },
          },
        ],
      },
      {
        id: 'upah',
        title: { en: 'Wage and allowances', id: 'Upah dan tunjangan' },
        variants: [
          {
            id: 'bulanan', label: { en: 'Monthly by bank transfer', id: 'Bulanan melalui transfer' },
            text: {
              en: 'The Worker receives a wage of {{upah}} per month, paid by bank transfer.\n?tunjangan Allowances of {{tunjangan}} per month are paid together with the wage.',
              id: 'Pekerja berhak atas upah {{upah}} per bulan, dibayar melalui transfer ke rekening Pekerja.\n?tunjangan Tunjangan sebesar {{tunjangan}} per bulan dibayarkan bersama upah.',
            },
          },
          {
            id: 'lembur', label: { en: 'Wage plus overtime', id: 'Upah tetap ditambah lembur' },
            text: {
              en: 'The Worker receives a fixed wage of {{upah}} per month. Overtime is paid as required by labour regulations, together with the wage of the same month.',
              id: 'Pekerja berhak atas upah tetap {{upah}} per bulan. Kerja lembur dibayar sesuai peraturan ketenagakerjaan, bersama upah bulan yang bersangkutan.',
            },
          },
        ],
      },
      {
        id: 'kewajiban',
        title: { en: 'Rights and obligations', id: 'Hak dan kewajiban' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The Worker must perform the work in good faith, follow reasonable instructions and keep company information confidential. The Employer must provide safe working conditions, pay wages on time and register the Worker in the social security programme required by law.',
            id: 'Pekerja wajib melaksanakan pekerjaan dengan itikad baik, mengikuti petunjuk kerja yang wajar, dan menjaga kerahasiaan informasi perusahaan. Pemberi Kerja wajib menyediakan kondisi kerja yang aman, membayar upah tepat waktu, dan mendaftarkan Pekerja pada program jaminan sosial sesuai peraturan.',
          },
        }],
      },
      {
        id: 'pengakhiran',
        title: { en: 'Termination', id: 'Pemutusan hubungan kerja' },
        variants: [
          {
            id: 'resign', label: { en: 'Resignation by the Worker', id: 'Pengunduran diri Pekerja' },
            text: {
              en: 'The Worker may resign by written notice to the Employer, as provided by UU No. 13 Tahun 2003. The Employer must pay all wages and rights that are still owed.',
              id: 'Pekerja dapat mengundurkan diri dengan pemberitahuan tertulis kepada Pemberi Kerja, sesuai UU No. 13 Tahun 2003. Pemberi Kerja wajib membayar upah dan hak lain yang masih terutang.',
            },
          },
          {
            id: 'phk', label: { en: 'Dismissal by the Employer', id: 'PHK oleh Pemberi Kerja' },
            text: {
              en: 'Dismissal may only be made for a lawful reason and through the procedure in UU No. 13 Tahun 2003 and PP No. 35 Tahun 2021. The Worker is entitled to severance, service pay and compensation of rights as set by those rules.',
              id: 'Pemutusan hubungan kerja hanya dapat dilakukan atas alasan yang sah dan melalui prosedur dalam UU No. 13 Tahun 2003 dan PP No. 35 Tahun 2021. Pekerja berhak atas uang pesangon, uang penghargaan masa kerja, dan uang penggantian hak sesuai ketentuan tersebut.',
            },
          },
          {
            id: 'pensiun', label: { en: 'Retirement', id: 'Pensiun' },
            text: {
              en: 'The employment relationship ends when the Worker reaches the retirement age set by the Employer, with pension and other rights under law and the agreement of the parties.',
              id: 'Hubungan kerja berakhir ketika Pekerja mencapai usia pensiun yang berlaku di Pemberi Kerja, dengan hak pensiun dan hak lain sesuai peraturan perundang-undangan dan kesepakatan para pihak.',
            },
          },
        ],
      },
      {
        id: 'sengketa',
        title: { en: 'Dispute resolution', id: 'Penyelesaian perselisihan' },
        variants: [
          {
            id: 'phi', label: { en: 'Deliberation, then labour court', id: 'Musyawarah, lalu Pengadilan Hubungan Industrial' },
            text: {
              en: 'Disputes are first settled by deliberation. If no agreement is reached, they are settled through the Industrial Relations Court at the district court in {{kota}}, under labour law.',
              id: 'Perselisihan diselesaikan terlebih dahulu secara musyawarah. Jika tidak tercapai mufakat, perselisihan diselesaikan melalui Pengadilan Hubungan Industrial pada Pengadilan Negeri di wilayah {{kota}}, sesuai peraturan ketenagakerjaan.',
            },
          },
          {
            id: 'mediasi', label: { en: 'Deliberation, mediation, then court', id: 'Musyawarah, mediasi, lalu pengadilan' },
            text: {
              en: 'Disputes are first settled by deliberation. If that fails, the parties attempt industrial relations mediation with an agreed mediator. If mediation fails, the dispute goes to the Industrial Relations Court in {{kota}}.',
              id: 'Perselisihan diselesaikan terlebih dahulu secara musyawarah. Jika gagal, para pihak menempuh mediasi hubungan industrial dengan mediator yang disepakati. Jika mediasi gagal, perselisihan diajukan ke Pengadilan Hubungan Industrial di wilayah {{kota}}.',
            },
          },
        ],
      },
      {
        id: 'hukum',
        title: { en: 'Governing law and closing', id: 'Hukum yang berlaku dan penutup' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'This agreement is governed by the laws of the Republic of Indonesia, including UU No. 13 Tahun 2003 on Manpower and PP No. 35 Tahun 2021.\nThis agreement is signed at {{kota}} on {{tanggal}}, in two copies that have equal force.',
            id: 'Perjanjian ini tunduk pada hukum Republik Indonesia, termasuk UU No. 13 Tahun 2003 tentang Ketenagakerjaan dan PP No. 35 Tahun 2021.\nPerjanjian ini dibuat dan ditandatangani di {{kota}} pada {{tanggal}}, dalam dua rangkap yang masing-masing berlaku sama.',
          },
        }],
      },
    ],
    sources: [
      { title: 'UU No. 13 Tahun 2003 tentang Ketenagakerjaan', note: 'draft, verify with a licensed advocate' },
      { title: 'PP No. 35 Tahun 2021 tentang Perjanjian Kerja Waktu Tertentu, Alih Daya, Waktu Kerja dan Istirahat, dan PHK', note: 'draft, verify with a licensed advocate' },
    ],
    status: 'draft',
  },
  {
    id: 'sewa-properti',
    title: { en: 'Property lease agreement', id: 'Perjanjian Sewa Properti' },
    summary: {
      en: 'Lease of a property for a fixed period, with rent, deposit and renewal terms.',
      id: 'Sewa properti untuk jangka waktu tertentu, dengan harga sewa, uang jaminan, dan ketentuan perpanjangan.',
    },
    category: 'lease-contract',
    partyLabels: [
      { en: 'Lessor', id: 'Pihak Pertama (Pemberi Sewa)' },
      { en: 'Lessee', id: 'Pihak Kedua (Penyewa)' },
    ],
    fields: [
      { key: 'objek', label: { en: 'Property address', id: 'Alamat objek sewa' }, type: 'longtext', required: true },
      { key: 'peruntukan', label: { en: 'Intended use', id: 'Peruntukan' }, type: 'text' },
      { key: 'sewa', label: { en: 'Rent per payment period', id: 'Harga sewa per periode pembayaran' }, type: 'money', required: true },
      { key: 'mulai', label: { en: 'Start date', id: 'Tanggal mulai' }, type: 'date', required: true },
      { key: 'lama', label: { en: 'Duration (months)', id: 'Jangka waktu (bulan)' }, type: 'number', required: true },
      { key: 'jaminan', label: { en: 'Deposit', id: 'Uang jaminan' }, type: 'money' },
      { key: 'denda', label: { en: 'Late-payment penalty (%), must be agreed by both parties', id: 'Denda keterlambatan (%), wajib disepakati para pihak' }, type: 'number' },
    ],
    preamble: [{
      en: 'The parties below agree to the lease of the property on the terms that follow.',
      id: 'Para pihak di bawah ini sepakat atas sewa objek properti dengan syarat sebagai berikut.',
    }],
    clauses: [
      {
        id: 'objek',
        title: { en: 'Leased property', id: 'Objek sewa' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The Lessor leases to the Lessee the property at {{objek}}.\n?peruntukan Intended use: {{peruntukan}}.\nThe Lessee may not sublet or transfer the property without the written consent of the Lessor.',
            id: 'Pihak Pertama menyewakan kepada Pihak Kedua properti di {{objek}}.\n?peruntukan Peruntukan: {{peruntukan}}.\nPihak Kedua tidak boleh menyewakan kembali atau mengalihkan objek sewa tanpa persetujuan tertulis Pihak Pertama.',
          },
        }],
      },
      {
        id: 'jangka',
        title: { en: 'Term', id: 'Jangka waktu' },
        variants: [
          {
            id: 'tetap', label: { en: 'Fixed term, ends automatically', id: 'Jangka tetap, berakhir otomatis' },
            text: {
              en: 'The lease runs for {{lama}} months from {{mulai}} and ends automatically at the end of that period.',
              id: 'Sewa berlaku selama {{lama}} bulan sejak {{mulai}} dan berakhir dengan sendirinya setelah jangka waktu tersebut.',
            },
          },
          {
            id: 'perpanjang', label: { en: 'Renewal by new written agreement', id: 'Perpanjangan dengan perjanjian tertulis baru' },
            text: {
              en: 'The lease runs for {{lama}} months from {{mulai}}. It may be renewed only by a new written agreement signed by both parties before it ends.',
              id: 'Sewa berlaku selama {{lama}} bulan sejak {{mulai}}. Perpanjangan hanya dapat dilakukan dengan perjanjian tertulis baru yang ditandatangani kedua pihak sebelum sewa berakhir.',
            },
          },
          {
            id: 'otomatis', label: { en: 'Automatic renewal unless notice', id: 'Diperpanjang otomatis kecuali ada pemberitahuan' },
            text: {
              en: 'The lease runs for {{lama}} months from {{mulai}} and renews automatically for the same period unless either party gives written notice before it ends that it will not renew.',
              id: 'Sewa berlaku selama {{lama}} bulan sejak {{mulai}} dan diperpanjang otomatis untuk jangka waktu yang sama, kecuali salah satu pihak memberitahukan secara tertulis sebelum sewa berakhir bahwa sewa tidak diperpanjang.',
            },
          },
        ],
      },
      {
        id: 'pembayaran',
        title: { en: 'Rent payment', id: 'Pembayaran sewa' },
        variants: [
          {
            id: 'bulanan', label: { en: 'Monthly in advance', id: 'Bulanan di muka' },
            text: {
              en: 'The Lessee pays rent of {{sewa}} each month, in advance, by bank transfer to the Lessor account.\n?denda Late payment is subject to a penalty of {{denda}} percent of the overdue amount, as agreed by the parties.',
              id: 'Pihak Kedua membayar sewa sebesar {{sewa}} setiap bulan di muka, melalui transfer ke rekening Pihak Pertama.\n?denda Atas keterlambatan pembayaran dikenakan denda sebesar {{denda}} persen dari jumlah yang terlambat, sebagaimana disepakati para pihak.',
            },
          },
          {
            id: 'tahunan', label: { en: 'Yearly in advance', id: 'Tahunan di muka' },
            text: {
              en: 'The Lessee pays rent of {{sewa}} for each year, in advance, by bank transfer to the Lessor account.\n?denda Late payment is subject to a penalty of {{denda}} percent of the overdue amount, as agreed by the parties.',
              id: 'Pihak Kedua membayar sewa sebesar {{sewa}} untuk setiap tahun di muka, melalui transfer ke rekening Pihak Pertama.\n?denda Atas keterlambatan pembayaran dikenakan denda sebesar {{denda}} persen dari jumlah yang terlambat, sebagaimana disepakati para pihak.',
            },
          },
        ],
      },
      {
        id: 'jaminan',
        title: { en: 'Deposit', id: 'Uang jaminan' },
        optional: true,
        note: { en: 'Switch off if there is no deposit.', id: 'Matikan jika tidak ada uang jaminan.' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The Lessee pays a deposit of {{jaminan}} to the Lessor. After the lease ends and the property is returned in good condition, the deposit is refunded less any damage the Lessee caused.',
            id: 'Pihak Kedua menyerahkan uang jaminan sebesar {{jaminan}} kepada Pihak Pertama. Setelah sewa berakhir dan objek sewa dikembalikan dalam kondisi baik, uang jaminan dikembalikan setelah dikurangi kerusakan yang menjadi tanggung jawab Pihak Kedua.',
          },
        }],
      },
      {
        id: 'kewajiban',
        title: { en: 'Maintenance and utilities', id: 'Perawatan dan utilitas' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The Lessee keeps the property in good condition and pays electricity, water and other utilities it uses. The Lessee may not make structural changes without written consent.\nThe Lessor ensures quiet enjoyment of the property and repairs damage not caused by the Lessee.',
            id: 'Pihak Kedua wajib merawat objek sewa dan membayar listrik, air, serta utilitas lain yang digunakannya. Pihak Kedua tidak boleh mengubah struktur bangunan tanpa persetujuan tertulis.\nPihak Pertama wajib menjamin Pihak Kedua dapat menikmati objek sewa dan memperbaiki kerusakan yang bukan disebabkan Pihak Kedua.',
          },
        }],
      },
      {
        id: 'pengakhiran',
        title: { en: 'Early termination', id: 'Pengakhiran sebelum waktunya' },
        variants: [
          {
            id: 'bersama', label: { en: 'By mutual agreement', id: 'Kesepakatan bersama' },
            text: {
              en: 'The lease may end early by written agreement of both parties. Rent paid for the period after the end date is refunded only as the written agreement states.',
              id: 'Sewa dapat diakhiri sebelum waktunya atas kesepakatan tertulis kedua pihak. Uang sewa untuk periode setelah tanggal pengakhiran dikembalikan hanya sesuai kesepakatan tertulis tersebut.',
            },
          },
          {
            id: 'pemberitahuan', label: { en: 'With written notice', id: 'Dengan pemberitahuan tertulis' },
            text: {
              en: 'Either party may end the lease early by written notice to the other party. Rent already paid is not refunded to the Lessee unless the parties agree otherwise.',
              id: 'Salah satu pihak dapat mengakhiri sewa sebelum waktunya dengan pemberitahuan tertulis kepada pihak lain. Uang sewa yang sudah dibayar tidak dikembalikan kepada Pihak Kedua, kecuali disepakati lain.',
            },
          },
          {
            id: 'wanprestasi', label: { en: 'For breach', id: 'Karena wanprestasi' },
            text: {
              en: 'If the Lessee does not pay as set out in {{ref:pembayaran}} or breaks other terms and does not fix it after a written warning, the Lessor may end the lease and take back the property. Damages under KUHPerdata Buku III remain available.',
              id: 'Jika Pihak Kedua tidak membayar sewa sesuai {{ref:pembayaran}} atau melanggar syarat lain dan tidak memperbaikinya setelah diberi peringatan tertulis, Pihak Pertama dapat mengakhiri sewa dan mengambil kembali objek sewa. Hak menuntut ganti rugi menurut KUHPerdata Buku III tetap berlaku.',
            },
          },
        ],
      },
      {
        id: 'sengketa',
        title: { en: 'Dispute resolution', id: 'Penyelesaian perselisihan' },
        variants: [
          {
            id: 'pengadilan', label: { en: 'Deliberation, then district court', id: 'Musyawarah, lalu Pengadilan Negeri' },
            text: {
              en: 'Disputes are first settled by deliberation. If no agreement is reached, they are settled through the district court in {{kota}}.',
              id: 'Perselisihan diselesaikan terlebih dahulu secara musyawarah. Jika tidak tercapai mufakat, perselisihan diselesaikan melalui Pengadilan Negeri di wilayah {{kota}}.',
            },
          },
          {
            id: 'mediasi', label: { en: 'Deliberation, mediation, then court', id: 'Musyawarah, mediasi, lalu pengadilan' },
            text: {
              en: 'Disputes are first settled by deliberation, then by mediation with an agreed mediator. If mediation fails, they are settled through the district court in {{kota}}.',
              id: 'Perselisihan diselesaikan terlebih dahulu secara musyawarah, kemudian melalui mediasi dengan mediator yang disepakati. Jika mediasi gagal, perselisihan diselesaikan melalui Pengadilan Negeri di wilayah {{kota}}.',
            },
          },
        ],
      },
      {
        id: 'hukum',
        title: { en: 'Governing law and closing', id: 'Hukum yang berlaku dan penutup' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'This agreement is governed by the laws of the Republic of Indonesia, including KUHPerdata Buku III.\nThis agreement is signed at {{kota}} on {{tanggal}}, in two copies that have equal force.',
            id: 'Perjanjian ini tunduk pada hukum Republik Indonesia, termasuk KUHPerdata Buku III.\nPerjanjian ini dibuat dan ditandatangani di {{kota}} pada {{tanggal}}, dalam dua rangkap yang masing-masing berlaku sama.',
          },
        }],
      },
    ],
    sources: [
      { title: 'KUHPerdata Buku III (perjanjian)', note: 'draft, verify with a licensed advocate' },
    ],
    status: 'draft',
  },
  {
    id: 'utang-piutang',
    title: { en: 'Loan agreement (utang-piutang)', id: 'Perjanjian Utang-Piutang' },
    summary: {
      en: 'Simple private loan between two people or companies, with repayment, interest and default terms.',
      id: 'Perjanjian pinjaman sederhana antara dua orang atau badan usaha, dengan ketentuan pengembalian, bunga, dan wanprestasi.',
    },
    category: 'lending',
    partyLabels: [
      { en: 'First Party (Lender)', id: 'Pihak Pertama (Pemberi Pinjaman)' },
      { en: 'Second Party (Borrower)', id: 'Pihak Kedua (Peminjam)' },
    ],
    fields: [
      { key: 'pokok', label: { en: 'Principal amount', id: 'Jumlah pokok pinjaman' }, type: 'money', required: true },
      { key: 'pencairan', label: { en: 'Disbursement date', id: 'Tanggal pencairan' }, type: 'date', required: true },
      { key: 'jatuhTempo', label: { en: 'Final due date', id: 'Tanggal jatuh tempo' }, type: 'date', required: true },
      { key: 'bunga', label: { en: 'Interest per year (%), only if agreed', id: 'Bunga per tahun (%), jika disepakati' }, type: 'number' },
      { key: 'denda', label: { en: 'Late-payment penalty (%), must be agreed by both parties', id: 'Denda keterlambatan (%), wajib disepakati para pihak' }, type: 'number' },
      { key: 'jaminan', label: { en: 'Collateral description', id: 'Uraian agunan' }, type: 'longtext' },
      { key: 'jadwal', label: { en: 'Repayment schedule', id: 'Jadwal angsuran' }, type: 'table', total: true,
        columns: [{ key: 'jatuh', label: { en: 'Due date', id: 'Jatuh tempo' }, type: 'text' }, { key: 'nilai', label: { en: 'Installment', id: 'Angsuran' }, type: 'money' }] },
    ],
    preamble: [{
      en: 'The parties below agree to the following loan on the terms that follow.',
      id: 'Para pihak di bawah ini sepakat atas pinjaman berikut dengan syarat sebagai berikut.',
    }],
    clauses: [
      {
        id: 'pinjaman',
        title: { en: 'Loan', id: 'Pinjaman' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The First Party lends {{pokok}} to the Second Party, handed over on {{pencairan}}. The Second Party confirms it has received the full amount.',
            id: 'Pihak Pertama meminjamkan uang sebesar {{pokok}} kepada Pihak Kedua, diserahkan pada {{pencairan}}. Pihak Kedua menyatakan telah menerima seluruh jumlah tersebut.',
          },
        }],
      },
      {
        id: 'bunga',
        title: { en: 'Interest', id: 'Bunga' },
        optional: true,
        note: { en: 'Interest rate must be agreed by both parties. Enter it in the field above.', id: 'Besaran bunga wajib disepakati kedua pihak. Isi pada kolom di atas.' },
        variants: [
          {
            id: 'tanpa', label: { en: 'Interest-free', id: 'Tanpa bunga' },
            text: { en: 'This loan carries no interest.', id: 'Pinjaman ini tidak dikenakan bunga.' },
          },
          {
            id: 'berbunga', label: { en: 'With interest', id: 'Dengan bunga' },
            text: {
              en: '?bunga The loan bears interest of {{bunga}} percent per year on the outstanding principal, as agreed by the parties.',
              id: '?bunga Pinjaman dikenakan bunga sebesar {{bunga}} persen per tahun atas sisa pokok yang belum dibayar, sebagaimana disepakati para pihak.',
            },
          },
        ],
      },
      {
        id: 'pengembalian',
        title: { en: 'Repayment', id: 'Pengembalian' },
        variants: [
          {
            id: 'sekaligus', label: { en: 'Lump sum on due date', id: 'Sekaligus pada jatuh tempo' },
            text: {
              en: 'The Second Party repays the full principal, plus interest if any, in one payment no later than {{jatuhTempo}}.',
              id: 'Pihak Kedua wajib melunasi seluruh pokok, ditambah bunga jika ada, sekaligus paling lambat pada {{jatuhTempo}}.',
            },
          },
          {
            id: 'angsuran', label: { en: 'Installments per schedule', id: 'Angsuran sesuai jadwal' },
            text: {
              en: 'The Second Party repays in installments as set out in the schedule below, and in full no later than {{jatuhTempo}}.\n{{table:jadwal}}',
              id: 'Pihak Kedua wajib membayar angsuran sesuai jadwal berikut, dan melunasi seluruhnya paling lambat {{jatuhTempo}}.\n{{table:jadwal}}',
            },
          },
          {
            id: 'fleksibel', label: { en: 'Early repayment allowed', id: 'Boleh melunasi lebih awal' },
            text: {
              en: 'The Second Party may repay all or part of the loan before {{jatuhTempo}} with written notice to the First Party. Any balance remaining must be repaid no later than {{jatuhTempo}}.',
              id: 'Pihak Kedua dapat melunasi sebagian atau seluruh pinjaman sebelum {{jatuhTempo}} dengan pemberitahuan tertulis kepada Pihak Pertama. Sisa pinjaman wajib dilunasi paling lambat {{jatuhTempo}}.',
            },
          },
        ],
      },
      {
        id: 'jaminan',
        title: { en: 'Collateral', id: 'Agunan' },
        optional: true,
        variants: [
          {
            id: 'tanpa', label: { en: 'No collateral', id: 'Tanpa agunan' },
            text: { en: 'This loan is not secured by specific collateral.', id: 'Pinjaman ini tidak dijamin dengan agunan tertentu.' },
          },
          {
            id: 'agunan', label: { en: 'Secured by collateral', id: 'Dijamin agunan' },
            text: {
              en: 'The Second Party pledges {{jaminan}} as security for repayment. The collateral may not be transferred while the loan is unpaid, and is returned once the loan is repaid.',
              id: 'Pihak Kedua menjaminkan {{jaminan}} sebagai jaminan pelunasan. Agunan tidak boleh dialihkan selama pinjaman belum lunas, dan dikembalikan setelah pinjaman lunas.',
            },
          },
        ],
      },
      {
        id: 'wanprestasi',
        title: { en: 'Default', id: 'Wanprestasi' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'The Second Party is in default if it does not pay as set out in {{ref:pengembalian}} and does not fix it after a written warning. The First Party may then demand the full outstanding balance at once.\n?denda Late payments incur a penalty of {{denda}} percent of the overdue amount, as agreed by the parties.\nThe right of the First Party to claim damages under KUHPerdata Buku III remains.',
            id: 'Pihak Kedua dianggap wanprestasi jika tidak membayar sesuai {{ref:pengembalian}} dan tidak memperbaikinya setelah diberi peringatan tertulis. Dalam hal itu, Pihak Pertama dapat menagih seluruh sisa pinjaman sekaligus.\n?denda Atas keterlambatan pembayaran dikenakan denda sebesar {{denda}} persen dari jumlah yang terlambat, sebagaimana disepakati para pihak.\nHak Pihak Pertama menuntut ganti rugi menurut KUHPerdata Buku III tetap berlaku.',
          },
        }],
      },
      {
        id: 'sengketa',
        title: { en: 'Dispute resolution', id: 'Penyelesaian perselisihan' },
        variants: [
          {
            id: 'pengadilan', label: { en: 'Deliberation, then district court', id: 'Musyawarah, lalu Pengadilan Negeri' },
            text: {
              en: 'Disputes are first settled by deliberation. If no agreement is reached, they are settled through the district court in {{kota}}.',
              id: 'Perselisihan diselesaikan terlebih dahulu secara musyawarah. Jika tidak tercapai mufakat, perselisihan diselesaikan melalui Pengadilan Negeri di wilayah {{kota}}.',
            },
          },
          {
            id: 'arbitrase', label: { en: 'Deliberation, then arbitration', id: 'Musyawarah, lalu arbitrase' },
            text: {
              en: 'Disputes are first settled by deliberation. If no agreement is reached, they are settled by arbitration under UU No. 30 Tahun 1999 on Arbitration and Alternative Dispute Resolution, with a final and binding award, seated in {{kota}}.',
              id: 'Perselisihan diselesaikan terlebih dahulu secara musyawarah. Jika tidak tercapai mufakat, perselisihan diselesaikan melalui arbitrase sesuai UU No. 30 Tahun 1999 tentang Arbitrase dan Alternatif Penyelesaian Sengketa, dengan putusan final dan mengikat, berkedudukan di {{kota}}.',
            },
          },
        ],
      },
      {
        id: 'hukum',
        title: { en: 'Governing law and closing', id: 'Hukum yang berlaku dan penutup' },
        variants: [{
          id: 'standar', label: { en: 'Standard', id: 'Standar' },
          text: {
            en: 'This agreement is governed by the laws of the Republic of Indonesia, including KUHPerdata Buku III.\nThis agreement is signed at {{kota}} on {{tanggal}}, in two copies that have equal force.',
            id: 'Perjanjian ini tunduk pada hukum Republik Indonesia, termasuk KUHPerdata Buku III.\nPerjanjian ini dibuat dan ditandatangani di {{kota}} pada {{tanggal}}, dalam dua rangkap yang masing-masing berlaku sama.',
          },
        }],
      },
    ],
    sources: [
      { title: 'KUHPerdata Buku III (perjanjian)', note: 'draft, verify with a licensed advocate' },
      { title: 'UU No. 30 Tahun 1999 tentang Arbitrase dan Alternatif Penyelesaian Sengketa', note: 'draft, verify with a licensed advocate' },
    ],
    status: 'draft',
  },
]
