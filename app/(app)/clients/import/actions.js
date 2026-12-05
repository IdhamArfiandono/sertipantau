"use server";

// Impor klien dari Excel, dua langkah:
// 1. previewImport: baca file + validasi. TIDAK menyimpan apa pun.
// 2. confirmImport: baris dari pratinjau dikirim balik oleh browser. Data itu
//    tidak dipercaya: divalidasi ULANG di server (LS, ID, aturan form, duplikat,
//    aturan status). Jika ada yang tidak lolos lagi, tidak ada yang disimpan,
//    supaya yang tersimpan sama persis dengan yang dilihat di pratinjau.
// Mode "tambah" membuat klien baru; mode "perbarui" juga memperbarui klien ber-ID.
// Tidak ada mode yang menghapus klien.
// Hanya admin; role dicek di setiap action (lapis kedua setelah proxy).
import { refresh } from "next/cache";
import { Prisma } from "@prisma/client";
import { readSheet } from "read-excel-file/node";
import { getCurrentUser } from "@/lib/auth/session";
import { canTransferClients } from "@/lib/auth/permissions";
import {
  IMPORT_MODES,
  MAX_IMPORT_FILE_BYTES,
  readImportSheet,
  sanitizeImportPayload,
  validateImportRows,
} from "@/lib/clients/import";
import { createImportedClients, updateImportedClients } from "@/lib/clients/importWriter";
import { todayKey } from "@/lib/today";
import prisma from "@/lib/prisma";

const DENIED = { error: "Anda tidak memiliki akses untuk mengimpor klien." };

const CLIENT_FIELDS = {
  id: true,
  lembagaId: true,
  name: true,
  address: true,
  contactPerson: true,
  businessType: true,
  scope: true,
  province: true,
  farmAreaHa: true,
  productivityTonHa: true,
  contractDate: true,
  audit1Date: true,
  audit2Date: true,
  correctiveDoneDate: true,
  certificateNumber: true,
  issuedAt: true,
  expiresAt: true,
  certificateReportedAt: true,
  status: true,
  frozenAt: true,
};

function readMode(formData) {
  const mode = formData.get("mode");
  return IMPORT_MODES.includes(mode) ? mode : null;
}

/** Data pembanding dari database: semua LS dan klien yang ID, nomor sertifikat, atau namanya ada di file. */
async function loadValidationContext(rows, today) {
  const ids = [...new Set(rows.map((r) => r.values.id).filter((v) => /^[1-9]\d{0,9}$/.test(v)).map(Number))];
  const certificateNumbers = [...new Set(rows.map((r) => r.values.certificateNumber).filter(Boolean))];
  const names = [...new Set(rows.map((r) => r.values.name).filter(Boolean))];

  const [lembagas, existingClients] = await Promise.all([
    prisma.lembaga.findMany({ select: { id: true, code: true, isActive: true } }),
    prisma.client.findMany({
      where: {
        OR: [
          { id: { in: ids } },
          { certificateNumber: { in: certificateNumbers, mode: "insensitive" } },
          { name: { in: names, mode: "insensitive" } },
        ],
      },
      select: CLIENT_FIELDS,
    }),
  ]);
  return { lembagas, existingClients, today };
}

function fileErrorMessage(error) {
  if (error?.name === "InvalidInputError" && error.code === "XLS_FILE_NOT_SUPPORTED") {
    return "Format .xls lama tidak didukung. Simpan ulang file sebagai .xlsx.";
  }
  return "File tidak bisa dibaca. Pastikan file berformat .xlsx (Excel).";
}

export async function previewImport(_prevState, formData) {
  const user = await getCurrentUser();
  if (!user || !canTransferClients(user.role)) return DENIED;

  const mode = readMode(formData);
  if (!mode) return { error: "Pilih mode impor." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Pilih file Excel (.xlsx) terlebih dahulu.", mode };
  if (file.size > MAX_IMPORT_FILE_BYTES) return { error: "Ukuran file maksimal 1 MB.", mode };
  if (!file.name.toLowerCase().endsWith(".xlsx")) return { error: "File harus berformat .xlsx.", mode };

  let sheetRows;
  try {
    // Sheet pertama = data klien (template dan export menaruh petunjuk di sheet kedua).
    sheetRows = await readSheet(Buffer.from(await file.arrayBuffer()));
  } catch (error) {
    return { error: fileErrorMessage(error), mode };
  }

  const sheet = readImportSheet(sheetRows);
  if (sheet.error) return { error: sheet.error, mode };
  if (sheet.rows.length === 0) return { error: "Tidak ada baris data di bawah header.", mode };

  const today = todayKey();
  const { valid, invalid } = validateImportRows(sheet.rows, await loadValidationContext(sheet.rows, today), mode);
  return {
    mode,
    fileName: file.name,
    // Hanya nilai mentah (string) yang dikirim ke browser; data siap simpan
    // dibuat ulang saat konfirmasi.
    valid: valid.map(({ rowNumber, values, action, changes }) => ({ rowNumber, values, action, changes })),
    invalid,
  };
}

export async function confirmImport(_prevState, formData) {
  const user = await getCurrentUser();
  if (!user || !canTransferClients(user.role)) return DENIED;

  const mode = readMode(formData);
  if (!mode) return { error: "Mode impor tidak dikenal. Ulangi unggah file." };

  const payload = sanitizeImportPayload(formData.get("rows"));
  if (payload.error) return { error: payload.error };

  const today = todayKey();
  const context = await loadValidationContext(payload.rows, today);
  const { valid, invalid } = validateImportRows(payload.rows, context, mode);
  if (invalid.length > 0) {
    return {
      error: `${invalid.length} baris tidak lolos lagi (mis. data baru saja diubah pengguna lain). Tidak ada yang disimpan. Unggah ulang file untuk pratinjau terbaru.`,
    };
  }

  const toCreate = valid.filter((r) => r.action === "create");
  const toUpdate = valid.filter((r) => r.action === "update");
  if (toCreate.length === 0 && toUpdate.length === 0) return { error: "Tidak ada perubahan untuk disimpan." };

  const existingById = new Map(context.existingClients.map((c) => [c.id, c]));
  try {
    await prisma.$transaction(
      async (tx) => {
        await createImportedClients(tx, toCreate, today);
        await updateImportedClients(tx, toUpdate, existingById, today);
      },
      // Neon paket gratis bisa lambat saat "bangun", dan pembaruan dikerjakan
      // per klien. Batas bawaan 5 detik terlalu ketat.
      { maxWait: 10_000, timeout: 60_000 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2002" || error.code === "P2025")) {
      return { error: "Data baru saja diubah pengguna lain (nomor sertifikat atau status klien). Tidak ada yang disimpan. Unggah ulang file." };
    }
    throw error;
  }

  refresh();
  return { created: toCreate.length, updated: toUpdate.length };
}
