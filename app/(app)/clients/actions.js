"use server";

// Server Action tambah/edit/hapus klien.
// Server Action bisa dipanggil langsung lewat POST tanpa membuka halamannya,
// jadi role dicek ulang di SETIAP action (lapis kedua setelah proxy).
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth/session";
import { canApplySanction, canDeleteClient, canEditClient, clientScopeWhere } from "@/lib/auth/permissions";
import { checkStatusTransition, nextFrozenAt, startsNewCertificationCycle } from "@/lib/clients/status";
import { inactiveLembagaError, validateClientInput } from "@/lib/clients/validate";
import { recommendStatusChange } from "@/lib/rules/status";
import { buildSurveillanceSchedule } from "@/lib/rules/surveillance";
import { todayKey } from "@/lib/today";
import prisma from "@/lib/prisma";

// File "use server" hanya boleh meng-export fungsi async, jadi ini tidak di-export.
const CLIENT_FORM_FIELDS = [
  "lembagaId",
  "name",
  "address",
  "contactPerson",
  "businessType",
  "scope",
  "province",
  "farmAreaHa",
  "productivityTonHa",
  "contractDate",
  "audit1Date",
  "audit2Date",
  "correctiveDoneDate",
  "certificateNumber",
  "issuedAt",
  "expiresAt",
  "certificateReportedAt",
  "status",
];

const DENIED = { error: "Anda tidak memiliki akses untuk mengubah data klien." };

function readForm(formData) {
  const values = {};
  for (const field of CLIENT_FORM_FIELDS) {
    const value = formData.get(field);
    values[field] = typeof value === "string" ? value : "";
  }
  return values;
}

/** Validasi isian + pastikan LS yang dipilih ada. */
async function checkInput(formData) {
  const values = readForm(formData);
  const { data, errors } = validateClientInput(values);
  if (!data) return { failed: { errors, values } };

  const lembaga = await prisma.lembaga.findUnique({ where: { id: data.lembagaId }, select: { id: true, isActive: true } });
  if (!lembaga) return { failed: { errors: { lembagaId: "Lembaga Sertifikasi tidak ditemukan" }, values } };

  return { data, values, lembaga };
}

/** Jadwal penilikan (rule 5.3) dalam bentuk baris database. */
function scheduleRows(data) {
  return buildSurveillanceSchedule(data.issuedAt, data.businessType).map(({ sequence, targetDate }) => ({
    sequence,
    targetDate: new Date(`${targetDate}T00:00:00.000Z`),
  }));
}

/** "YYYY-MM-DD" -> Date UTC tengah malam; Date dan null dibiarkan. */
function toDbDate(value) {
  return typeof value === "string" ? new Date(`${value}T00:00:00.000Z`) : value;
}

function isPrismaError(error, code) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

const DUPLICATE_CERTIFICATE = { certificateNumber: "Nomor sertifikat sudah dipakai klien lain" };

export async function createClient(_prevState, formData) {
  const user = await getCurrentUser();
  if (!user || !canEditClient(user.role)) return DENIED;

  const { data, values, lembaga, failed } = await checkInput(formData);
  if (failed) return failed;
  const inactive = inactiveLembagaError({ lembaga, currentLembagaId: null });
  if (inactive) return { errors: { lembagaId: inactive }, values };

  const frozenAt = toDbDate(nextFrozenAt({ from: null, to: data.status, frozenAt: null, today: todayKey() }));

  let clientId;
  try {
    const client = await prisma.client.create({
      data: { ...data, frozenAt, surveillances: { create: scheduleRows(data) } },
      select: { id: true },
    });
    clientId = client.id;
  } catch (error) {
    if (isPrismaError(error, "P2002")) return { errors: DUPLICATE_CERTIFICATE, values };
    throw error;
  }

  // redirect() bekerja dengan melempar error khusus, jadi harus di luar try/catch.
  redirect(`/clients/${clientId}?disimpan=1`);
}

