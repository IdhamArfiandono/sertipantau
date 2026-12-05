// Aturan tindak lanjut pelanggaran (SPEC 5.6 dan 6.4) sebagai fungsi murni.
// Alur maker-checker: lembaga mengajukan, pengawas atau admin menyetujui/menolak.
// Fungsi di sini hanya memutuskan "boleh atau tidak" dan "data apa yang ditulis".
// Penulisan ke database dilakukan Server Action di app/(app)/monitoring/actions.js.
import { canReviewResolution, canSubmitResolution, ROLES } from "../auth/permissions.js";
import { addDays, toDateKey } from "../rules/dates.js";

export const RESOLUTION_STATUS = Object.freeze({
  SUBMITTED: "diajukan",
  APPROVED: "disetujui",
  REJECTED: "ditolak",
});

// Status tindak lanjut yang tampil di UI dan dipakai filter Monitoring.
export const FOLLOW_UP = Object.freeze({
  NONE: "belum",
  PENDING: "menunggu",
  REJECTED: "ditolak",
  DONE: "sudah",
});

export const FOLLOW_UP_LABELS = Object.freeze({
  belum: "Belum ditindaklanjuti",
  menunggu: "Menunggu persetujuan",
  ditolak: "Ditolak",
  sudah: "Sudah ditindaklanjuti",
});

const NOTE_MAX_LENGTH = 500;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const STAGE_PATTERN = /^(sertifikat|penilikan_[1-4])$/;

function str(value) {
  return typeof value === "string" ? value.trim() : "";
}

/** Baris Resolution dari database -> bentuk sederhana untuk UI (tanggal sebagai "YYYY-MM-DD"). */
export function toResolutionView(row) {
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    resolvedAt: toDateKey(row.resolvedAt),
    note: row.note,
    reviewNote: row.reviewNote ?? null,
    reviewedAt: toDateKey(row.reviewedAt ?? null),
    submittedById: row.userId ?? null,
    submittedBy: row.user?.username ?? null,
    reviewedBy: row.reviewedBy?.username ?? null,
  };
}

/** Tabel SPEC 5.6: tanpa baris = belum, diajukan = menunggu, dst. */
export function getFollowUpStatus(resolution) {
  switch (resolution?.status) {
    case RESOLUTION_STATUS.SUBMITTED:
      return FOLLOW_UP.PENDING;
    case RESOLUTION_STATUS.REJECTED:
      return FOLLOW_UP.REJECTED;
    case RESOLUTION_STATUS.APPROVED:
      return FOLLOW_UP.DONE;
    default:
      return FOLLOW_UP.NONE;
  }
}

/** Pelanggaran tetap dihitung aktif sampai tindak lanjutnya disetujui. */
export function isViolationActive(resolution) {
  return resolution?.status !== RESOLUTION_STATUS.APPROVED;
}

/** Tahapan yang sah: "sertifikat" atau "penilikan_1" s.d. "penilikan_4". */
export function isValidStage(stage) {
  return typeof stage === "string" && STAGE_PATTERN.test(stage);
}

function isValidDateKey(value) {
  // addDays(…, 0) menormalkan tanggal "meluber" (2026-02-30 -> 2026-03-02),
  // jadi hasil yang berbeda berarti tanggalnya tidak ada di kalender.
  return DATE_PATTERN.test(value) && addDays(value, 0) === value;
}

/**
 * Isian form pengajuan: tanggal tindak lanjut (tidak boleh di masa depan) dan catatan.
 * @returns {{ data: { resolvedAt: string, note: string } | null, errors: Record<string, string> }}
 */
export function validateResolutionInput(input, today) {
  const resolvedAt = str(input?.resolvedAt);
  const note = str(input?.note);
  const errors = {};

  if (!resolvedAt) errors.resolvedAt = "Tanggal tindak lanjut wajib diisi";
  else if (!isValidDateKey(resolvedAt)) errors.resolvedAt = "Tanggal tidak valid";
  else if (resolvedAt > toDateKey(today)) errors.resolvedAt = "Tanggal tidak boleh setelah hari ini";

  if (!note) errors.note = "Catatan wajib diisi";
  else if (note.length > NOTE_MAX_LENGTH) errors.note = `Catatan maksimal ${NOTE_MAX_LENGTH} karakter`;

  return Object.keys(errors).length ? { data: null, errors } : { data: { resolvedAt, note }, errors };
}

/**
 * Rencana penulisan saat tindak lanjut diajukan.
 * - Belum ada baris: buat baru.
 * - Baris lama "ditolak": baris yang sama dipakai ulang, catatan penolakan dikosongkan.
 * - Baris lama "diajukan" atau "disetujui": tolak (sudah diproses).
 * Pengajuan lembaga -> "diajukan". Pengajuan admin langsung "disetujui" (SPEC 6.4).
 * @returns {{ error: string } | { mode: "create"|"update", id?: number, data: object }}
 */
export function planSubmission({ existing, role, userId, input, today }) {
  if (!canSubmitResolution(role)) return { error: "Anda tidak memiliki akses untuk mengajukan tindak lanjut." };
  if (existing?.status === RESOLUTION_STATUS.SUBMITTED) {
    return { error: "Tindak lanjut pelanggaran ini sudah diajukan dan menunggu persetujuan." };
  }
  if (existing?.status === RESOLUTION_STATUS.APPROVED) {
    return { error: "Pelanggaran ini sudah ditindaklanjuti." };
  }

  const isAdmin = role === ROLES.ADMIN;
  const data = {
    status: isAdmin ? RESOLUTION_STATUS.APPROVED : RESOLUTION_STATUS.SUBMITTED,
    resolvedAt: input.resolvedAt,
    note: input.note,
    userId,
    reviewedById: isAdmin ? userId : null,
    reviewedAt: isAdmin ? toDateKey(today) : null,
    reviewNote: null,
  };
  return existing ? { mode: "update", id: existing.id, data } : { mode: "create", data };
}

/**
 * Rencana penulisan saat pengawas atau admin menyetujui atau menolak pengajuan.
 * Hanya pengajuan berstatus "diajukan" yang bisa ditinjau, dan bukan oleh pengajunya
 * sendiri (maker-checker). Menolak wajib disertai alasan.
 * @param {{ decision: "approve"|"reject" }} args
 * @returns {{ error: string } | { errors: Record<string, string> } | { id: number, data: object }}
 */
export function planReview({ existing, role, userId, decision, reviewNote, today }) {
  if (!canReviewResolution(role)) {
    return { error: "Hanya pengawas atau admin yang bisa menyetujui atau menolak pengajuan." };
  }
  if (decision !== "approve" && decision !== "reject") return { error: "Keputusan tidak dikenal." };
  if (existing?.status !== RESOLUTION_STATUS.SUBMITTED) {
    return { error: "Pengajuan tidak ditemukan atau sudah diproses." };
  }
  if (existing.userId === userId) return { error: "Anda tidak bisa meninjau pengajuan Anda sendiri." };

  const base = { reviewedById: userId, reviewedAt: toDateKey(today) };
  if (decision === "approve") {
    return { id: existing.id, data: { status: RESOLUTION_STATUS.APPROVED, ...base, reviewNote: null } };
  }

  const note = str(reviewNote);
  if (!note) return { errors: { reviewNote: "Alasan penolakan wajib diisi" } };
  if (note.length > NOTE_MAX_LENGTH) return { errors: { reviewNote: `Alasan maksimal ${NOTE_MAX_LENGTH} karakter` } };
  return { id: existing.id, data: { status: RESOLUTION_STATUS.REJECTED, ...base, reviewNote: note } };
}
