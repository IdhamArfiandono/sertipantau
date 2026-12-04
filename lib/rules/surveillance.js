// Rule 5.3, 5.4, 5.5: jadwal, status, dan pelanggaran penilikan (surveillance).
import { addMonths, toDateKey } from "./dates.js";

// Bulan target penilikan dihitung dari tanggal terbit sertifikat.
export const SURVEILLANCE_MONTHS = Object.freeze({
  perusahaan: [12, 24, 36, 48],
  kelompok_tani: [18, 39],
});

export const VIOLATION_TYPE = Object.freeze({
  NOT_CONDUCTED: "tidak_melaksanakan",
  LATE_CONDUCTED: "terlambat_penilikan",
  LATE_REPORTED: "telat_lapor_penilikan",
});

/**
 * Rule 5.3: daftar target penilikan.
 * @returns {{ sequence: number, targetDate: string }[]}
 */
export function buildSurveillanceSchedule(issuedAt, businessType) {
  const months = SURVEILLANCE_MONTHS[businessType];
  if (!issuedAt || !months) return [];
  return months.map((m, index) => ({
    sequence: index + 1,
    targetDate: addMonths(issuedAt, m),
  }));
}

/**
 * Rule 5.4: status satu penilikan.
 * Perbandingan string "YYYY-MM-DD" aman karena urutannya sama dengan urutan tanggal.
 * @returns {"selesai"|"terlambat"|"terjadwal"}
 */
export function getSurveillanceStatus(targetDate, conductedAt, today) {
  const target = toDateKey(targetDate);
  const conducted = toDateKey(conductedAt);

  if (conducted) return conducted <= target ? "selesai" : "terlambat";
  return toDateKey(today) > target ? "terlambat" : "terjadwal";
}

/**
 * Rule 5.5: pelanggaran penilikan ke-n, dicek berurutan.
 * @returns {{ type: string, label: string, color: "merah"|"kuning"|"biru" } | null}
 */
export function getSurveillanceViolation(n, targetDate, conductedAt, reportedAt, reportDeadline, today) {
  const target = toDateKey(targetDate);
  const conducted = toDateKey(conductedAt);
  const reported = toDateKey(reportedAt);
  const deadline = toDateKey(reportDeadline);

  if (!conducted && toDateKey(today) > target) {
    return { type: VIOLATION_TYPE.NOT_CONDUCTED, label: `Tidak Melaksanakan Penilikan ${n}`, color: "merah" };
  }
  if (conducted && conducted > target) {
    return { type: VIOLATION_TYPE.LATE_CONDUCTED, label: `Terlambat Penilikan ${n}`, color: "kuning" };
  }
  if (reported && deadline && reported > deadline) {
    return { type: VIOLATION_TYPE.LATE_REPORTED, label: `Telat Lapor Penilikan ${n}`, color: "biru" };
  }
  return null;
}
