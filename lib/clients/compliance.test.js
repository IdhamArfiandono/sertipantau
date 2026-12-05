import { describe, expect, it } from "vitest";
import { buildClientCompliance } from "./compliance.js";

const d = (key) => new Date(`${key}T00:00:00.000Z`);
const HOLIDAYS = [];

const company = {
  businessType: "perusahaan",
  issuedAt: d("2024-03-15"),
  certificateReportedAt: d("2024-04-03"), // tenggat 1 Apr 2024 (Senin) -> telat 2 hari
};

describe("buildClientCompliance", () => {
  it("klien dalam proses: tanpa data sertifikat dan tanpa jadwal", () => {
    const result = buildClientCompliance({
      client: { businessType: "perusahaan", issuedAt: null, certificateReportedAt: null },
      surveillances: [],
      resolutions: [],
      holidays: HOLIDAYS,
      today: "2026-12-04",
    });
    expect(result).toEqual({ certificate: null, surveillances: [] });
  });

  it("pelaporan sertifikat: tenggat dan klasifikasi rule 5.1-5.2", () => {
    const { certificate } = buildClientCompliance({
      client: company,
      surveillances: [],
      resolutions: [],
      holidays: HOLIDAYS,
      today: "2026-12-04",
    });
    expect(certificate).toEqual({
      eventDate: "2024-03-15",
      deadline: "2024-04-01",
      reportedAt: "2024-04-03",
      reportStatus: "Teguran 1",
      resolution: null,
    });
  });

  it("jadwal dari rule 5.3, digabung dengan data pelaksanaan dari database", () => {
    const { surveillances } = buildClientCompliance({
      client: company,
      surveillances: [
        // Penilikan 1: tepat waktu dan lapor sebelum tenggat
        { sequence: 1, conductedAt: d("2025-03-10"), reportedAt: d("2025-03-20") },
        // Penilikan 2: dilaksanakan terlambat
        { sequence: 2, conductedAt: d("2026-04-01"), reportedAt: d("2026-04-10") },
      ],
      resolutions: [],
      holidays: HOLIDAYS,
      today: "2026-12-04",
    });

    expect(surveillances.map((s) => s.targetDate)).toEqual([
      "2025-03-15",
      "2026-03-15",
      "2027-03-15",
      "2028-03-15",
    ]);

    expect(surveillances[0]).toMatchObject({
      sequence: 1,
      conductedAt: "2025-03-10",
      reportedAt: "2025-03-20",
      reportDeadline: "2025-04-01",
      status: "selesai",
      violation: null,
    });

    expect(surveillances[1]).toMatchObject({
      sequence: 2,
      status: "terlambat",
      violation: { label: "Terlambat Penilikan 2", color: "kuning" },
    });

    // Penilikan 3 dan 4 belum jatuh tempo
    expect(surveillances[2]).toMatchObject({
      conductedAt: null,
      reportDeadline: null,
      status: "terjadwal",
      violation: null,
    });
  });

  it("status dihitung ulang dari tanggal, bukan dari kolom status di database", () => {
    const { surveillances } = buildClientCompliance({
      client: company,
      // Kolom status di database masih "terjadwal", padahal target sudah lewat
      surveillances: [{ sequence: 1, conductedAt: null, reportedAt: null, status: "terjadwal" }],
      resolutions: [],
      holidays: HOLIDAYS,
      today: "2026-12-04",
    });
    expect(surveillances[0].status).toBe("terlambat");
    expect(surveillances[0].violation.label).toBe("Tidak Melaksanakan Penilikan 1");
  });

  it("tindak lanjut ditempel ke tahapan yang sesuai", () => {
    const resolution = { id: 1, stage: "penilikan_2", status: "diajukan", resolvedAt: d("2026-05-01"), note: "Sudah ditegur" };
    const certResolution = { id: 2, stage: "sertifikat", status: "disetujui", resolvedAt: d("2024-05-01"), note: "OK" };
    const { certificate, surveillances } = buildClientCompliance({
      client: company,
      surveillances: [{ sequence: 2, conductedAt: d("2026-04-01"), reportedAt: null }],
      resolutions: [resolution, certResolution],
      holidays: HOLIDAYS,
      today: "2026-12-04",
    });
    expect(certificate.resolution).toMatchObject({ id: 2, status: "disetujui", resolvedAt: "2024-05-01", note: "OK" });
    expect(surveillances[1].resolution).toMatchObject({
      id: 1,
      status: "diajukan",
      resolvedAt: "2026-05-01",
      note: "Sudah ditegur",
    });
    expect(surveillances[0].resolution).toBeNull();
  });

  it("libur menggeser tenggat lapor penilikan", () => {
    const { surveillances } = buildClientCompliance({
      client: company,
      surveillances: [{ sequence: 1, conductedAt: d("2025-03-10"), reportedAt: null }],
      resolutions: [],
      holidays: [d("2025-04-01")], // 1 Apr 2025 Selasa, dianggap libur
      today: "2026-12-04",
    });
    expect(surveillances[0].reportDeadline).toBe("2025-04-02");
  });
});
