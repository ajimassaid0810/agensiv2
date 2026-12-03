export const DEFAULT_SEA_HTML_TEMPLATE = `<h1>PERJANJIAN KERJA LAUT (SEAFARER EMPLOYMENT AGREEMENT)</h1>
<p><strong>Nomor Kontrak:</strong> {{contract.number}} | <strong>Tanggal Terbit:</strong> {{contract.generated_date}}</p>
<hr />
<h2>1. PIHAK PERUSAHAAN / AGENSI PENGIRIM</h2>
<p><strong>Perusahaan:</strong> {{tenant.name}}</p>
<p><strong>Principal / Pemilik Kapal:</strong> {{principal.name}}</p>
<hr />
<h2>2. DATA PELAUT (SEAFARER)</h2>
<p><strong>Nama Lengkap:</strong> {{crew.full_name}} ({{crew.crew_code}})</p>
<p><strong>Tempat / Tgl Lahir:</strong> {{crew.birth_place}}, {{crew.birth_date}}</p>
<p><strong>Alamat:</strong> {{crew.address}}</p>
<p><strong>No. Passport:</strong> {{crew.passport_no}} (Exp: {{crew.passport_expiry}})</p>
<p><strong>No. Buku Pelaut:</strong> {{crew.seaman_book_no}} (Exp: {{crew.seaman_book_expiry}})</p>
<p><strong>Kontak Darurat:</strong> {{crew.next_of_kin_name}} ({{crew.next_of_kin_phone}})</p>
<hr />
<h2>3. DETAIL PENEMPATAN KAPAL</h2>
<p><strong>Nama Kapal:</strong> {{vessel.name}} (IMO: {{vessel.imo_number}})</p>
<p><strong>Jenis Kapal / Bendera:</strong> {{vessel.vessel_type}} / {{vessel.flag}}</p>
<p><strong>Jabatan / Rank:</strong> {{assignment.rank_name}}</p>
<p><strong>Pelabuhan Embarkasi:</strong> {{assignment.embarkation_port}}</p>
<p><strong>Tanggal Sign-On:</strong> {{assignment.sign_on_date}} | <strong>Estimasi Sign-Off:</strong> {{assignment.sign_off_date}} ({{assignment.duration_months}} Bulan)</p>
<hr />
<h2>4. KOMPONEN UPAH BULANAN</h2>
<p><strong>Mata Uang:</strong> {{wage.currency}}</p>
<p><strong>Gaji Pokok (Basic Wage):</strong> {{wage.basic}}</p>
<p><strong>Lembur Tetap (Fixed Overtime):</strong> {{wage.overtime}}</p>
<p><strong>Tunjangan Cuti (Leave Pay):</strong> {{wage.leave_pay}}</p>
<p><strong>TOTAL PENDAPATAN BULANAN:</strong> {{wage.total_monthly}}</p>
<hr />
<h2>5. KETENTUAN PENUTUP & TANDA TANGAN</h2>
<p>Perjanjian ini dibuat rangkap dua dan mengikat kedua belah pihak sesuai ketentuan konvensi ketenagakerjaan maritim (MLC 2006) serta peraturan kepelautan yang berlaku.</p>
<p>&nbsp;</p>
<p><strong>Pihak Perusahaan ({{tenant.name}})</strong> &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; <strong>Pelaut ({{crew.full_name}})</strong></p>
<p>&nbsp;</p>
<p>&nbsp;</p>
<p>(__________________________) &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; (__________________________)</p>`;

export const PLACEHOLDER_GROUPS = [
  {
    group: "Agensi & Kontrak",
    keys: [
      "{{tenant.name}}",
      "{{contract.number}}",
      "{{contract.generated_date}}"
    ]
  },
  {
    group: "Data Crew",
    keys: [
      "{{crew.full_name}}",
      "{{crew.crew_code}}",
      "{{crew.birth_place}}",
      "{{crew.birth_date}}",
      "{{crew.address}}",
      "{{crew.passport_no}}",
      "{{crew.passport_expiry}}",
      "{{crew.seaman_book_no}}",
      "{{crew.seaman_book_expiry}}",
      "{{crew.next_of_kin_name}}",
      "{{crew.next_of_kin_phone}}"
    ]
  },
  {
    group: "Kapal & Assignment",
    keys: [
      "{{principal.name}}",
      "{{vessel.name}}",
      "{{vessel.imo_number}}",
      "{{vessel.flag}}",
      "{{vessel.vessel_type}}",
      "{{assignment.rank_name}}",
      "{{assignment.sign_on_date}}",
      "{{assignment.sign_off_date}}",
      "{{assignment.duration_months}}",
      "{{assignment.embarkation_port}}"
    ]
  },
  {
    group: "Komponen Gaji",
    keys: [
      "{{wage.currency}}",
      "{{wage.basic}}",
      "{{wage.overtime}}",
      "{{wage.leave_pay}}",
      "{{wage.total_monthly}}"
    ]
  }
];

