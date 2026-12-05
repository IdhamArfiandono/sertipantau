# SertiPantau

Aplikasi web untuk memantau kepatuhan **Lembaga Sertifikasi (LS)** pada skema **Sertifikasi Kopi Lestari (SKL)**. Setiap LS menyertifikasi produsen kopi (perusahaan atau kelompok tani) dan wajib melaporkan setiap tahapan ke otoritas sebelum tenggat. SertiPantau menghitung tenggat pelaporan, mendeteksi keterlambatan dan pelanggaran jadwal penilikan, lalu menjalankan sanksi bertingkat.

**Demo:** https://sertipantau.vercel.app

> **Catatan: semua data fiktif.** Skema "Sertifikasi Kopi Lestari", nama lembaga sertifikasi, nama klien, alamat, dan orang di dalam aplikasi adalah karangan (dibuat dengan seed + Faker). Tidak mewakili instansi, lembaga, atau orang nyata mana pun. Project ini adalah project portfolio.

## Akun demo

Semua akun memakai password **`demo1234`**.

| Username | Role | Catatan |
|---|---|---|
| `admin` | Admin | Pengelola data (satu-satunya yang mengubah data klien) dan pemberi keputusan akhir |
| `pengawas` | Pengawas | Penilai: meninjau pengajuan tindak lanjut, mengirim teguran, membekukan/mencabut |
| `lembaga` | Lembaga Sertifikasi | Pelapor: data **PT Sertifika Nusantara** saja, mengajukan tindak lanjut pelanggaran kliennya |

Data demo bersifat bersama: perubahan yang dibuat satu pengunjung terlihat oleh pengunjung lain.

## Hak akses per role

| Fitur | Admin | Pengawas | Lembaga |
|---|:-:|:-:|:-:|
| Dashboard (kartu status, grafik, tabel per LS, pemberitahuan kedaluwarsa) | ✅ semua LS | ✅ semua LS | ✅ LS sendiri |
| Daftar & detail klien | ✅ semua LS | ✅ semua LS | ✅ LS sendiri, read-only |
| Tambah / edit klien | ✅ | ❌ | ❌ |
| Hapus klien | ✅ | ❌ | ❌ |
| Export dan impor klien lewat Excel | ✅ | ❌ | ❌ |
| Terapkan rekomendasi Bekukan / Cabut | ✅ | ✅ | ❌ (hanya melihat) |
| Halaman Monitoring pelanggaran | ✅ | ✅ | ❌ |
| Kirim Teguran 1 / Teguran 2 / Bekukan karena pelanggaran | ✅ | ✅ | ❌ |
| Ajukan tindak lanjut pelanggaran (dari detail klien) | ✅ (langsung disetujui) | ❌ | ✅ klien LS sendiri (menunggu peninjauan) |
| Setujui / tolak pengajuan tindak lanjut | ✅ | ✅ | ❌ |
| Halaman Pemberitahuan teguran | ❌ | ❌ | ✅ |

Otorisasi dicek di dua lapis:

1. **`proxy.js`** (middleware Next.js 16) menolak halaman yang tidak boleh dibuka role tersebut.
2. **Setiap Server Action** mengecek role lagi sebelum menyentuh data. Query untuk role `lembaga` selalu memakai filter `lembagaId` akunnya, jadi data LS lain tidak bisa diambil walaupun URL atau form dimanipulasi.

Aturan aksesnya ditulis sebagai fungsi murni di [`lib/auth/permissions.js`](lib/auth/permissions.js) dan dites di [`lib/auth/permissions.test.js`](lib/auth/permissions.test.js). Test itu antara lain memastikan filter query akun `lembaga` selalu terkunci ke LS-nya dan akun lembaga tanpa LS ditolak.

## Screenshot

**Dashboard admin:** kartu status, sertifikat yang segera kedaluwarsa, dan rekomendasi perubahan status.

![Dashboard admin](docs/screenshots/dashboard-admin.png)

**Monitoring pelanggaran:** pengajuan tindak lanjut dari LS yang menunggu peninjauan (setujui/tolak), dengan kolom Sanksi (tangga teguran).

![Monitoring](docs/screenshots/monitoring.png)

**Daftar klien:** tab status, filter, dan badge kedaluwarsa.

![Daftar klien](docs/screenshots/clients.png)

**Detail klien (akun lembaga):** tenggat lapor, jadwal penilikan, dan bagian "Pelanggaran dan tindak lanjut" tempat LS mengajukan tindak lanjut, termasuk mengajukan ulang setelah ditolak.

![Detail klien](docs/screenshots/client-detail.png)

**Dashboard akun lembaga:** hanya data LS-nya sendiri, dengan teguran yang belum dibaca di paling atas.

![Dashboard lembaga](docs/screenshots/dashboard-lembaga.png)

