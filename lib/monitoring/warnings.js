// Teguran ke LS dan pemberitahuan untuk akun lembaga (rule 5.9, SPEC 6.7).
// Fungsi murni: tanpa Prisma dan tanpa "hari ini".
import { clientScopeWhere } from "../auth/permissions.js";
import { toDateKey } from "../rules/dates.js";
import { SANCTION_STEP_LABELS } from "../rules/sanction-ladder.js";

const MESSAGE_MAX_LENGTH = 1000;

/**
 * Prisma `where` untuk tabel Warning.
 * Akun lembaga SELALU dibatasi ke lembagaId miliknya: scope ditaruh paling
 * akhir supaya filter tambahan (`extra`) tidak bisa menimpanya.
 * Kolom Warning.lembagaId adalah LS tujuan saat teguran dikirim.
 */
export function notificationsWhere(user, { unreadOnly = false, extra = {} } = {}) {
  return {
    ...extra,
    ...(unreadOnly ? { readAt: null } : {}),
    ...clientScopeWhere(user),
  };
}

/** @returns {{ message: string } | { error: string }} */
export function validateWarningMessage(value) {
  const message = typeof value === "string" ? value.trim() : "";
  if (!message) return { error: "Isi teguran wajib diisi" };
  if (message.length > MESSAGE_MAX_LENGTH) return { error: `Isi teguran maksimal ${MESSAGE_MAX_LENGTH} karakter` };
  return { message };
}

/** "sertifikat" -> "Pelaporan sertifikat", "penilikan_2" -> "Penilikan 2". */
export function stageLabel(stage) {
  if (stage === "sertifikat") return "Pelaporan sertifikat";
  const match = /^penilikan_(\d)$/.exec(stage ?? "");
  return match ? `Penilikan ${match[1]}` : stage;
}

/** Isi awal form teguran (boleh diubah pengirim). */
export function defaultWarningMessage({ level, clientName, label }) {
  return (
    `${SANCTION_STEP_LABELS[level]}: klien ${clientName} tercatat "${label}". ` +
    "Mohon segera lakukan perbaikan dan laporkan ke otoritas."
  );
}

/** Baris Warning dari database -> bentuk sederhana untuk UI. */
export function toWarningView(row) {
  return {
    id: row.id,
    stage: row.stage,
    level: row.level,
    levelLabel: SANCTION_STEP_LABELS[row.level],
    message: row.message,
    issuedAt: toDateKey(row.issuedAt),
    readAt: toDateKey(row.readAt ?? null),
    issuedBy: row.issuedBy?.username ?? null,
  };
}
