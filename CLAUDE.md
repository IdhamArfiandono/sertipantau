# CLAUDE.md

Project portfolio **SertiPantau (Lite)**: monitoring kepatuhan Lembaga Sertifikasi untuk skema fiktif "Sertifikasi Kopi Lestari". Spesifikasi lengkap ada di `SPEC.md`. **Baca itu dulu sebelum mengerjakan apa pun.**

## Aturan penting
- Semua data, nama lembaga, dan skema **fiktif**. Jangan memakai nama instansi atau lembaga nyata.
- Kode ditulis dari nol mengikuti SPEC.md. Jangan menyalin dari repo lain.
- Ikuti urutan "Tahapan Pengerjaan" di SPEC.md bagian 10. Selesaikan satu tahap sebelum lanjut, lalu commit per tahap.
- Pemilik project masih belajar. Setelah tiap tahap, jelaskan singkat apa yang dibuat dan kenapa, supaya bisa dijelaskan kembali saat interview.

## Stack
Next.js (App Router) dengan **JavaScript biasa, bukan TypeScript**. Tailwind CSS, Prisma, PostgreSQL (Neon), Auth.js, Recharts, Vitest. Target deploy: Vercel.

## Konvensi
- File `.js` / `.jsx`. Jangan menambahkan TypeScript, `.ts`, atau `.tsx`.
- Nama model, kolom, fungsi, dan variabel dalam bahasa Inggris. Teks UI dalam Bahasa Indonesia.
- Business rules ada di `lib/rules/` sebagai **fungsi murni**. Tanggal "hari ini" dan daftar libur selalu dioper sebagai parameter. Jangan memanggil `new Date()` atau Prisma di dalamnya.
- Test berdampingan dengan kodenya (`lib/rules/*.test.js`) dan dijalankan dengan Vitest.
- Filter, search, dan pagination dilakukan di query Prisma, bukan di JavaScript setelah semua data diambil.
- Otorisasi dicek di middleware **dan** di setiap Route Handler / Server Action. Role `lembaga` selalu di-scope dengan `lembagaId` di query.
- Hash password dengan `bcryptjs`. Jangan menyimpan password polos.
- Rahasia hanya lewat environment variable (`.env.local`, jangan di-commit). Sediakan `.env.example`.
- Ingat batas Vercel: serverless, tanpa worker, scheduler, atau proses yang berjalan lama. Jangan menambahkan fitur yang membutuhkannya.
- Jangan membuat file debug atau script sementara di root project.

## Perintah
```bash
npm run dev                 # development
npm test                    # Vitest
npm run lint
npm run db:migrate          # buat migrasi baru dari perubahan schema
npm run db:deploy           # terapkan migrasi ke database (Neon)
npm run db:seed             # isi ulang data demo
npm run db:studio           # lihat isi database
npm run build               # harus lulus sebelum deploy
```

Perintah `db:*` membaca `.env.local` lewat `dotenv-cli`. Jangan memakai `npx prisma ...` langsung: Prisma hanya membaca `.env`, sehingga muncul error `Environment variable not found: DATABASE_URL`.

## Definition of done per tahap
- `npm test` dan `npm run build` lulus
- Bisa dicoba dengan ketiga akun demo (admin, pengawas, lembaga)
- Tidak ada rahasia atau data nyata di repo

## Kapan menjalankan verifikasi
- `npm test`, `npm run lint`, dan `npm run build` dijalankan **sekali, saat pemilik project menyuruh push**, sebelum `git push`. Kalau gagal, perbaiki dulu dan jangan push.
- **Jangan** menjalankan ulang setelah setiap perubahan kecil atau setiap commit lokal. Pemilik project sering menambah permintaan sebelum push, dan verifikasi berulang membuang waktu.
- Pengecualian: saat menulis test baru dengan TDD, menjalankan test file yang sedang dikerjakan boleh (mis. `npx vitest run lib/rules/expiry.test.js`).

## Progress (update per 2026-12-05)

Tahap 1–11 (termasuk 8b, 8c, dan 10b) selesai (lihat SPEC.md bagian 10). Semua tahap di SPEC sudah selesai.

