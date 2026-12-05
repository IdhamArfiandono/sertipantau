// Ringkasan kepatuhan satu klien untuk halaman detail: tenggat lapor
// sertifikat dan jadwal penilikan beserta status dan pelanggarannya.
// Fungsi murni: data klien, libur, dan "hari ini" semuanya dioper dari luar.
import { toResolutionView } from "../monitoring/resolution.js";
import { toDateKey } from "../rules/dates.js";
import { classifyReport, getReportingDeadline } from "../rules/reporting.js";
import {
  buildSurveillanceSchedule,
  getSurveillanceStatus,
  getSurveillanceViolation,
} from "../rules/surveillance.js";

// Nama tahapan di tabel Resolution.
export const CERTIFICATE_STAGE = "sertifikat";
export const surveillanceStage = (sequence) => `penilikan_${sequence}`;

/**
 * @param {object} args
 * @param {{ businessType: string, issuedAt: Date|null, certificateReportedAt: Date|null }} args.client
 * @param {{ sequence: number, conductedAt: Date|null, reportedAt: Date|null }[]} args.surveillances baris dari database
 * @param {{ stage: string, status: string, resolvedAt: Date, note: string }[]} args.resolutions
 *   baris Resolution (boleh menyertakan user/reviewedBy untuk nama pengaju dan peninjau)
 * @param {Iterable<Date|string>} args.holidays
 * @param {string} args.today "YYYY-MM-DD"
 */
export function buildClientCompliance({ client, surveillances, resolutions, holidays, today }) {
  if (!client.issuedAt) return { certificate: null, surveillances: [] };

  const resolutionByStage = new Map(resolutions.map((r) => [r.stage, r]));
  const rowBySequence = new Map(surveillances.map((s) => [s.sequence, s]));

  const certificate = {
    eventDate: toDateKey(client.issuedAt),
    deadline: getReportingDeadline(client.issuedAt, holidays),
    reportedAt: toDateKey(client.certificateReportedAt),
    reportStatus: classifyReport(client.issuedAt, client.certificateReportedAt, holidays),
    resolution: toResolutionView(resolutionByStage.get(CERTIFICATE_STAGE)),
  };

  // Target diambil dari rule 5.3 (bukan dari kolom targetDate) supaya selalu
  // konsisten dengan tanggal terbit. Status juga dihitung ulang (rule 5.4),
  // karena kolom status di database bisa sudah usang.
  const schedule = buildSurveillanceSchedule(client.issuedAt, client.businessType).map(({ sequence, targetDate }) => {
    const row = rowBySequence.get(sequence);
    const conductedAt = toDateKey(row?.conductedAt ?? null);
    const reportedAt = toDateKey(row?.reportedAt ?? null);
    const reportDeadline = conductedAt ? getReportingDeadline(conductedAt, holidays) : null;

    return {
      sequence,
      targetDate,
      conductedAt,
      reportedAt,
      reportDeadline,
      status: getSurveillanceStatus(targetDate, conductedAt, today),
      violation: getSurveillanceViolation(sequence, targetDate, conductedAt, reportedAt, reportDeadline, today),
      resolution: toResolutionView(resolutionByStage.get(surveillanceStage(sequence))),
    };
  });

  return { certificate, surveillances: schedule };
}
