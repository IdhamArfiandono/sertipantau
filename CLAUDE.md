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
