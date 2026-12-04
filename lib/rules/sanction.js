// Rule 5.6: rekomendasi sanksi berdasarkan lama pelanggaran.
import { diffInDays } from "./dates.js";

export const SANCTION = Object.freeze({
  WARNING_1: "Teguran 1",
  WARNING_2: "Teguran 2",
  SUSPENSION: "Pembekuan",
});

/**
 * @param {Date|string} violationDate tanggal pelanggaran mulai terjadi
 * @param {Date|string} today tanggal acuan (dioper dari luar)
 * @returns {string} salah satu nilai SANCTION
 */
export function recommendSanction(violationDate, today) {
  const days = diffInDays(violationDate, today);
  if (days <= 5) return SANCTION.WARNING_1;
  if (days <= 8) return SANCTION.WARNING_2;
  return SANCTION.SUSPENSION;
}
