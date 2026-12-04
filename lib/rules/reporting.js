// Rule 5.1 dan 5.2: tenggat pelaporan dan klasifikasi keterlambatan lapor.
import { addDays, dayOfWeek, diffInDays, firstDayOfNextMonth, toDateKey, toHolidaySet } from "./dates.js";

export const REPORT_STATUS = Object.freeze({
  NOT_REPORTED: "Belum Lapor",
  ON_TIME: "Tepat Waktu",
  WARNING_1: "Teguran 1",
  WARNING_2: "Teguran 2",
  FROZEN: "Beku",
  REVOKED: "Cabut",
});

function isWorkingDay(dateKey, holidaySet) {
  const day = dayOfWeek(dateKey);
  return day !== 0 && day !== 6 && !holidaySet.has(dateKey);
}

/**
 * Rule 5.1: tenggat = tanggal 1 bulan berikutnya setelah eventDate.
 * Jika jatuh di Sabtu, Minggu, atau libur, geser ke hari kerja berikutnya.
 * @param {Date|string|null} eventDate
 * @param {Iterable<Date|string>} holidays
 * @returns {string|null} tanggal "YYYY-MM-DD"
 */
export function getReportingDeadline(eventDate, holidays) {
  if (!eventDate) return null;
  const holidaySet = toHolidaySet(holidays);

  let deadline = firstDayOfNextMonth(eventDate);
  while (!isWorkingDay(deadline, holidaySet)) {
    deadline = addDays(deadline, 1);
  }
  return deadline;
}

/**
 * Rule 5.2: klasifikasi laporan berdasarkan selisih hari dari tenggat.
 * @returns {string} salah satu nilai REPORT_STATUS
 */
export function classifyReport(eventDate, reportedAt, holidays) {
  if (!eventDate || !reportedAt) return REPORT_STATUS.NOT_REPORTED;

  const deadline = getReportingDeadline(eventDate, holidays);
  const daysLate = diffInDays(deadline, toDateKey(reportedAt));

  if (daysLate <= 0) return REPORT_STATUS.ON_TIME;
  if (daysLate <= 5) return REPORT_STATUS.WARNING_1;
  if (daysLate <= 8) return REPORT_STATUS.WARNING_2;
  if (daysLate <= 180) return REPORT_STATUS.FROZEN;
  return REPORT_STATUS.REVOKED;
}
