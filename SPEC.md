# SertiPantau (versi Lite untuk Vercel): Spesifikasi

> Project portfolio. Aplikasi ini **fiktif**: semua nama lembaga, skema sertifikasi, dan data adalah karangan, tidak mewakili instansi mana pun. Kode ditulis dari nol.

## 1. Ringkasan

**SertiPantau** adalah sistem monitoring kepatuhan untuk sebuah *otoritas akreditasi* (fiktif) yang mengawasi **Lembaga Sertifikasi (LS)** dalam skema fiktif **Sertifikasi Kopi Lestari (SKL)**.

Setiap LS menyertifikasi **klien** (produsen kopi: perusahaan atau kelompok tani) dan wajib melaporkan setiap tahapan ke otoritas sebelum tenggat. SertiPantau mencatat status sertifikat klien, menghitung tenggat pelaporan, mendeteksi keterlambatan, dan menentukan sanksi bertingkat secara otomatis.

**Tujuan:** demo cepat untuk portfolio, live di Vercel. Fokus pada 4 halaman inti dan business rules yang ter-unit-test. Fitur berat (import via queue, Docker, CI) sengaja ditunda.

## 2. Stack

| Komponen | Pilihan | Catatan |
|---|---|---|
| Framework | Next.js (App Router), **JavaScript** (bukan TypeScript) | Frontend React + backend (Route Handlers / Server Components) dalam satu project |
| Styling | Tailwind CSS | |
| Database | PostgreSQL di **Neon** (paket gratis, via Vercel Marketplace) | |
| ORM | Prisma | `prisma.client.findMany()` dst. |
| Auth | Auth.js (NextAuth), Credentials provider | 3 akun demo, session JWT |
| Chart | Recharts | |
| Test | Vitest | Hanya untuk business rules (bagian 5) |
| Hosting | Vercel | Deploy otomatis dari GitHub |

Catatan teknis Vercel: backend jalan sebagai serverless function (tidak ada worker atau scheduler). Jadikan `prisma generate` bagian dari build (`"build": "prisma generate && next build"`).

## 3. Role & Hak Akses

| Role | Akses |
|---|---|
| `admin` | Semua halaman. Pengelola data: satu-satunya yang boleh tambah/edit/hapus klien. Boleh **menyetujui atau menolak** pengajuan tindak lanjut, dan langsung menandai pelanggaran sudah ditindaklanjuti |
| `pengawas` | **Penilai** *(Tahap 11)*: lihat semua data, halaman Monitoring, kirim teguran, terapkan Bekukan/Cabut, **menyetujui atau menolak** pengajuan tindak lanjut dari LS. Tidak boleh tambah/edit klien dan tidak mengajukan tindak lanjut |
| `lembaga` | **Pelapor** *(Tahap 11)*: hanya data LS miliknya (filter by `lembagaId`). Data klien read-only; boleh **mengajukan** tindak lanjut pelanggaran kliennya dari detail klien |

Pemisahan peran *(Tahap 11, keputusan pemilik project)*: pengawas tidak boleh mengubah data klien, karena tanggal lapor dan penilikan menentukan pelanggaran yang ia nilai sendiri (mengedit tanggal = melewati maker-checker). Pengaju tidak boleh meninjau pengajuannya sendiri.

Cek role di dua tempat: **middleware** (proteksi halaman) dan **di setiap Route Handler / Server Action** (proteksi data). Role `lembaga` harus selalu di-scope di query, jangan hanya disembunyikan di UI.

## 4. Model Data (Prisma schema)

Nama model dan field pakai bahasa Inggris.

```
Lembaga            id, name (unique), code, accreditedAt, isActive
User               id, username (unique), passwordHash, role (admin|pengawas|lembaga), lembagaId?
Client             id, lembagaId, name, address, contactPerson,
                   businessType (perusahaan|kelompok_tani), scope, province,
                   farmAreaHa, productivityTonHa,
                   contractDate, audit1Date, audit2Date, correctiveDoneDate,
                   certificateNumber (unique), issuedAt, expiresAt, certificateReportedAt,
                   status (aktif|beku|cabut|proses), frozenAt? (tanggal mulai beku)
Surveillance       id, clientId, sequence (1..4), targetDate, conductedAt?, reportedAt?,
                   status (terjadwal|selesai|terlambat)      @@unique([clientId, sequence])
Resolution         id, clientId, stage (string), status (diajukan|disetujui|ditolak),
                   resolvedAt, note, userId (pengaju),
                   reviewedById?, reviewedAt?, reviewNote?
                   @@unique([clientId, stage])
Warning            id, clientId, lembagaId (LS tujuan saat dikirim), stage, level (teguran_1|teguran_2),
                   message, issuedAt, issuedById, readAt?          @@unique([clientId, stage, level])
Holiday            id, date (unique), name
```

