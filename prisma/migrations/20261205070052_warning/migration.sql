-- CreateEnum
CREATE TYPE "WarningLevel" AS ENUM ('teguran_1', 'teguran_2');

-- CreateTable
CREATE TABLE "Warning" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "lembagaId" INTEGER NOT NULL,
    "stage" TEXT NOT NULL,
    "level" "WarningLevel" NOT NULL,
    "message" TEXT NOT NULL,
    "issuedAt" DATE NOT NULL,
    "issuedById" INTEGER NOT NULL,
    "readAt" DATE,

    CONSTRAINT "Warning_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Warning_lembagaId_readAt_idx" ON "Warning"("lembagaId", "readAt");

-- CreateIndex
CREATE UNIQUE INDEX "Warning_clientId_stage_level_key" ON "Warning"("clientId", "stage", "level");

-- AddForeignKey
ALTER TABLE "Warning" ADD CONSTRAINT "Warning_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Warning" ADD CONSTRAINT "Warning_lembagaId_fkey" FOREIGN KEY ("lembagaId") REFERENCES "Lembaga"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Warning" ADD CONSTRAINT "Warning_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