**Pemberitahuan teguran (akun lembaga)**

![Pemberitahuan](docs/screenshots/notifications.png)

## Business rules

Inti aplikasi ada di [`lib/rules/`](lib/rules/) sebagai **fungsi murni**: tanpa database dan tanpa `new Date()`. Tanggal "hari ini" dan daftar hari libur selalu dioper sebagai parameter, sehingga setiap aturan bisa dites dengan tanggal apa pun. Setiap file punya test Vitest di sebelahnya.

| # | Aturan | File |
|---|---|---|
| 5.1 | **Tenggat pelaporan** = tanggal 1 bulan berikutnya setelah kejadian. Jika jatuh di Sabtu, Minggu, atau hari libur, digeser ke hari kerja berikutnya | [`reporting.js`](lib/rules/reporting.js) |
| 5.2 | **Klasifikasi laporan** berdasarkan selisih hari dari tenggat: ≤ 0 Tepat Waktu, 1–5 Teguran 1, 6–8 Teguran 2, 9–180 Beku, > 180 Cabut. Belum lapor = Belum Lapor | [`reporting.js`](lib/rules/reporting.js) |
| 5.3 | **Jadwal penilikan** dari tanggal terbit sertifikat: perusahaan bulan ke-12, 24, 36, 48; kelompok tani bulan ke-18 dan 39 | [`surveillance.js`](lib/rules/surveillance.js) |
| 5.4 | **Status penilikan**: selesai, terlambat, atau terjadwal | [`surveillance.js`](lib/rules/surveillance.js) |
| 5.5 | **Pelanggaran penilikan**, dicek berurutan: Tidak Melaksanakan, Terlambat Penilikan, Telat Lapor Penilikan | [`surveillance.js`](lib/rules/surveillance.js) |
| 5.6 | **Rekomendasi sanksi** dari lamanya keterlambatan (≤ 5 hari Teguran 1, ≤ 8 hari Teguran 2, lebih dari itu Pembekuan). Sejak rule 5.9 tidak lagi ditampilkan di Monitoring | [`sanction.js`](lib/rules/sanction.js) |
| 5.7 | **Sertifikat kedaluwarsa**: klien aktif yang berakhir ≤ 90 hari lagi = Segera Kedaluwarsa; sudah lewat = Kedaluwarsa | [`expiry.js`](lib/rules/expiry.js) |
| 5.8 | **Rekomendasi status**: aktif dan kedaluwarsa > 30 hari → Bekukan; beku > 60 hari → Cabut. Status tidak berubah sendiri; petugas menerapkannya lewat tombol | [`status.js`](lib/rules/status.js) |
| 5.9 | **Tangga sanksi** per pelanggaran: Teguran 1 → Teguran 2 → Bekukan. Tindak lanjut yang disetujui admin menutup kasus | [`sanction-ladder.js`](lib/rules/sanction-ladder.js) |

Test mencakup kasus tepi seperti tenggat yang jatuh di akhir pekan atau libur beruntun, batas tepat 5/6/8/9/180/181 hari, akhir bulan, tahun kabisat, dan pergantian tahun di bulan Desember.

### Alur tindak lanjut (maker-checker)

Peran dipisah: **lembaga melapor, pengawas menilai, admin mengelola data**.

1. Lembaga mengajukan tindak lanjut sebuah pelanggaran dari halaman detail klien (tanggal + catatan). Statusnya menjadi `diajukan`.
2. Pengawas atau admin menyetujui (`disetujui`, kasus ditutup) atau menolak dengan alasan (`ditolak`). Pengaju tidak bisa meninjau pengajuannya sendiri.
3. Pengajuan yang ditolak boleh diajukan ulang; lembaga melihat alasan penolakannya.
4. Admin boleh langsung menandai pelanggaran sudah ditindaklanjuti.

Pengawas sengaja **tidak boleh mengubah data klien**. Pelanggaran dihitung dari tanggal lapor dan tanggal penilikan; kalau penilai bisa mengubah tanggal itu, ia bisa menghapus pelanggaran tanpa persetujuan siapa pun.

Teguran berbeda dengan tindak lanjut: teguran adalah **sanksi** yang dikirim pengawas atau admin tanpa persetujuan, dan pelanggarannya tetap terbuka. Tindak lanjut adalah **penutupan kasus** dan selalu lewat peninjauan pihak lain.

### Export dan impor Excel

Export dan impor **hanya untuk admin**.

**Export:** tombol "Export Excel" di daftar klien mengunduh klien sesuai tab dan filter yang sedang aktif. Formatnya sama dengan template impor, ditambah kolom ID, jadi file ini bisa diedit lalu diimpor balik.

**Impor** (file `.xlsx` maks 1 MB dan 500 baris) punya dua mode:

