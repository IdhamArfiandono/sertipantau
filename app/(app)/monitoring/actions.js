"use server";

// Server Action tindak lanjut pelanggaran (maker-checker, SPEC 6.4) dan
// tangga sanksi (rule 5.9: kirim teguran, bekukan).
// Server Action bisa dipanggil langsung lewat POST, jadi di SETIAP action:
// role dicek ulang, input divalidasi, dan pelanggarannya dihitung ulang dari
// database (tidak percaya begitu saja pada data dari form).
import { refresh } from "next/cache";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth/session";
import {
  canApplySanction,
  canReviewResolution,
  canSendWarning,
  canSubmitResolution,
  clientScopeWhere,
} from "@/lib/auth/permissions";
import { nextFrozenAt } from "@/lib/clients/status";
import { isValidStage, planReview, planSubmission, validateResolutionInput } from "@/lib/monitoring/resolution";
import { buildViolations } from "@/lib/monitoring/violations";
import { validateWarningMessage } from "@/lib/monitoring/warnings";
import { SANCTION_STEP } from "@/lib/rules/sanction-ladder";
import { todayKey } from "@/lib/today";
import prisma from "@/lib/prisma";

const DENIED = { error: "Anda tidak memiliki akses untuk tindakan ini." };

/** "YYYY-MM-DD" -> Date UTC tengah malam (kolom @db.Date). */
function toDbDate(key) {
  return key ? new Date(`${key}T00:00:00.000Z`) : null;
}

function toDbData(data) {
  return { ...data, resolvedAt: toDbDate(data.resolvedAt), reviewedAt: toDbDate(data.reviewedAt) };
}

