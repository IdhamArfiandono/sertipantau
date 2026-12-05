"use server";

// Impor klien dari Excel, dua langkah:
// 1. previewImport: baca file + validasi. TIDAK menyimpan apa pun.
// 2. confirmImport: baris dari pratinjau dikirim balik oleh browser. Data itu
//    tidak dipercaya: divalidasi ULANG di server (LS, aturan form, nomor
//    sertifikat di database). Jika ada yang tidak lolos lagi, tidak ada yang
//    disimpan, supaya yang tersimpan sama persis dengan yang dilihat di pratinjau.
// Role dicek di setiap action (lapis kedua setelah proxy).
import { refresh } from "next/cache";
import { Prisma } from "@prisma/client";
import { readSheet } from "read-excel-file/node";
import { getCurrentUser } from "@/lib/auth/session";
import { canEditClient } from "@/lib/auth/permissions";
import {
  MAX_IMPORT_FILE_BYTES,
  readImportSheet,
  sanitizeImportPayload,
  validateImportRows,
} from "@/lib/clients/import";
import { nextFrozenAt } from "@/lib/clients/status";
import { buildSurveillanceSchedule } from "@/lib/rules/surveillance";
import { todayKey } from "@/lib/today";
import prisma from "@/lib/prisma";

const DENIED = { error: "Anda tidak memiliki akses untuk mengimpor klien." };

/** Data pembanding dari database: kode LS dan nomor sertifikat yang sudah dipakai. */
async function loadValidationContext(rows) {
  const certificateNumbers = [...new Set(rows.map((r) => r.values.certificateNumber).filter(Boolean))];
  const [lembagas, existing] = await Promise.all([
    prisma.lembaga.findMany({ select: { id: true, code: true } }),
    certificateNumbers.length > 0
      ? prisma.client.findMany({
          where: { certificateNumber: { in: certificateNumbers, mode: "insensitive" } },
          select: { certificateNumber: true },
        })
      : [],
  ]);
  return {
    lembagaIdByCode: new Map(lembagas.map((l) => [l.code, l.id])),
    existingCertificateNumbers: new Set(existing.map((c) => c.certificateNumber)),
  };
}

function fileErrorMessage(error) {
  if (error?.name === "InvalidInputError" && error.code === "XLS_FILE_NOT_SUPPORTED") {
    return "Format .xls lama tidak didukung. Simpan ulang file sebagai .xlsx.";
  }
  return "File tidak bisa dibaca. Pastikan file berformat .xlsx (Excel).";
}

export async function previewImport(_prevState, formData) {
  const user = await getCurrentUser();
  if (!user || !canEditClient(user.role)) return DENIED;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Pilih file Excel (.xlsx) terlebih dahulu." };
  if (file.size > MAX_IMPORT_FILE_BYTES) return { error: "Ukuran file maksimal 1 MB." };
  if (!file.name.toLowerCase().endsWith(".xlsx")) return { error: "File harus berformat .xlsx." };

  let sheetRows;
  try {
    // Sheet pertama = data klien (template menaruh petunjuk di sheet kedua).
    sheetRows = await readSheet(Buffer.from(await file.arrayBuffer()));
  } catch (error) {
    return { error: fileErrorMessage(error) };
  }

  const sheet = readImportSheet(sheetRows);
  if (sheet.error) return { error: sheet.error };
  if (sheet.rows.length === 0) return { error: "Tidak ada baris data di bawah header." };

  const { valid, invalid } = validateImportRows(sheet.rows, await loadValidationContext(sheet.rows));
  return {
    fileName: file.name,
    // Hanya nilai mentah (string) yang dikirim ke browser; data siap simpan
    // dibuat ulang saat konfirmasi.
    valid: valid.map(({ rowNumber, values }) => ({ rowNumber, values })),
    invalid,
  };
}

/** "YYYY-MM-DD" -> Date UTC tengah malam; null dibiarkan. */
function toDbDate(value) {
  return typeof value === "string" ? new Date(`${value}T00:00:00.000Z`) : value;
}

export async function confirmImport(_prevState, formData) {
  const user = await getCurrentUser();
  if (!user || !canEditClient(user.role)) return DENIED;

  const payload = sanitizeImportPayload(formData.get("rows"));
  if (payload.error) return { error: payload.error };

  const { valid, invalid } = validateImportRows(payload.rows, await loadValidationContext(payload.rows));
  if (invalid.length > 0) {
    return {
      error: `${invalid.length} baris tidak lolos lagi (mis. nomor sertifikat baru saja dipakai). Tidak ada yang disimpan. Unggah ulang file untuk pratinjau terbaru.`,
    };
  }

  const today = todayKey();
  const clients = valid.map(({ data }) => ({
    ...data,
    frozenAt: toDbDate(nextFrozenAt({ from: null, to: data.status, frozenAt: null, today })),
  }));

  try {
    await prisma.$transaction(
      async (tx) => {
        const created = await tx.client.createManyAndReturn({
          data: clients,
          select: { id: true, certificateNumber: true },
        });
        // Urutan hasil createManyAndReturn tidak dijamin, jadi jadwal penilikan
        // dipasangkan lewat nomor sertifikat (unik), bukan lewat urutan.
        const idByCertificate = new Map(created.map((c) => [c.certificateNumber, c.id]));
        const surveillances = clients.flatMap((client) =>
          client.issuedAt && client.certificateNumber
            ? buildSurveillanceSchedule(client.issuedAt, client.businessType).map(({ sequence, targetDate }) => ({
                clientId: idByCertificate.get(client.certificateNumber),
                sequence,
                targetDate: new Date(`${targetDate}T00:00:00.000Z`),
              }))
            : [],
        );
        if (surveillances.length > 0) await tx.surveillance.createMany({ data: surveillances });
      },
      // Neon paket gratis bisa lambat saat "bangun"; batas bawaan 5 detik terlalu ketat.
      { maxWait: 10_000, timeout: 30_000 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "Ada nomor sertifikat yang baru saja dipakai klien lain. Tidak ada yang disimpan. Unggah ulang file." };
    }
    throw error;
  }

  refresh();
  return { saved: clients.length };
}
