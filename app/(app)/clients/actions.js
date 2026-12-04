"use server";

// Server Action tambah/edit/hapus klien.
// Server Action bisa dipanggil langsung lewat POST tanpa membuka halamannya,
// jadi role dicek ulang di SETIAP action (lapis kedua setelah proxy).
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth/session";
import { canDeleteClient, canEditClient } from "@/lib/auth/permissions";
import { validateClientInput } from "@/lib/clients/validate";
import { buildSurveillanceSchedule } from "@/lib/rules/surveillance";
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

  const lembaga = await prisma.lembaga.findUnique({ where: { id: data.lembagaId }, select: { id: true } });
  if (!lembaga) return { failed: { errors: { lembagaId: "Lembaga Sertifikasi tidak ditemukan" }, values } };

  return { data, values };
}

/** Jadwal penilikan (rule 5.3) dalam bentuk baris database. */
function scheduleRows(data) {
  return buildSurveillanceSchedule(data.issuedAt, data.businessType).map(({ sequence, targetDate }) => ({
    sequence,
    targetDate: new Date(`${targetDate}T00:00:00.000Z`),
  }));
}

function isPrismaError(error, code) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

const DUPLICATE_CERTIFICATE = { certificateNumber: "Nomor sertifikat sudah dipakai klien lain" };

export async function createClient(_prevState, formData) {
  const user = await getCurrentUser();
  if (!user || !canEditClient(user.role)) return DENIED;

  const { data, values, failed } = await checkInput(formData);
  if (failed) return failed;

  let clientId;
  try {
    const client = await prisma.client.create({
      data: { ...data, surveillances: { create: scheduleRows(data) } },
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

  const { data, values, failed } = await checkInput(formData);
  if (failed) return failed;

  // Jadwal penilikan disesuaikan jika tanggal terbit atau jenis usaha berubah.
  // upsert per urutan menjaga tanggal pelaksanaan/lapor yang sudah tercatat.
  const schedule = scheduleRows(data);
  try {
    await prisma.$transaction([
      prisma.client.update({ where: { id: clientId }, data }),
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
    if (isPrismaError(error, "P2025")) return { error: "Klien tidak ditemukan. Mungkin sudah dihapus.", values };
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
