// Daftar pelanggaran untuk halaman Monitoring (rule 5.2 dan 5.5), lengkap dengan
// rekomendasi sanksi (rule 5.6) dan status tindak lanjutnya. Fungsi murni:
// klien, libur, dan "hari ini" dioper dari luar. Pelanggaran tidak disimpan di
// database (SPEC bagian 4), selalu dihitung ulang saat halaman dibuka.
import { buildClientCompliance } from "../clients/compliance.js";
import { REPORT_STATUS } from "../rules/reporting.js";
import { recommendSanction } from "../rules/sanction.js";
import { nextSanctionStep } from "../rules/sanction-ladder.js";
import { VIOLATION_TYPE } from "../rules/surveillance.js";
import { getFollowUpStatus } from "./resolution.js";
import { toWarningView } from "./warnings.js";

// Jenis pelanggaran (dipakai filter "jenis pelanggaran").
export const VIOLATION_KIND = Object.freeze({
  CERTIFICATE_REPORT: "lapor_sertifikat",
  NOT_CONDUCTED: VIOLATION_TYPE.NOT_CONDUCTED,
  LATE_CONDUCTED: VIOLATION_TYPE.LATE_CONDUCTED,
  LATE_REPORTED: VIOLATION_TYPE.LATE_REPORTED,
});

export const VIOLATION_KIND_LABELS = Object.freeze({
  lapor_sertifikat: "Lapor sertifikat",
  tidak_melaksanakan: "Tidak melaksanakan penilikan",
  terlambat_penilikan: "Terlambat penilikan",
  telat_lapor_penilikan: "Telat lapor penilikan",
});

const CERTIFICATE_COLOR = {
  [REPORT_STATUS.NOT_REPORTED]: "merah",
  [REPORT_STATUS.WARNING_1]: "kuning",
  [REPORT_STATUS.WARNING_2]: "oranye",
  [REPORT_STATUS.FROZEN]: "biru",
  [REPORT_STATUS.REVOKED]: "merah",
};

/**
 * Pelanggaran lapor sertifikat (rule 5.2), atau null.
 * "Belum Lapor" baru dianggap pelanggaran setelah tenggat lewat;
 * classifyReport sendiri tidak melihat tanggal hari ini.
 */
function certificateViolation(certificate, today) {
  const { reportStatus, deadline, reportedAt } = certificate;
  if (reportStatus === REPORT_STATUS.ON_TIME) return null;
  if (reportStatus === REPORT_STATUS.NOT_REPORTED && !(today > deadline)) return null;

  return {
    kind: VIOLATION_KIND.CERTIFICATE_REPORT,
    label:
      reportStatus === REPORT_STATUS.NOT_REPORTED
        ? "Belum Lapor Sertifikat"
        : `Telat Lapor Sertifikat (${reportStatus})`,
    color: CERTIFICATE_COLOR[reportStatus],
    startDate: deadline,
    endDate: reportedAt,
  };
}

/**
 * Tanggal mulai dan selesai pelanggaran penilikan (rule 5.5).
 * endDate null berarti pelanggaran masih berlangsung.
 */
function surveillancePeriod(s) {
  switch (s.violation.type) {
    case VIOLATION_TYPE.NOT_CONDUCTED:
      return { startDate: s.targetDate, endDate: null };
    case VIOLATION_TYPE.LATE_CONDUCTED:
      return { startDate: s.targetDate, endDate: s.conductedAt };
    default:
      return { startDate: s.reportDeadline, endDate: s.reportedAt };
  }
}

/**
 * @param {object} args
 * @param {object[]} args.clients klien beserta lembaga, surveillances, resolutions, dan warnings (opsional)
 * @param {Iterable<Date|string>} args.holidays
 * @param {string} args.today "YYYY-MM-DD"
 * @returns {object[]} satu baris per pelanggaran, terbaru lebih dulu
 */
export function buildViolations({ clients, holidays, today }) {
  const holidayList = [...holidays];
  const rows = [];

  for (const client of clients) {
    const { certificate, surveillances } = buildClientCompliance({
      client,
      surveillances: client.surveillances,
      resolutions: client.resolutions,
      holidays: holidayList,
      today,
    });
    if (!certificate) continue;

    const found = [];
    const cert = certificateViolation(certificate, today);
    if (cert) found.push({ stage: "sertifikat", ...cert, resolution: certificate.resolution });

    for (const s of surveillances) {
      if (!s.violation) continue;
      found.push({
        stage: `penilikan_${s.sequence}`,
        kind: s.violation.type,
        label: s.violation.label,
        color: s.violation.color,
        ...surveillancePeriod(s),
        resolution: s.resolution,
      });
    }

    for (const v of found) {
      const warnings = (client.warnings ?? [])
        .filter((w) => w.stage === v.stage)
        .map(toWarningView)
        .sort((a, b) => a.issuedAt.localeCompare(b.issuedAt) || a.level.localeCompare(b.level));
      rows.push({
        key: `${client.id}:${v.stage}`,
        clientId: client.id,
        clientName: client.name,
        clientStatus: client.status,
        businessType: client.businessType,
        lembagaName: client.lembaga.name,
        ...v,
        // Rekomendasi sanksi memakai lama pelanggaran: dari tenggat/target sampai
        // tanggal dipenuhi (lapor atau pelaksanaan), atau sampai hari ini jika
        // belum dipenuhi. Dengan begitu ambang 5/8 hari sama dengan rule 5.2:
        // telat lapor 3 hari tetap "Teguran 1" walaupun kejadiannya sudah lama.
        sanction: recommendSanction(v.startDate, v.endDate ?? today),
        followUp: getFollowUpStatus(v.resolution),
        warnings,
        // Rule 5.9: langkah tangga sanksi berikutnya (Teguran 1 -> Teguran 2 -> Bekukan).
        nextStep: nextSanctionStep({ resolution: v.resolution, warnings, clientStatus: client.status }),
      });
    }
  }

  return rows.sort(
    (a, b) => b.startDate.localeCompare(a.startDate) || a.clientName.localeCompare(b.clientName) || a.key.localeCompare(b.key),
  );
}