- Live: https://sertipantau.vercel.app (auto-deploy dari push ke `main` di GitHub `IdhamArfiandono/sertipantau`)
- Neon sudah dimigrasi dan di-seed (8 LS, 200 klien, ±560 penilikan, 34 libur, 10 resolusi (5 disetujui admin, 4 diajukan akun lembaga, 1 ditolak pengawas), 7 teguran (LS akun lembaga: 2 belum dibaca), 7 klien segera kedaluwarsa (satu per LS, termasuk LS akun lembaga) + 2 kedaluwarsa (satu di LS akun lembaga) (satu > 30 hari: rekomendasi Bekukan), 30 klien beku dengan `frozenAt` (dua > 60 hari: rekomendasi Cabut), 3 akun `admin`/`pengawas`/`lembaga` password `demo1234`; akun `lembaga` terikat ke "PT Sertifika Nusantara")
- Env Vercel: `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`. Lokal (`.env.local`) juga `AUTH_TRUST_HOST=true`. Jangan menulis `AUTH_URL=""` (kosong membuat login gagal)

### Struktur yang sudah ada
- `lib/rules/` business rules murni + test. Tanggal diproses sebagai string `YYYY-MM-DD` (UTC) lewat `lib/rules/dates.js`. Fungsi mengembalikan string tanggal, bukan `Date`
- `lib/seed/seedDatabase.js` logika seed (dipakai `prisma/seed.js` dan nanti `POST /api/demo/reset`)
- `lib/auth/permissions.js` aturan akses murni + test: `canAccessPath`, `clientScopeWhere(user)` (lembaga → `{ lembagaId }`, fail closed), `canEditClient` (hanya admin, Tahap 11), `canApplySanction` (admin & pengawas: Bekukan/Cabut rule 5.8 dan 5.9), `canDeleteClient`, `canSubmitResolution` (lembaga & admin), `canReviewResolution` (admin & pengawas), `safeRedirectPath`
- `lib/auth/session.js` (server-only): `getCurrentUser`, `requireUser`, `requireRole(roles)` untuk halaman; `requireApiUser(roles)` untuk Route Handler (kembalikan `{ user }` atau `{ response }`)
- `auth.config.js` (ringan, dipakai proxy; berisi callbacks `jwt`/`session`/`authorized`, `trustHost: true`), `auth.js` (Credentials + Prisma + bcrypt), `proxy.js` (Next 16: pengganti `middleware.js`)
- `app/login/` (form + Server Action)
- `app/(app)/` route group: `layout.js` (requireUser + sidebar kiri gelap, di mobile jadi bar atas; `NavLinks.jsx` dengan ikon SVG inline per key `dashboard`/`clients`/`monitoring`, `LogoutButton.jsx`), `Badge.jsx` (tone hijau/kuning/oranye/merah/biru/abu)
- Loading: `app/(app)/loading.js` (skeleton saat pindah halaman antar segment), `NavigationProgress.jsx` (garis oranye di atas + isi `<main>` memudar lewat `html[data-navigating]`; dipicu klik link internal / submit form GET, hilang saat URL berubah, batas 15 detik), `PendingButton.jsx` (tombol submit dengan `useFormStatus` + `Spinner.jsx`). Form filter daftar klien memakai `next/form`
- `app/(app)/dashboard/`: kartu status (link ke `/clients?status=`), grafik `IssuedChart.jsx` (Recharts, satu seri biru `#257de0`, bar maks 24px, tabel alternatif di `<details>`), pilihan tahun via link `?year=`, tabel per LS (angka link ke `/clients?status=&lembaga=`)
- `lib/dashboard/stats.js` + test: `summarizeStatusCounts`, `buildLembagaTable`, `countIssuedPerMonth`, `yearRange`, `parseYear`
- `app/(app)/clients/`: daftar (tab status + filter GET + pagination), `[id]` detail, `new`, `[id]/edit`, `actions.js` (create/update/delete, role dicek di tiap action), `ClientForm.jsx` (useActionState), `formOptions.js`
- `lib/clients/` fungsi murni + test: `query.js` (`parseClientFilters`, `buildClientWhere` dengan scope role di-spread terakhir, `getPagination`, `toQueryString`, `parseClientId`, label status/jenis usaha), `validate.js` (`validateClientInput`), `compliance.js` (`buildClientCompliance`: tenggat + status + pelanggaran per klien, stage `sertifikat`/`penilikan_N`)
- `lib/today.js` `todayKey()` (tanggal Asia/Jakarta, satu-satunya pemanggil `new Date()` untuk "hari ini"), `lib/format.js` (`formatDate`, `formatNumber`, `toInputDate`)
- Param URL daftar klien: `status`, `q`, `lembaga`, `province`, `type`, `page` (dipakai link dari dashboard Tahap 6)
- Stage `Resolution`: `"sertifikat"` dan `"penilikan_N"`
- Status/target penilikan di detail dihitung dari rule (bukan kolom `Surveillance.status`/`targetDate`). Edit klien menyinkronkan baris Surveillance (upsert per sequence, hapus sequence berlebih)
- `lib/monitoring/` fungsi murni + test: `resolution.js` (status `diajukan`/`disetujui`/`ditolak`, `toResolutionView`, `getFollowUpStatus` → `belum`/`menunggu`/`ditolak`/`sudah`, `validateResolutionInput`, `planSubmission`, `planReview`), `violations.js` (`buildViolations`: satu baris per pelanggaran, pakai `buildClientCompliance`), `query.js` (param URL `violation`, `followup`, `lembaga`, `type`, `page`)
- `app/(app)/monitoring/`: `page.js` (requireRole admin/pengawas, tab status tindak lanjut + filter + pagination), `actions.js` (`submitResolution`, `reviewResolution`; role dicek, pelanggaran dihitung ulang dari DB, `updateMany` bersyarat status untuk race, P2003 = sesi basi, `refresh()`), `ResolutionActions.jsx` (form dalam `<details>`)
- `lib/rules/expiry.js` + test: `getExpiryStatus(expiresAt, today, threshold=90)` (rule 5.7, kembalikan `{ status, label, daysLeft }`), `getClientExpiry(client, today)` (hanya status aktif)
- `lib/clients/expiry.js` + test: `expiringClientsWhere(user, today)` (Prisma where: aktif, `expiresAt <= today+90`, scope role), `groupExpiringClients` (soon/expired, urut terdekat)
- Pemberitahuan kedaluwarsa: seksi di dashboard, badge jumlah di menu Dashboard (semua role, scoped), `ExpiryBadge.jsx` di daftar klien (kolom Kedaluwarsa) dan header detail klien
- Tahap 8b: `lib/rules/status.js` + test (`recommendStatusChange`, rule 5.8: aktif kedaluwarsa > 30 hari → bekukan, beku > 60 hari → cabut, `frozenAt` null → tanpa rekomendasi). `lib/clients/status.js` + test (`checkStatusTransition`, `nextFrozenAt`, `startsNewCertificationCycle`, `statusRecommendationWhere`). Kolom `Client.frozenAt` (migrasi `client_frozen_at`, tanpa backfill)
- `app/(app)/clients/actions.js`: `updateClient` membaca status lama, menegakkan aturan transisi, update dengan `where: { id, status: lama }`, cabut → proses menghapus `Resolution` dan `Warning`; `applyStatusRecommendation(clientId, target)` (canEditClient, hitung ulang rule, updateMany bersyarat, `refresh()`). `StatusRecommendation.jsx` (banner detail / tombol compact dashboard, `window.confirm`)
- Tahap 8c: `lib/rules/sanction-ladder.js` + test (`nextSanctionStep`, rule 5.9: Teguran 1 → Teguran 2 → Bekukan; tindak lanjut disetujui menutup; klien non-aktif → null). Tabel `Warning` (lembagaId snapshot LS tujuan, unik per klien+stage+level). `lib/monitoring/warnings.js` + test (`notificationsWhere` scope lembaga paling akhir, `validateWarningMessage`, `defaultWarningMessage`, `stageLabel`, `toWarningView`). `buildViolations` kini membawa `warnings` dan `nextStep` per baris
- Monitoring: kolom "Rekomendasi" (rule 5.6) diganti "Sanksi" (`SanctionActions.jsx`: `SendWarningForm`, `FreezeButton`); action `sendWarning(clientId, stage, level)` (level harus = nextStep hasil hitung ulang, P2002 = sudah dikirim) dan `freezeForViolation(clientId, stage)` (updateMany status aktif, frozenAt hari ini)
- `/notifications` (route khusus lembaga di `ROUTE_RULES`): `page.js`, `actions.js` (`markWarningRead`, `markAllWarningsRead`), `MarkReadButton.jsx`. `WarningList.jsx` dipakai juga di dashboard lembaga (kotak teguran belum dibaca) dan detail klien (riwayat teguran). Sidebar: menu Pemberitahuan + badge belum dibaca (layout `Promise.all`)
- Tabel per LS di dashboard: nama LS dan Total link ke `/clients?lembaga=<id>`
- Tahap 9: `README.md` (akun demo, tabel hak akses, business rules, cara menjalankan lokal), screenshot di `docs/screenshots/` (diambil dari situs live, viewport 1440 lebar; ambil ulang kalau tampilan berubah)
- Tahap 10: `lib/clients/import.js` + test (`IMPORT_COLUMNS` satu sumber kolom untuk parser dan template, `normalizeCell` (Date → `toDateKey`, angka → `toPrecision(15)` buang noise float), `readImportSheet` (header tak peka urutan/huruf, lewati baris kosong, nomor baris Excel, maks 500), `validateImportRows` (pakai `validateClientInput`, kode LS → lembagaId, sertifikat kembar di file/DB, label atau kunci untuk jenis usaha/status), `sanitizeImportPayload`). `app/(app)/clients/import/`: `page.js`, `ImportForm.jsx` (pratinjau → `ConfirmStep`), `actions.js` (`previewImport` tanpa simpan; `confirmImport` validasi ulang, satu baris gagal = tidak ada yang disimpan, `$transaction` interaktif timeout 30 dtk, `createManyAndReturn` + jadwal penilikan dipasangkan via nomor sertifikat), `template/route.js` (write-excel-file, sheet Klien hanya header + sheet Petunjuk). `/clients/import` masuk regex staf di `ROUTE_RULES`. `next.config.mjs`: `experimental.serverActions.bodySizeLimit: "2mb"` (file maks 1 MB)
- Tahap 10b: kolom `ID` (opsional di header) di `IMPORT_COLUMNS`; `validateImportRows(rows, { lembagas, existingClients, today }, mode)` dengan `IMPORT_MODES` `tambah`/`perbarui`, hasil valid membawa `action` (`create`/`update`/`unchanged`) + `changes` (`changedFields`). Cek nama+LS hanya untuk klien baru atau yang nama/LS-nya berubah (data lama yang kembar tetap bisa diperbarui). `lib/clients/workbook.js` + test (`clientToCells`, `buildClientWorkbook` = export & template, round-trip test, `exportFileName`). `lib/clients/importWriter.js` + test (`createImportedClients`, `updateImportedClients(tx, ...)`: update `where { id, status lama }`, cabut→proses hapus Resolution/Warning, jadwal disinkronkan hanya jika tanggal terbit/jenis usaha berubah). `app/(app)/clients/export/route.js` (`buildClientWhere`, maks 5000 baris). **Export, impor, dan template hanya admin**: aturan `/clients/(import|export)` di `ROUTE_RULES` (sebelum aturan staf), `canTransferClients(role)` di `permissions.js` dipakai action impor dan tombol di daftar klien, `requireApiUser(["admin"])` di route, `requireRole(["admin"])` di halaman impor. Halaman impor `maxDuration = 60`, transaksi timeout 60 dtk. `inactiveLembagaError` di `validate.js` dipakai impor dan `createClient`/`updateClient`; `selectableLembagas` di `formOptions.js` (LS aktif + LS klien saat ini)
- `app/(app)/FollowUpStatus.jsx`: tampilan status tindak lanjut, dipakai detail klien dan Monitoring
- Pagination tabel: `lib/pagination.js` + test (`pageItems(current, total)`: nomor halaman + `GAP`, maks 7 item, halaman pertama/terakhir/tetangga selalu tampil) dan `app/(app)/Pagination.jsx` (Server Component, prop `hrefFor(page)` supaya filter URL ikut), dipakai daftar klien dan Monitoring
- Sidebar: menu Monitoring hanya admin & pengawas; keduanya melihat badge jumlah `diajukan` (`prisma.resolution.count` di layout)
- Tahap 11 (pemisahan peran): lembaga = pelapor, pengawas = penilai, admin = pengelola data. `/clients/new` dan `/clients/[id]/edit` hanya admin di `ROUTE_RULES`. `planReview` menolak pengaju meninjau pengajuannya sendiri (`existing.userId === userId`); `toResolutionView` membawa `submittedById` (tombol tinjau disembunyikan untuk pengajuan sendiri). Detail klien punya bagian "Pelanggaran dan tindak lanjut" (`buildViolations` satu klien) dengan `SubmitResolutionForm` untuk lembaga/admin, memanggil `submitResolution` dari `monitoring/actions.js` (scope `clientScopeWhere` di `findViolation`). Di Monitoring form pengajuan hanya untuk admin