Catatan:
- `status = proses` menandai klien yang belum terbit sertifikat (kolom `certificateNumber`, `issuedAt`, `expiresAt` boleh null). Ini menggantikan tabel terpisah supaya sederhana.
- Jumlah per status **tidak disimpan**, hitung dengan `groupBy` / `count`.
- Tenggat dan status keterlambatan **dihitung saat query**, tidak disimpan.

## 5. Business Rules (inti aplikasi)

Letakkan di `lib/rules/*.js` sebagai **fungsi murni**. Tanggal "hari ini" dan daftar libur selalu dioper sebagai parameter. Jangan panggil `new Date()` atau Prisma di dalam fungsi-fungsi ini, supaya mudah di-test.

### 5.1 `getReportingDeadline(eventDate, holidays)`
- Tenggat = **tanggal 1 bulan berikutnya** setelah `eventDate`
- Jika jatuh di Sabtu, Minggu, atau tanggal libur, geser ke **hari kerja berikutnya**
- Perhatikan zona waktu: bandingkan sebagai tanggal (`YYYY-MM-DD`), bukan jam

### 5.2 `classifyReport(eventDate, reportedAt, holidays)`
- `eventDate` kosong atau belum lapor: `Belum Lapor`
- `selisih = reportedAt - deadline` (hari)
  - `≤ 0` → **Tepat Waktu**
  - 1–5 → **Teguran 1**
  - 6–8 → **Teguran 2**
  - 9–180 → **Beku**
  - \> 180 → **Cabut**

### 5.3 `buildSurveillanceSchedule(issuedAt, businessType)`
- `perusahaan`: target di bulan **+12, +24, +36, +48** dari `issuedAt`
- `kelompok_tani`: target di bulan **+18, +39**
- Selain itu: array kosong

### 5.4 `getSurveillanceStatus(targetDate, conductedAt, today)`
- Sudah dilaksanakan: `selesai` jika ≤ target, `terlambat` jika > target
- Belum: `terlambat` jika `today > target`, selain itu `terjadwal`

### 5.5 `getSurveillanceViolation(n, targetDate, conductedAt, reportedAt, reportDeadline, today)`
Urutan pengecekan:
1. Belum dilaksanakan dan today > target → **Tidak Melaksanakan Penilikan n** (merah)
2. Dilaksanakan setelah target → **Terlambat Penilikan n** (kuning)
3. Dilaporkan setelah tenggat → **Telat Lapor Penilikan n** (biru)
4. Selain itu: tidak ada pelanggaran

### 5.6 `recommendSanction(violationDate, today)`
- ≤ 5 hari → Teguran 1
- ≤ 8 hari → Teguran 2
- \> 8 hari → Pembekuan

*(Sejak Tahap 8c fungsi ini tidak lagi ditampilkan di Monitoring; langkah sanksi mengikuti tangga bertingkat rule 5.9.)*

Status tindak lanjut sebuah pelanggaran dibaca dari tabel `Resolution`:

| Status `Resolution` | Tampil sebagai | Dihitung pelanggaran aktif? |
|---|---|---|
| tidak ada baris | (badge pelanggaran) | Ya |
| `diajukan` | "Menunggu persetujuan" | Ya |
| `disetujui` | "Sudah ditindaklanjuti" | Tidak |
| `ditolak` | badge pelanggaran + catatan penolakan | Ya |

### 5.7 `getExpiryStatus(expiresAt, today, thresholdDays = 90)` *(Tahap 8)*
- Hanya untuk klien berstatus `aktif` yang punya `expiresAt`; selain itu `null`
- `today > expiresAt` → **Kedaluwarsa**
- `expiresAt - today ≤ thresholdDays` → **Segera Kedaluwarsa** (kembalikan juga sisa harinya)
- Selain itu: `null`

