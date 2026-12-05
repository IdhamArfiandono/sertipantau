-- Tanpa backfill: tanggal mulai beku klien lama tidak bisa diketahui.
-- frozenAt kosong berarti rule 5.8 tidak memberi rekomendasi cabut (fail safe).
-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "frozenAt" DATE;
