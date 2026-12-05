-- CreateEnum
CREATE TYPE "ResolutionStatus" AS ENUM ('diajukan', 'disetujui', 'ditolak');

-- AlterTable
ALTER TABLE "Resolution" ADD COLUMN     "reviewNote" TEXT,
ADD COLUMN     "reviewedAt" DATE,
ADD COLUMN     "reviewedById" INTEGER,
ADD COLUMN     "status" "ResolutionStatus" NOT NULL DEFAULT 'diajukan';

-- CreateIndex
CREATE INDEX "Resolution_status_idx" ON "Resolution"("status");

-- AddForeignKey
ALTER TABLE "Resolution" ADD CONSTRAINT "Resolution_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: sebelum alur pengajuan ada, setiap baris Resolution berarti
-- pelanggaran sudah ditindaklanjuti. Pengajunya dianggap juga peninjaunya.
UPDATE "Resolution"
SET "status" = 'disetujui', "reviewedById" = "userId", "reviewedAt" = "resolvedAt";