/** Dipakai lewat updateClient.bind(null, clientId). */
export async function updateClient(clientId, _prevState, formData) {
  const user = await getCurrentUser();
  if (!user || !canEditClient(user.role)) return DENIED;
  if (!Number.isInteger(clientId)) return { error: "Klien tidak ditemukan." };

  const { data, values, lembaga, failed } = await checkInput(formData);
  if (failed) return failed;

  // Aturan perpindahan status (lib/clients/status.js) butuh status lama.
  const current = await prisma.client.findUnique({ where: { id: clientId }, select: { status: true, frozenAt: true, lembagaId: true } });
  if (!current) return { error: "Klien tidak ditemukan. Mungkin sudah dihapus.", values };
  const inactive = inactiveLembagaError({ lembaga, currentLembagaId: current.lembagaId });
  if (inactive) return { errors: { lembagaId: inactive }, values };

  const today = todayKey();
  const transitionError = checkStatusTransition({ from: current.status, to: data.status, expiresAt: data.expiresAt, today });
  if (transitionError) return { errors: { status: transitionError }, values };
  const frozenAt = toDbDate(nextFrozenAt({ from: current.status, to: data.status, frozenAt: current.frozenAt, today }));

  // Jadwal penilikan disesuaikan jika tanggal terbit atau jenis usaha berubah.
  // upsert per urutan menjaga tanggal pelaksanaan/lapor yang sudah tercatat.
  const schedule = scheduleRows(data);
  try {
    await prisma.$transaction([
      // Status lama ikut di WHERE: jika status diubah orang lain sejak dibaca,
      // update gagal (P2025) dan aturan transisi tidak terlewati.
      prisma.client.update({ where: { id: clientId, status: current.status }, data: { ...data, frozenAt } }),
      // Sertifikasi ulang: riwayat sanksi sertifikat lama tidak dibawa ke sertifikat baru.
      ...(startsNewCertificationCycle(current.status, data.status)
        ? [prisma.resolution.deleteMany({ where: { clientId } }), prisma.warning.deleteMany({ where: { clientId } })]
        : []),
      prisma.surveillance.deleteMany({ where: { clientId, sequence: { gt: schedule.length } } }),
      ...schedule.map((row) =>
        prisma.surveillance.upsert({
          where: { clientId_sequence: { clientId, sequence: row.sequence } },
          create: { clientId, ...row },
          update: { targetDate: row.targetDate },
        }),
      ),
    ]);
  } catch (error) {
    if (isPrismaError(error, "P2002")) return { errors: DUPLICATE_CERTIFICATE, values };
    if (isPrismaError(error, "P2025")) {
      return { error: "Klien tidak ditemukan atau baru saja diubah pengguna lain. Muat ulang halaman.", values };
    }
    throw error;
  }

  redirect(`/clients/${clientId}?disimpan=1`);
}

/** Dipakai lewat deleteClient.bind(null, clientId). Hanya admin. */
export async function deleteClient(clientId) {
  const user = await getCurrentUser();
  if (!user || !canDeleteClient(user.role)) throw new Error("Akses ditolak");
  if (!Number.isInteger(clientId)) throw new Error("Klien tidak ditemukan");

  try {
    // Penilikan dan tindak lanjut ikut terhapus (onDelete: Cascade di schema).
    await prisma.client.delete({ where: { id: clientId } });
  } catch (error) {
    // Sudah dihapus sebelumnya: anggap berhasil.
    if (!isPrismaError(error, "P2025")) throw error;
  }

  redirect("/clients?dihapus=1");
}

/**
 * Terapkan rekomendasi rule 5.8 (Bekukan / Cabut) dengan satu tombol.
 * Dipakai lewat applyStatusRecommendation.bind(null, clientId, targetStatus).
 * Status tujuan tidak diambil dari form: rekomendasi dihitung ulang dari database,
 * dan harus sama dengan tujuan yang ditampilkan saat tombol ditekan.
 */
export async function applyStatusRecommendation(clientId, target) {
  const user = await getCurrentUser();
  if (!user || !canApplySanction(user.role)) return DENIED;
  if (!Number.isInteger(clientId)) return { error: "Klien tidak ditemukan." };

  const client = await prisma.client.findFirst({
    where: { id: clientId, ...clientScopeWhere(user) },
    select: { status: true, expiresAt: true, frozenAt: true },
  });
  if (!client) return { error: "Klien tidak ditemukan." };

  const today = todayKey();
  const recommendation = recommendStatusChange(client, today);
  if (!recommendation || recommendation.to !== target) {
    return { error: "Rekomendasi sudah tidak berlaku. Muat ulang halaman." };
  }

  const frozenAt = toDbDate(nextFrozenAt({ from: client.status, to: target, frozenAt: client.frozenAt, today }));
  const { count } = await prisma.client.updateMany({
    where: { id: clientId, status: client.status },
    data: { status: target, frozenAt },
  });
  if (count === 0) return { error: "Status klien baru saja diubah pengguna lain. Muat ulang halaman." };

  refresh();
  return { ok: true };
}