### Keputusan
- Tampilan admin: sidebar kiri (permintaan pemilik project)
- Tidak ada label "demo", banner, atau panel akun demo di UI. Info akun demo hanya di README (Tahap 9)
- `cacheComponents` dan `partialPrefetching` dimatikan di `next.config.mjs` (semua halaman bergantung sesi)
- Tindak lanjut pelanggaran: lembaga mengajukan dari detail klien, pengawas atau admin menyetujui/menolak (maker-checker, SPEC 6.4, Tahap 11). Admin juga boleh langsung menandai. Pengawas tidak mengajukan dan tidak mengedit klien (keputusan pemilik project: pengawas murni penilai, supaya tidak bisa menghapus pelanggaran lewat edit tanggal)
- next-auth dikunci ke `5.0.0-beta.32`
- Monitoring memuat semua klien bersertifikat (aktif, beku, cabut). "Belum Lapor" sertifikat dihitung pelanggaran hanya setelah tenggat lewat
- Filter LS & jenis usaha di Prisma; jenis pelanggaran, status tindak lanjut, dan pagination Monitoring di JavaScript karena pelanggaran dihitung, tidak disimpan (pengecualian yang disengaja dari konvensi)
- Rekomendasi sanksi (rule 5.6) = `recommendSanction(mulai, selesai ?? hari ini)`: mulai = tenggat/target, selesai = tanggal lapor/pelaksanaan. Konsisten dengan ambang rule 5.2
- Pengajuan admin langsung `disetujui` (admin pengaju sekaligus peninjau). Pengajuan ulang setelah ditolak memakai baris yang sama
- Commit: author `Idham Arfiandono <m.idhamarf@gmail.com>`, **tanpa** baris `Co-Authored-By` Claude

