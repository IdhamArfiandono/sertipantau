"use server";

// Tandai teguran sudah dibaca. Hanya akun lembaga, dan hanya teguran untuk LS-nya:
// notificationsWhere selalu menambahkan lembagaId milik akun di WHERE, jadi id
// teguran LS lain tidak ter-update (count = 0) walaupun dikirim lewat POST manual.
import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { ROLES } from "@/lib/auth/permissions";
import { notificationsWhere } from "@/lib/monitoring/warnings";
import { todayKey } from "@/lib/today";
import prisma from "@/lib/prisma";

const DENIED = { error: "Anda tidak memiliki akses untuk tindakan ini." };

const readAtToday = () => new Date(`${todayKey()}T00:00:00.000Z`);

/** Dipakai lewat markWarningRead.bind(null, warningId). */
export async function markWarningRead(warningId) {
  const user = await getCurrentUser();
  if (user?.role !== ROLES.LEMBAGA) return DENIED;
  if (!Number.isInteger(warningId)) return { error: "Teguran tidak ditemukan." };

  const { count } = await prisma.warning.updateMany({
    where: notificationsWhere(user, { unreadOnly: true, extra: { id: warningId } }),
    data: { readAt: readAtToday() },
  });
  if (count === 0) return { error: "Teguran tidak ditemukan atau sudah dibaca." };

  refresh();
  return { ok: true };
}

export async function markAllWarningsRead() {
  const user = await getCurrentUser();
  if (user?.role !== ROLES.LEMBAGA) return DENIED;

  await prisma.warning.updateMany({
    where: notificationsWhere(user, { unreadOnly: true }),
    data: { readAt: readAtToday() },
  });

  refresh();
  return { ok: true };
}
