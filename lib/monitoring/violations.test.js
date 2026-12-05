import { describe, expect, it } from "vitest";
import { VIOLATION_KIND, buildViolations } from "./violations.js";
import { FOLLOW_UP } from "./resolution.js";
import { SANCTION } from "../rules/sanction.js";
import { SANCTION_STEP } from "../rules/sanction-ladder.js";

const d = (key) => new Date(`${key}T00:00:00.000Z`);
const TODAY = "2026-12-05";

// Klien perusahaan terbit 2024-03-15: tenggat lapor sertifikat 2024-04-01 (Senin),
// target penilikan 1 = 2025-03-15, penilikan 2 = 2026-03-15, penilikan 3 = 2027-03-15.
function makeClient(overrides = {}) {
  return {
    id: 1,
    name: "PT Kopi Contoh",
    status: "aktif",
    businessType: "perusahaan",
    issuedAt: d("2024-03-15"),
    certificateReportedAt: d("2024-03-20"),
    lembaga: { id: 3, name: "LS Fiktif", code: "LSF" },
    surveillances: [
      { sequence: 1, conductedAt: d("2025-03-10"), reportedAt: d("2025-03-20") },
      { sequence: 2, conductedAt: d("2026-03-01"), reportedAt: d("2026-03-05") },
    ],
    resolutions: [],
    ...overrides,
  };
}

const build = (clients, today = TODAY) => buildViolations({ clients, holidays: [], today });