### 5.8 `recommendStatusChange(client, today)` *(Tahap 8b)*
Rekomendasi perubahan status, dihitung saat halaman dibuka. Status **tidak** berubah sendiri; petugas menerapkannya lewat tombol.
- `aktif` dan `today - expiresAt` **lebih dari 30 hari** → rekomendasi **Bekukan** (→ `beku`)
- `beku` dan `today - frozenAt` **lebih dari 60 hari** → rekomendasi **Cabut** (→ `cabut`)
- `beku` tanpa `frozenAt` (tanggal mulai beku tidak diketahui) → tidak ada rekomendasi
- Satu langkah per rekomendasi: klien aktif yang kedaluwarsa lama tetap direkomendasikan Bekukan dulu; hitungan 60 hari dimulai dari tanggal benar-benar dibekukan
- Selain itu: `null`

Aturan perpindahan status (berlaku di form edit dan tombol rekomendasi):

| Dari | Ke | Aturan |
|---|---|---|
| `cabut` | `aktif` / `beku` | Ditolak. Sertifikasi ulang lewat `proses` (data sertifikat dikosongkan) |
| `cabut` | `proses` | Boleh. Tindak lanjut dan teguran sertifikat lama dihapus |
| `beku` | `aktif` | Boleh jika `expiresAt` belum lewat (sertifikat diperbarui) |
| apa pun | `beku` | `frozenAt` = hari ini (tetap jika sebelumnya sudah beku) |
| `beku` | selain `beku` | `frozenAt` dikosongkan |

### 5.9 `nextSanctionStep({ resolution, warnings, clientStatus })` *(Tahap 8c)*
Tangga sanksi per pelanggaran (keputusan pemilik project, menggantikan 5.6 di Monitoring):
- Tindak lanjut `disetujui` → `null` (kasus ditutup di tahap mana pun)
- Klien bukan `aktif` → `null` (setelah beku, rule 5.8 yang berlaku: beku > 60 hari → Cabut)
- Belum ada Teguran 1 → **Teguran 1**; sudah Teguran 1 → **Teguran 2**; sudah keduanya → **Bekukan**
- Tindak lanjut `diajukan` / `ditolak` tidak menghentikan tangga

Teguran dikirim pengawas atau admin **tanpa persetujuan admin**. Teguran adalah sanksi (pelanggaran tetap terbuka); tindak lanjut adalah penutupan kasus (tetap maker-checker).

## 6. Halaman (4 inti + pemberitahuan + 1 opsional)

1. **Login** (`/login`): username/password. Tanpa panel akun demo dan tanpa banner "demo" di UI; daftar akun demo dan catatan bahwa data fiktif ditulis di README.
2. **Dashboard** (`/dashboard`)
   - Kartu: Aktif / Beku / Cabut / Dalam Proses / Total
   - Grafik batang per bulan (filter tahun): sertifikat terbit
   - Tabel per LS: jumlah tiap status, klik menuju daftar klien terfilter
   - Role `lembaga` hanya melihat LS-nya
3. **Daftar Klien** (`/clients`)
   - Tab status (Aktif, Dalam Proses, Beku, Cabut)
   - Search nama, filter LS / provinsi / jenis usaha, pagination di query (Prisma `skip`/`take`)
   - Halaman detail klien: data, tenggat pelaporan, jadwal penilikan beserta statusnya
   - Tambah / edit / hapus hanya `admin` *(Tahap 11; sebelumnya pengawas juga boleh tambah/edit)*
   - *(Tahap 11)* Bagian "Pelanggaran dan tindak lanjut" di detail klien: pelanggaran yang sama dengan Monitoring beserta status tindak lanjutnya. Akun `lembaga` mengajukan tindak lanjut (tanggal + catatan) dari sini, termasuk mengajukan ulang setelah ditolak (alasan penolakan terlihat)
