-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('admin', 'pengawas', 'lembaga');

-- CreateEnum
CREATE TYPE "BusinessType" AS ENUM ('perusahaan', 'kelompok_tani');

-- CreateEnum
CREATE TYPE "ClientStatus" AS ENUM ('aktif', 'beku', 'cabut', 'proses');

-- CreateEnum
CREATE TYPE "SurveillanceStatus" AS ENUM ('terjadwal', 'selesai', 'terlambat');

-- CreateTable
CREATE TABLE "Lembaga" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "accreditedAt" DATE NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Lembaga_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "lembagaId" INTEGER,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Client" (
    "id" SERIAL NOT NULL,
    "lembagaId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "contactPerson" TEXT NOT NULL,
    "businessType" "BusinessType" NOT NULL,
    "scope" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "farmAreaHa" DECIMAL(10,2) NOT NULL,
    "productivityTonHa" DECIMAL(6,2) NOT NULL,
    "contractDate" DATE,
    "audit1Date" DATE,
    "audit2Date" DATE,
    "correctiveDoneDate" DATE,
    "certificateNumber" TEXT,
    "issuedAt" DATE,
    "expiresAt" DATE,
    "certificateReportedAt" DATE,
    "status" "ClientStatus" NOT NULL DEFAULT 'proses',

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Surveillance" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "sequence" INTEGER NOT NULL,
    "targetDate" DATE NOT NULL,
    "conductedAt" DATE,
    "reportedAt" DATE,
    "status" "SurveillanceStatus" NOT NULL DEFAULT 'terjadwal',

    CONSTRAINT "Surveillance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Resolution" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "stage" TEXT NOT NULL,
    "resolvedAt" DATE NOT NULL,
    "note" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,

    CONSTRAINT "Resolution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Holiday" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Lembaga_name_key" ON "Lembaga"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Lembaga_code_key" ON "Lembaga"("code");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "Client_certificateNumber_key" ON "Client"("certificateNumber");

-- CreateIndex
CREATE INDEX "Client_lembagaId_status_idx" ON "Client"("lembagaId", "status");

-- CreateIndex
CREATE INDEX "Client_status_idx" ON "Client"("status");

-- CreateIndex
CREATE INDEX "Client_name_idx" ON "Client"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Surveillance_clientId_sequence_key" ON "Surveillance"("clientId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "Resolution_clientId_stage_key" ON "Resolution"("clientId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "Holiday_date_key" ON "Holiday"("date");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_lembagaId_fkey" FOREIGN KEY ("lembagaId") REFERENCES "Lembaga"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_lembagaId_fkey" FOREIGN KEY ("lembagaId") REFERENCES "Lembaga"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Surveillance" ADD CONSTRAINT "Surveillance_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resolution" ADD CONSTRAINT "Resolution_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resolution" ADD CONSTRAINT "Resolution_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