### Catatan teknis
- Next.js 16.5: baca `node_modules/next/dist/docs/` sebelum memakai API (lihat AGENTS.md). `searchParams` di page adalah Promise
- Test di `lib/` harus memakai import relatif (`../auth/permissions.js`): `vitest.config.mjs` tidak punya alias `@/`
- File `"use server"` hanya boleh export fungsi async
- Kalau `npm test` tiba-tiba gagal semua dengan `Cannot read properties of undefined (reading 'config')`, jalankan ulang. Sering muncul pada run pertama setelah `npm run build`. Penyebabnya belum diketahui, bukan bug kode
- Matikan `next dev` sebelum `npm run build`: proses dev mengunci DLL Prisma (`EPERM ... query_engine-windows.dll.node`)
- Kalau laptop/sesi mati: cek file berisi null byte dan `node_modules/.bin`; perbaiki dengan `rm -rf node_modules && npm ci`
- Seed memakai `TRUNCATE ... RESTART IDENTITY CASCADE` (bukan `deleteMany`), jadi id selalu sama setiap seed ulang: user admin/pengawas/lembaga = 1/2/3, LS 1–8 (SNU = 1), klien 1–200. Jangan kembali ke `deleteMany`: JWT menyimpan id user dan `lembagaId`, id baru membuat sesi lama rusak. Kalau menambah tabel baru, masukkan juga ke daftar TRUNCATE
- `npm audit`: 4 high dari Prisma CLI (dev only), perbaikannya butuh Prisma 7, sengaja dibiarkan