4. **Monitoring** (`/monitoring`, admin & pengawas)
   - Daftar pelanggaran dari rule 5.2 dan 5.5, badge status, kolom Sanksi (rule 5.9): riwayat teguran (dikirim, dibaca LS), tombol "Kirim Teguran 1/2" (pesan bisa diubah) atau "Bekukan" (dengan konfirmasi)
   - Filter: jenis pelanggaran, jenis usaha, LS
   - **Alur tindak lanjut (maker-checker):**
     1. Lembaga menekan "Ajukan tindak lanjut" di detail klien (tanggal + catatan) → status `diajukan` *(Tahap 11; sebelumnya pengawas yang mengajukan)*
     2. Pengawas atau admin menyetujui (→ `disetujui`) atau menolak dengan catatan alasan (→ `ditolak`). Pengaju tidak boleh meninjau pengajuannya sendiri
     3. Pengajuan yang ditolak boleh diajukan ulang: baris yang sama kembali ke `diajukan`, catatan penolakan lama dikosongkan
     4. Admin boleh langsung menandai "Sudah ditindaklanjuti" tanpa pengajuan (langsung `disetujui`)
   - Filter tambahan: status tindak lanjut (belum, menunggu persetujuan, ditolak, sudah)
   - Admin dan pengawas melihat jumlah pengajuan yang menunggu persetujuan di menu Monitoring (sidebar)
   - Role dicek di Server Action: mengajukan = lembaga (klien LS-nya, di-scope `lembagaId`) & admin; menyetujui/menolak = admin & pengawas
5. **Pemberitahuan sertifikat akan kedaluwarsa** *(Tahap 8)*
   - Dihitung saat halaman dibuka dengan rule 5.7. **Tanpa email dan tanpa scheduler** (batas Vercel)
   - Dashboard: daftar "Segera Kedaluwarsa" (≤ 90 hari) dan "Kedaluwarsa" (sudah lewat tapi status masih aktif), urut dari yang paling dekat
   - Sidebar: badge jumlahnya di menu Dashboard
   - Daftar klien dan detail klien: badge "Segera Kedaluwarsa (n hari)" / "Kedaluwarsa"
   - Role `lembaga` hanya melihat klien LS-nya
   - *(Tahap 8b)* Rekomendasi perubahan status (rule 5.8): daftar di dashboard dan banner di detail klien. Tombol "Bekukan sekarang" / "Cabut sekarang" (dengan konfirmasi) untuk `admin` dan `pengawas`; `lembaga` hanya melihat
6. **Pemberitahuan teguran untuk lembaga** (`/notifications`, khusus `lembaga`) *(Tahap 8c)*
   - Daftar teguran untuk klien LS-nya (belum dibaca di atas), tombol "Tandai dibaca" / "Tandai semua dibaca". Membuka halaman tidak mengubah status baca
   - Halaman Pemberitahuan mengarahkan lembaga ke detail klien untuk mengajukan tindak lanjut *(Tahap 11)*
   - Dashboard lembaga: kotak "Teguran belum dibaca" di paling atas (maks 5) + link ke halaman Pemberitahuan
   - Sidebar: badge jumlah belum dibaca. Tanpa email/push (batas Vercel)
   - Detail klien (semua role): "Riwayat teguran"
   - Query selalu dibatasi `lembagaId` akun; tandai dibaca memakai `updateMany` dengan `lembagaId` di WHERE
7. *(Opsional, jika sempat)* **Import Excel sederhana**: upload file kecil (maks ±500 baris), diproses langsung dalam satu request, lalu tampilkan ringkasan berhasil/gagal per baris. Sediakan template.
   - *(Tahap 10b)* Export dan impor Excel **hanya admin** (keputusan pemilik project; dicek di proxy dan di setiap route/action)
   - **Export Excel** di daftar klien (mengikuti tab dan filter), format sama dengan template + kolom ID
   - Impor dua mode: **Tambah** (ID harus kosong) dan **Perbarui** (baris ber-ID memperbarui klien itu, tanpa ID = klien baru). Tidak ada mode yang menghapus klien; klien yang sudah tidak ada diubah ke Cabut oleh pengawas/admin (keputusan pemilik project)
   - Klien baru ditolak jika nomor sertifikat sudah dipakai atau nama yang sama sudah ada di LS yang sama
   - LS nonaktif (`isActive = false`) tidak menerima klien baru atau klien pindahan, di form maupun impor; klien yang sudah di LS itu tetap boleh diperbarui

**Ditunda:** audit log, manajemen user, modul Laporan, import berat via queue, Docker, CI.

## 7. Data Demo