describe("buildViolations", () => {
  it("klien patuh tidak menghasilkan pelanggaran", () => {
    expect(build([makeClient()])).toEqual([]);
  });

  it("klien belum terbit sertifikat dilewati", () => {
    expect(build([makeClient({ issuedAt: null, certificateReportedAt: null, surveillances: [] })])).toEqual([]);
  });

  it("telat lapor sertifikat: label sesuai rule 5.2, sanksi dari lama keterlambatan", () => {
    // Tenggat 2024-04-01, lapor 2024-04-04 -> 3 hari -> Teguran 1.
    const [row] = build([makeClient({ certificateReportedAt: d("2024-04-04") })]);
    expect(row).toMatchObject({
      key: "1:sertifikat",
      clientId: 1,
      clientName: "PT Kopi Contoh",
      clientStatus: "aktif",
      businessType: "perusahaan",
      lembagaName: "LS Fiktif",
      stage: "sertifikat",
      kind: VIOLATION_KIND.CERTIFICATE_REPORT,
      label: "Telat Lapor Sertifikat (Teguran 1)",
      startDate: "2024-04-01",
      endDate: "2024-04-04",
      sanction: SANCTION.WARNING_1,
      followUp: FOLLOW_UP.NONE,
      resolution: null,
    });
  });

  it("sanksi lapor sertifikat konsisten dengan klasifikasi (Teguran 2 dan Beku)", () => {
    const [w2] = build([makeClient({ certificateReportedAt: d("2024-04-08") })]); // 7 hari
    expect(w2.label).toBe("Telat Lapor Sertifikat (Teguran 2)");
    expect(w2.sanction).toBe(SANCTION.WARNING_2);

    const [frozen] = build([makeClient({ status: "beku", certificateReportedAt: d("2024-05-01") })]); // 30 hari
    expect(frozen.label).toBe("Telat Lapor Sertifikat (Beku)");
    expect(frozen.sanction).toBe(SANCTION.SUSPENSION);
  });

  it("belum lapor sertifikat hanya pelanggaran setelah tenggat lewat", () => {
    const issued = makeClient({ issuedAt: d("2026-11-10"), certificateReportedAt: null, surveillances: [] });
    // Tenggat 2026-12-01: per 2026-12-05 sudah lewat 4 hari.
    const [row] = build([issued]);
    expect(row).toMatchObject({
      label: "Belum Lapor Sertifikat",
      startDate: "2026-12-01",
      endDate: null,
      sanction: SANCTION.WARNING_1,
    });
    // Per 2026-12-01 (hari tenggat) belum pelanggaran.
    expect(build([issued], "2026-12-01")).toEqual([]);
  });

  it("tidak melaksanakan penilikan: sanksi dihitung sampai hari ini", () => {
    const client = makeClient({ surveillances: [{ sequence: 1, conductedAt: d("2025-03-10"), reportedAt: d("2025-03-20") }] });
    // Penilikan 2 target 2026-03-15 belum dilaksanakan.
    const [row] = build([client]);
    expect(row).toMatchObject({
      key: "1:penilikan_2",
      stage: "penilikan_2",
      kind: VIOLATION_KIND.NOT_CONDUCTED,
      label: "Tidak Melaksanakan Penilikan 2",
      color: "merah",
      startDate: "2026-03-15",
      endDate: null,
      sanction: SANCTION.SUSPENSION,
    });
  });

  it("terlambat penilikan: lama keterlambatan = pelaksanaan - target", () => {
    const client = makeClient({
      surveillances: [
        { sequence: 1, conductedAt: d("2025-03-10"), reportedAt: d("2025-03-20") },
        { sequence: 2, conductedAt: d("2026-03-21"), reportedAt: d("2026-03-25") }, // 6 hari
      ],
    });
    const [row] = build([client]);
    expect(row).toMatchObject({
      kind: VIOLATION_KIND.LATE_CONDUCTED,
      startDate: "2026-03-15",
      endDate: "2026-03-21",
      sanction: SANCTION.WARNING_2,
    });
  });

  it("telat lapor penilikan: lama keterlambatan = lapor - tenggat lapor", () => {
    const client = makeClient({
      surveillances: [
        // Tenggat lapor 2025-04-01; lapor 2025-04-03 -> 2 hari.
        { sequence: 1, conductedAt: d("2025-03-10"), reportedAt: d("2025-04-03") },
        { sequence: 2, conductedAt: d("2026-03-01"), reportedAt: d("2026-03-05") },
      ],
    });
    const [row] = build([client]);
    expect(row).toMatchObject({
      kind: VIOLATION_KIND.LATE_REPORTED,
      label: "Telat Lapor Penilikan 1",
      startDate: "2025-04-01",
      endDate: "2025-04-03",
      sanction: SANCTION.WARNING_1,
    });
  });

  it("membawa status tindak lanjut dari tabel Resolution", () => {
    const client = makeClient({
      certificateReportedAt: d("2024-04-04"),
      resolutions: [{ id: 5, stage: "sertifikat", status: "diajukan", resolvedAt: d("2026-12-01"), note: "Teguran" }],
    });
    const [row] = build([client]);
    expect(row.followUp).toBe(FOLLOW_UP.PENDING);
    expect(row.resolution).toMatchObject({ id: 5, status: "diajukan", resolvedAt: "2026-12-01" });
  });

  it("membawa teguran tahap itu dan langkah sanksi berikutnya (rule 5.9)", () => {
    const client = makeClient({
      certificateReportedAt: d("2024-04-04"),
      warnings: [
        { id: 1, stage: "sertifikat", level: "teguran_1", message: "a", issuedAt: d("2026-11-01"), readAt: null },
        { id: 2, stage: "penilikan_1", level: "teguran_1", message: "b", issuedAt: d("2026-11-01"), readAt: null },
      ],
    });
    const [row] = build([client]);
    expect(row.warnings.map((w) => w.id)).toEqual([1]);
    expect(row.warnings[0]).toMatchObject({ levelLabel: "Teguran 1", issuedAt: "2026-11-01" });
    expect(row.nextStep).toBe(SANCTION_STEP.WARNING_2);
  });

  it("tanpa data teguran: langkah pertama Teguran 1; tindak lanjut disetujui menutup tangga", () => {
    const [open] = build([makeClient({ certificateReportedAt: d("2024-04-04") })]);
    expect(open.warnings).toEqual([]);
    expect(open.nextStep).toBe(SANCTION_STEP.WARNING_1);

    const closed = makeClient({
      certificateReportedAt: d("2024-04-04"),
      resolutions: [{ id: 5, stage: "sertifikat", status: "disetujui", resolvedAt: d("2026-12-01"), note: "x" }],
    });
    expect(build([closed])[0].nextStep).toBeNull();
  });

  it("klien beku: tidak ada langkah tangga sanksi", () => {
    const [row] = build([makeClient({ status: "beku", certificateReportedAt: d("2024-05-01") })]);
    expect(row.nextStep).toBeNull();
  });

  it("diurutkan dari pelanggaran terbaru", () => {
    const older = makeClient({ id: 1, certificateReportedAt: d("2024-04-04") });
    const newer = makeClient({
      id: 2,
      name: "Kelompok Tani B",
      issuedAt: d("2026-11-10"),
      certificateReportedAt: null,
      surveillances: [],
    });
    expect(build([older, newer]).map((v) => v.key)).toEqual(["2:sertifikat", "1:sertifikat"]);
  });
});
