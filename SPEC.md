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
| `admin` | Semua halaman. Boleh tambah/edit/hapus klien dan menandai pelanggaran sudah ditindaklanjuti |
| `pengawas` | Lihat semua data, edit klien, halaman Monitoring |
| `lembaga` | Read-only, **hanya data LS miliknya** (filter by `lembagaId`) |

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
                   status (aktif|beku|cabut|proses)
Surveillance       id, clientId, sequence (1..4), targetDate, conductedAt?, reportedAt?,
                   status (terjadwal|selesai|terlambat)      @@unique([clientId, sequence])
Resolution         id, clientId, stage (string), resolvedAt, note, userId
                   @@unique([clientId, stage])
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

Pelanggaran yang ada di tabel `Resolution` ditampilkan sebagai "Sudah ditindaklanjuti" dan tidak dihitung sebagai aktif.

## 6. Halaman (4 inti + 1 opsional)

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
   - Tambah / edit / hapus untuk `admin` dan `pengawas` (hapus hanya `admin`)
4. **Monitoring** (`/monitoring`, admin & pengawas)
   - Daftar pelanggaran dari rule 5.2 dan 5.5, badge status, rekomendasi tindakan (5.6)
   - Filter: jenis pelanggaran, jenis usaha, LS
   - Tombol "Tandai sudah ditindaklanjuti" (tanggal + catatan), **hanya admin**. Pengawas mengajukan tindak lanjut ke admin di luar aplikasi.
5. *(Opsional, jika sempat)* **Import Excel sederhana**: upload file kecil (maks ±500 baris), diproses langsung dalam satu request, lalu tampilkan ringkasan berhasil/gagal per baris. Sediakan template.

**Ditunda:** audit log, manajemen user, modul Laporan, import berat via queue, Docker, CI.

## 7. Data Demo

`prisma/seed.js` memakai `@faker-js/faker` (locale `id_ID`):
- 8 lembaga fiktif (mis. "PT Sertifika Nusantara", "LS Agro Mutu Indonesia")
- ±200 klien tersebar di semua status. Tanggalnya **sengaja diatur** agar setiap kategori muncul: Tepat Waktu, Teguran 1, Teguran 2, Beku, Cabut, Belum Lapor, serta tiap jenis pelanggaran penilikan
- Libur nasional tahun berjalan dan tahun lalu
- Akun: `admin` / `pengawas` / `lembaga` dengan password `demo1234` (yang `lembaga` terikat ke satu LS)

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
7. ⏭️ Monitoring + tindak lanjut **(berikutnya)**
8. Polish: README (akun demo + catatan data fiktif), screenshot
9. *(Opsional)* Import Excel sederhana