`prisma/seed.js` memakai `@faker-js/faker` (locale `id_ID`):
- 8 lembaga fiktif (mis. "PT Sertifika Nusantara", "LS Agro Mutu Indonesia")
- ±200 klien tersebar di semua status. Tanggalnya **sengaja diatur** agar setiap kategori muncul: Tepat Waktu, Teguran 1, Teguran 2, Beku, Cabut, Belum Lapor, serta tiap jenis pelanggaran penilikan
- Libur nasional tahun berjalan dan tahun lalu
- Akun: `admin` / `pengawas` / `lembaga` dengan password `demo1234` (yang `lembaga` terikat ke satu LS)
- Tindak lanjut: beberapa `disetujui` (ditandai langsung admin), beberapa `diajukan` oleh akun `lembaga` untuk klien LS-nya (supaya pengawas/admin langsung punya pengajuan untuk ditinjau), dan satu `ditolak` pengawas
- Beberapa klien aktif dengan `expiresAt` dalam 90 hari ke depan dan satu yang sudah lewat, supaya pemberitahuan kedaluwarsa muncul
- Klien beku punya `frozenAt` (sebagian besar < 60 hari, dua > 60 hari) dan satu klien aktif kedaluwarsa > 30 hari, supaya rekomendasi Bekukan dan Cabut muncul
- Teguran: LS akun lembaga punya teguran belum dibaca (termasuk satu Teguran 2), satu pelanggaran LS lain sudah Teguran 1 + 2 (tombol Bekukan muncul), beberapa Teguran 1 sudah dibaca. Semua menempel ke pelanggaran aktif

Reset data: endpoint `POST /api/demo/reset` yang menjalankan ulang seed, hanya bisa dipanggil `admin`.

## 8. Kualitas (cukup untuk portfolio)

- **Vitest** untuk seluruh fungsi di bagian 5, termasuk kasus tepi: tenggat jatuh di akhir pekan atau libur beruntun, batas tepat 5/6/8/9/180/181 hari, akhir bulan, tahun kabisat, bulan Desember (pindah tahun)
- Satu test otorisasi: akun `lembaga` tidak bisa mengambil data LS lain lewat API
- README: deskripsi singkat, screenshot, penjelasan business rules, link demo, akun demo, cara menjalankan lokal

## 9. Deploy ke Vercel

1. Push repo ke GitHub
2. Buat database Neon (Vercel → Storage / Marketplace), salin `DATABASE_URL`
3. Import repo di Vercel, isi environment variable: `DATABASE_URL`, `AUTH_SECRET`, `AUTH_URL` (jika diperlukan)
4. Jalankan migrasi dan seed sekali dari lokal: `npm run db:deploy && npm run db:seed` (dengan `DATABASE_URL` dan `DIRECT_URL` di `.env.local` mengarah ke Neon)
5. Deploy, lalu cek ketiga akun demo

## 10. Tahapan Pengerjaan

Status per 2026-12-05: ✅ selesai, ⏭️ berikutnya. Catatan teknis dan keputusan ada di `CLAUDE.md` bagian "Progress".

1. ✅ Scaffold Next.js (JS) + Tailwind + Prisma + Vitest, tersambung ke Neon, deploy "hello" ke Vercel
2. ✅ Prisma schema + migrasi + seed
3. ✅ Business rules (bagian 5) + unit test **(kerjakan sebelum UI)**
4. ✅ Auth.js + 3 akun demo + proxy (middleware) role + halaman login
5. ✅ Daftar Klien + detail
6. ✅ Dashboard + grafik
7. ✅ Monitoring + tindak lanjut dengan alur pengajuan (pengawas) → persetujuan (admin)
8. ✅ Pemberitahuan sertifikat akan kedaluwarsa (rule 5.7 + test, dashboard, badge)
   - 8b. ✅ Rekomendasi Bekukan/Cabut (rule 5.8 + test, kolom `frozenAt`, tombol terapkan, aturan perpindahan status)
   - 8c. ✅ Teguran bertingkat + pemberitahuan lembaga (rule 5.9 + test, tabel `Warning`, halaman `/notifications`)
9. ✅ Polish: README (akun demo, tabel hak akses per role, catatan data fiktif), screenshot di `docs/screenshots/`
10. ✅ *(Opsional)* Import Excel sederhana (pratinjau → konfirmasi, template dari `/clients/import/template`)
    - 10b. ✅ Export Excel (ikut filter) + impor mode Tambah/Perbarui, keduanya hanya admin (kolom ID), cek duplikat nama+LS, aturan LS nonaktif
11. ✅ Pemisahan peran: lembaga = pelapor (mengajukan tindak lanjut dari detail klien), pengawas = penilai (meninjau pengajuan, teguran, Bekukan/Cabut; tidak edit klien), admin = pengelola data + keputusan akhir. Pengaju tidak boleh meninjau pengajuannya sendiri