| Mode | Baris dengan ID | Baris tanpa ID |
|---|---|---|
| Tambah | Ditolak (mencegah klien dobel) | Klien baru |
| Perbarui (file hasil export) | Memperbarui klien itu | Klien baru |

Impor **tidak pernah menghapus klien**. Klien yang tidak ada di file dibiarkan; klien yang sudah tidak ada diubah statusnya menjadi Cabut supaya riwayat pengawasannya tetap tersimpan.

1. **Pratinjau:** file dibaca dan setiap baris divalidasi dengan aturan yang sama dengan form klien. Ditambah pengecekan: kode LS dikenal dan aktif, ID ada, nomor sertifikat dan nama klien dalam satu LS tidak kembar (di file maupun di database), serta aturan perpindahan status. Setiap baris ditandai Baru, Diperbarui (beserta kolom yang berubah), Tidak berubah, atau Gagal. Belum ada yang disimpan.
2. **Konfirmasi:** baris yang akan disimpan dikirim balik dan **divalidasi ulang di server**, karena data dari browser tidak boleh dipercaya. Jika ada yang tidak lolos lagi, tidak ada yang disimpan. Semua perubahan disimpan dalam satu transaksi, lengkap dengan jadwal penilikan.

Logikanya ada di [`lib/clients/import.js`](lib/clients/import.js) (validasi), [`lib/clients/workbook.js`](lib/clients/workbook.js) (isi file export dan template), dan [`lib/clients/importWriter.js`](lib/clients/importWriter.js) (penulisan), masing-masing dengan test. Daftar kolom ditulis satu kali dan dipakai oleh export, template, dan pembaca impor. Ada test round-trip: export lalu impor tanpa perubahan menghasilkan "tidak berubah".

## Catatan arsitektur

- **Semua dihitung saat halaman dibuka.** Tenggat, status keterlambatan, pelanggaran, kedaluwarsa, dan rekomendasi tidak disimpan di database. Vercel berjalan serverless tanpa scheduler atau worker, jadi tidak ada cron job yang mengubah status di belakang layar. Pemberitahuan juga tanpa email atau push.
- **Tanggal sebagai string `YYYY-MM-DD`.** Business rules membandingkan tanggal, bukan jam, sehingga aman dari masalah zona waktu. "Hari ini" dibaca satu kali di [`lib/today.js`](lib/today.js) dengan zona waktu Asia/Jakarta, karena server Vercel berjalan dalam UTC.
- **Filter dan pagination di query Prisma**, bukan di JavaScript setelah semua data diambil. Pengecualiannya halaman Monitoring: pelanggaran dihitung, tidak disimpan, sehingga filter jenis pelanggaran dan status tindak lanjut dilakukan setelah perhitungan.
- **Aman dari aksi ganda.** Perubahan status memakai `updateMany` dengan kondisi status lama di `WHERE`, jadi dua petugas yang menekan tombol bersamaan tidak saling menimpa.
- **Password di-hash** dengan bcryptjs. Rahasia hanya lewat environment variable.

## Stack

| Komponen | Pilihan |
|---|---|
| Framework | Next.js 16 (App Router), JavaScript |
| Styling | Tailwind CSS 4 |
| Database | PostgreSQL di Neon |
| ORM | Prisma |
| Auth | Auth.js (NextAuth v5), Credentials provider, sesi JWT |
| Grafik | Recharts |
| Excel | read-excel-file, write-excel-file |
| Test | Vitest |
| Hosting | Vercel |

## Menjalankan di lokal

Butuh Node.js dan database PostgreSQL (misalnya Neon paket gratis).

1. Install dependency:
   ```bash
   npm ci
   ```
2. Salin `.env.example` menjadi `.env.local`, lalu isi `DATABASE_URL`, `DIRECT_URL`, dan `AUTH_SECRET` (buat dengan `npx auth secret`).
3. Terapkan migrasi dan isi data demo:
   ```bash
   npm run db:deploy
   npm run db:seed
   ```
4. Jalankan:
   ```bash
   npm run dev
   ```
   Buka http://localhost:3000 dan masuk dengan salah satu akun demo.

Perintah lain:

```bash
npm test            # unit test (Vitest)
npm run lint
npm run build
npm run db:studio   # melihat isi database
```

> Pakai skrip `npm run db:*`, jangan `npx prisma ...` langsung. Skrip tersebut membaca `.env.local` lewat `dotenv-cli`, sedangkan Prisma sendiri hanya membaca `.env` dan akan gagal dengan error `Environment variable not found: DATABASE_URL`.

## Belum dibuat

Sengaja ditunda agar tetap sederhana dan sesuai batas Vercel: endpoint reset data demo, impor berukuran besar lewat antrean, audit log, manajemen user, modul laporan, dan CI.
