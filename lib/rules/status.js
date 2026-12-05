// Rule 5.8: rekomendasi perubahan status klien.
// - aktif -> beku: sertifikat kedaluwarsa LEBIH DARI 30 hari dan belum diperbarui
// - beku -> cabut: sudah beku LEBIH DARI 60 hari tanpa perbaikan
// Hanya rekomendasi: status tidak berubah sendiri (tanpa scheduler, batas Vercel).
// Petugas yang menerapkannya lewat tombol. Satu langkah per rekomendasi:
// klien aktif yang kedaluwarsa lama tetap direkomendasikan Bekukan dulu,
// karena hitungan 60 hari dimulai dari tanggal benar-benar dibekukan.
import { diffInDays } from "./dates.js";

export const FREEZE_AFTER_EXPIRY_DAYS = 30;
export const REVOKE_AFTER_FROZEN_DAYS = 60;

export const STATUS_ACTION = Object.freeze({
  FREEZE: "bekukan",
  REVOKE: "cabut",
});

/**
 * @param {{ status: string, expiresAt: Date|string|null, frozenAt: Date|string|null }} client
 * @param {Date|string} today tanggal acuan (dioper dari luar)
 * @returns {{ action: string, from: string, to: string, days: number } | null}
 *   days = lama kedaluwarsa (untuk Bekukan) atau lama beku (untuk Cabut)
 */
export function recommendStatusChange(client, today) {
  if (client?.status === "aktif" && client.expiresAt) {
    const days = diffInDays(client.expiresAt, today);
    if (days > FREEZE_AFTER_EXPIRY_DAYS) return { action: STATUS_ACTION.FREEZE, from: "aktif", to: "beku", days };
    return null;
  }

  // frozenAt kosong (mis. data lama sebelum kolom ini ada): lama beku tidak
  // diketahui, jadi tidak ada rekomendasi. Lebih aman daripada menebak.
  if (client?.status === "beku" && client.frozenAt) {
    const days = diffInDays(client.frozenAt, today);
    if (days > REVOKE_AFTER_FROZEN_DAYS) return { action: STATUS_ACTION.REVOKE, from: "beku", to: "cabut", days };
  }

  return null;
}