/** auth.js menyimpan id user sebagai string di JWT; kolom userId berupa Int. */
function userIdOf(user) {
  const id = Number(user.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Foreign key userId/reviewedById gagal: id user di sesi (JWT) sudah tidak ada,
// mis. karena data demo di-seed ulang. Jangan tampilkan error mentah.
const STALE_SESSION = { error: "Sesi Anda sudah tidak berlaku. Silakan keluar lalu masuk lagi." };

function isPrismaError(error, code) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

function str(value) {
  return typeof value === "string" ? value : "";
}

/** Cari pelanggaran aktif klien pada tahapan tertentu, dihitung ulang dari database. */
async function findViolation(user, clientId, stage, today) {
  const [client, holidays] = await Promise.all([
    prisma.client.findFirst({
      where: { id: clientId, issuedAt: { not: null }, ...clientScopeWhere(user) },
      include: {
        lembaga: { select: { name: true } },
        surveillances: true,
        resolutions: true,
        warnings: true,
      },
    }),
    prisma.holiday.findMany({ select: { date: true } }),
  ]);
  if (!client) return { violation: null, existing: null, client: null };

  const violations = buildViolations({ clients: [client], holidays: holidays.map((h) => h.date), today });
  return {
    violation: violations.find((v) => v.stage === stage) ?? null,
    existing: client.resolutions.find((r) => r.stage === stage) ?? null,
    client,
  };
}

/**
 * Ajukan tindak lanjut. Lembaga -> "diajukan"; admin -> langsung "disetujui".
 * Dipakai lewat submitResolution.bind(null, clientId, stage) bersama useActionState,
 * dari Monitoring (admin) dan detail klien (lembaga). Untuk lembaga, findViolation
 * memakai clientScopeWhere, jadi klien LS lain tidak bisa diajukan.
 */
export async function submitResolution(clientId, stage, _prevState, formData) {
  const user = await getCurrentUser();
  const userId = user && userIdOf(user);
  if (!userId || !canSubmitResolution(user.role)) return DENIED;
  if (!Number.isInteger(clientId) || !isValidStage(stage)) return { error: "Pelanggaran tidak ditemukan." };

  const today = todayKey();
  const values = { resolvedAt: str(formData.get("resolvedAt")), note: str(formData.get("note")) };
  const { data: input, errors } = validateResolutionInput(values, today);
  if (!input) return { errors, values };

  const { violation, existing } = await findViolation(user, clientId, stage, today);
  if (!violation) return { error: "Pelanggaran tidak ditemukan atau sudah tidak berlaku.", values };

  const plan = planSubmission({ existing, role: user.role, userId, input, today });
  if (plan.error) return { error: plan.error, values };

  const data = toDbData(plan.data);
  try {
    if (plan.mode === "create") {
      await prisma.resolution.create({ data: { ...data, clientId, stage } });
    } else {
      // Syarat status "ditolak" ikut di WHERE: kalau baris sudah diubah orang lain
      // sejak dibaca, tidak ada baris yang ter-update (count = 0).
      const { count } = await prisma.resolution.updateMany({
        where: { id: plan.id, status: existing.status },
        data,
      });
      if (count === 0) return { error: "Data tindak lanjut baru saja berubah. Muat ulang halaman.", values };
    }
  } catch (error) {
    // Unique (clientId, stage): user lain mengajukan lebih dulu.
    if (isPrismaError(error, "P2002")) {
      return { error: "Tindak lanjut pelanggaran ini baru saja diajukan oleh pengguna lain.", values };
    }
    if (isPrismaError(error, "P2003")) return { ...STALE_SESSION, values };
    throw error;
  }

  // Muat ulang data halaman (termasuk angka pengajuan di sidebar).
  refresh();
  return { ok: true };
}

/**
 * Pengawas atau admin menyetujui atau menolak pengajuan (bukan pengajuannya sendiri).
 * Dipakai lewat reviewResolution.bind(null, resolutionId, "approve" | "reject").
 */
export async function reviewResolution(resolutionId, decision, _prevState, formData) {
  const user = await getCurrentUser();
  const userId = user && userIdOf(user);
  if (!userId || !canReviewResolution(user.role)) return DENIED;
  if (!Number.isInteger(resolutionId)) return { error: "Pengajuan tidak ditemukan." };

  const reviewNote = str(formData?.get("reviewNote"));
  const existing = await prisma.resolution.findUnique({
    where: { id: resolutionId },
    select: { id: true, status: true, userId: true },
  });

  const plan = planReview({ existing, role: user.role, userId, decision, reviewNote, today: todayKey() });
  if (plan.error) return { error: plan.error };
  if (plan.errors) return { errors: plan.errors, values: { reviewNote } };

  let count;
  try {
    ({ count } = await prisma.resolution.updateMany({
      where: { id: plan.id, status: "diajukan" },
      data: { ...plan.data, reviewedAt: toDbDate(plan.data.reviewedAt) },
    }));
  } catch (error) {
    if (isPrismaError(error, "P2003")) return STALE_SESSION;
    throw error;
  }
  if (count === 0) return { error: "Pengajuan sudah diproses oleh pengguna lain." };

  refresh();
  return { ok: true };
}

/**
 * Kirim teguran ke LS (rule 5.9). Pengawas dan admin, tanpa persetujuan admin.
 * Dipakai lewat sendWarning.bind(null, clientId, stage, level).
 * Level harus sama dengan langkah tangga sanksi yang dihitung ulang dari database,
 * jadi Teguran 2 tidak bisa dikirim sebelum Teguran 1.
 */
export async function sendWarning(clientId, stage, level, _prevState, formData) {
  const user = await getCurrentUser();
  const userId = user && userIdOf(user);
  if (!userId || !canSendWarning(user.role)) return DENIED;
  if (!Number.isInteger(clientId) || !isValidStage(stage)) return { error: "Pelanggaran tidak ditemukan." };

  const message = str(formData.get("message"));
  const checked = validateWarningMessage(message);
  if (checked.error) return { errors: { message: checked.error }, values: { message } };

  const today = todayKey();
  const { violation, client } = await findViolation(user, clientId, stage, today);
  if (!violation) return { error: "Pelanggaran tidak ditemukan atau sudah tidak berlaku.", values: { message } };
  if (violation.nextStep !== level || level === SANCTION_STEP.FREEZE) {
    return { error: "Langkah sanksi sudah berubah. Muat ulang halaman.", values: { message } };
  }

  try {
    await prisma.warning.create({
      data: {
        clientId,
        lembagaId: client.lembagaId,
        stage,
        level,
        message: checked.message,
        issuedAt: toDbDate(today),
        issuedById: userId,
      },
    });
  } catch (error) {
    // Unique (clientId, stage, level): pengguna lain mengirim lebih dulu.
    if (isPrismaError(error, "P2002")) return { error: "Teguran ini baru saja dikirim pengguna lain.", values: { message } };
    if (isPrismaError(error, "P2003")) return { ...STALE_SESSION, values: { message } };
    throw error;
  }

  refresh();
  return { ok: true };
}

/**
 * Bekukan klien setelah Teguran 1 dan 2 tidak diindahkan (rule 5.9).
 * Dipakai lewat freezeForViolation.bind(null, clientId, stage).
 * frozenAt diisi hari ini, sehingga rule 5.8 merekomendasikan Cabut setelah 60 hari.
 */
export async function freezeForViolation(clientId, stage) {
  const user = await getCurrentUser();
  if (!user || !canApplySanction(user.role)) return DENIED;
  if (!Number.isInteger(clientId) || !isValidStage(stage)) return { error: "Pelanggaran tidak ditemukan." };

  const today = todayKey();
  const { violation } = await findViolation(user, clientId, stage, today);
  if (violation?.nextStep !== SANCTION_STEP.FREEZE) {
    return { error: "Langkah sanksi sudah berubah. Muat ulang halaman." };
  }

  const frozenAt = toDbDate(nextFrozenAt({ from: "aktif", to: "beku", frozenAt: null, today }));
  const { count } = await prisma.client.updateMany({
    where: { id: clientId, status: "aktif" },
    data: { status: "beku", frozenAt },
  });
  if (count === 0) return { error: "Status klien baru saja diubah pengguna lain. Muat ulang halaman." };

  refresh();
  return { ok: true };
}
