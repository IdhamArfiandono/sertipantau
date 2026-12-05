// Rule 5.7: pemberitahuan sertifikat akan kedaluwarsa.
// Dihitung saat halaman dibuka (tanpa email dan tanpa scheduler, batas Vercel).
import { diffInDays } from "./dates.js";

export const EXPIRY_THRESHOLD_DAYS = 90;

export const EXPIRY_STATUS = Object.freeze({
  SOON: "segera_kedaluwarsa",
  EXPIRED: "kedaluwarsa",
});

/**
 * @param {Date|string|null} expiresAt
 * @param {Date|string} today tanggal acuan (dioper dari luar)
 * @param {number} [thresholdDays]
 * @returns {{ status: string, label: string, daysLeft: number } | null}
 *   daysLeft = expiresAt - today (negatif jika sudah lewat)
 */
export function getExpiryStatus(expiresAt, today, thresholdDays = EXPIRY_THRESHOLD_DAYS) {
  if (!expiresAt) return null;
  const daysLeft = diffInDays(today, expiresAt);

  if (daysLeft < 0) return { status: EXPIRY_STATUS.EXPIRED, label: "Kedaluwarsa", daysLeft };
  if (daysLeft <= thresholdDays) {
    return { status: EXPIRY_STATUS.SOON, label: `Segera Kedaluwarsa (${daysLeft} hari)`, daysLeft };
  }
  return null;
}

/** Rule 5.7 untuk satu klien: hanya klien berstatus aktif yang punya expiresAt. */
export function getClientExpiry(client, today, thresholdDays = EXPIRY_THRESHOLD_DAYS) {
  if (client?.status !== "aktif") return null;
  return getExpiryStatus(client.expiresAt, today, thresholdDays);
}
