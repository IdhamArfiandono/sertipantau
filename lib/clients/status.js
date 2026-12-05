// Aturan perpindahan status klien (rule 5.8 dan SPEC 6.6) sebagai fungsi murni.
// Dipakai Server Action edit klien dan tombol rekomendasi, supaya aturannya sama
// di semua jalur penulisan.
//
// | Dari  | Ke              | Aturan                                                    |
// |-------|-----------------|-----------------------------------------------------------|
// | cabut | aktif / beku    | Ditolak. Sertifikasi ulang lewat "Dalam Proses"           |
// | cabut | proses          | Boleh. Tindak lanjut dan teguran sertifikat lama dihapus  |
// | beku  | aktif           | Boleh jika tanggal kedaluwarsa belum lewat (diperbarui)   |
// | *     | beku            | frozenAt = hari ini (tetap jika sebelumnya sudah beku)    |
// | beku  | selain beku     | frozenAt dikosongkan                                      |
import { clientScopeWhere } from "../auth/permissions.js";
import { addDays, toDateKey } from "../rules/dates.js";
import { FREEZE_AFTER_EXPIRY_DAYS, REVOKE_AFTER_FROZEN_DAYS } from "../rules/status.js";

const toDbDate = (key) => new Date(`${key}T00:00:00.000Z`);

/**
 * @param {{ from: string|null, to: string, expiresAt: Date|string|null, today: string }} args
 *   from = status lama (null untuk klien baru)
 * @returns {string|null} pesan error, atau null jika boleh
 */
export function checkStatusTransition({ from, to, expiresAt, today }) {
  if (from === "cabut" && (to === "aktif" || to === "beku")) {
    return "Sertifikat yang dicabut tidak bisa diaktifkan atau dibekukan lagi. Ubah ke Dalam Proses (kosongkan data sertifikat) untuk sertifikasi ulang.";
  }
  if (from === "beku" && to === "aktif" && expiresAt && toDateKey(expiresAt) < toDateKey(today)) {
    return "Tanggal kedaluwarsa sudah lewat. Perbarui tanggal kedaluwarsa sebelum mengaktifkan kembali.";
  }
  return null;
}

/**
 * Nilai frozenAt (tanggal mulai beku) setelah status berubah.
 * @returns {Date|string|null} "YYYY-MM-DD" untuk tanggal baru, nilai lama jika dipertahankan
 */
export function nextFrozenAt({ from, to, frozenAt, today }) {
  if (to !== "beku") return null;
  if (from === "beku") return frozenAt ?? null;
  return toDateKey(today);
}

/**
 * Cabut -> Dalam Proses = siklus sertifikasi baru. Tindak lanjut dan teguran
 * sertifikat lama harus dihapus, karena tahapannya sama (sertifikat, penilikan_N):
 * - tindak lanjut lama akan "menyelesaikan" pelanggaran sertifikat baru;
 * - teguran lama akan membuat pelanggaran pertama langsung ke Teguran 2/Bekukan.
 */
export function startsNewCertificationCycle(from, to) {
  return from === "cabut" && to === "proses";
}

/**
 * Prisma `where` kandidat rekomendasi rule 5.8. Hasilnya tetap disaring
 * dengan recommendStatusChange. Scope role ditaruh paling akhir.
 */
export function statusRecommendationWhere(user, today) {
  return {
    OR: [
      { status: "aktif", expiresAt: { lt: toDbDate(addDays(today, -FREEZE_AFTER_EXPIRY_DAYS)) } },
      { status: "beku", frozenAt: { lt: toDbDate(addDays(today, -REVOKE_AFTER_FROZEN_DAYS)) } },
    ],
    ...clientScopeWhere(user),
  };
}
