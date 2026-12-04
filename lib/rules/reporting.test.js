import { describe, expect, it } from "vitest";
import { classifyReport, getReportingDeadline, REPORT_STATUS } from "./reporting.js";

describe("getReportingDeadline", () => {
  it("tanggal 1 bulan berikutnya jika hari kerja", () => {
    // 2026-04-01 hari Rabu
    expect(getReportingDeadline("2026-03-10", [])).toBe("2026-04-01");
  });

  it("geser ke Senin jika tanggal 1 jatuh hari Sabtu", () => {
    // 2026-08-01 Sabtu
    expect(getReportingDeadline("2026-07-20", [])).toBe("2026-08-03");
  });

  it("geser ke Senin jika tanggal 1 jatuh hari Minggu", () => {
    // 2026-02-01 Minggu
    expect(getReportingDeadline("2026-01-31", [])).toBe("2026-02-02");
  });

  it("geser jika tanggal 1 hari libur, melewati akhir pekan", () => {
    // 2026-05-01 Jumat libur, 2-3 Mei akhir pekan
    expect(getReportingDeadline("2026-04-15", ["2026-05-01"])).toBe("2026-05-04");
  });

  it("libur beruntun di hari kerja", () => {
    const holidays = ["2025-04-01", "2025-04-02", "2025-04-03"];
    expect(getReportingDeadline("2025-03-15", holidays)).toBe("2025-04-04");
  });

  it("libur, akhir pekan, lalu libur lagi", () => {
    const holidays = ["2026-05-01", "2026-05-04"];
    expect(getReportingDeadline("2026-04-20", holidays)).toBe("2026-05-05");
  });

  it("Desember pindah ke tahun berikutnya", () => {
    // 2027-01-01 Jumat libur, lalu akhir pekan
    expect(getReportingDeadline("2026-12-10", ["2027-01-01"])).toBe("2027-01-04");
  });

  it("event di hari terakhir bulan", () => {
    expect(getReportingDeadline("2026-03-31", [])).toBe("2026-04-01");
  });

  it("tahun kabisat: 29 Februari", () => {
    // 2024-03-01 Jumat
    expect(getReportingDeadline("2024-02-29", [])).toBe("2024-03-01");
  });

  it("menerima Date (UTC tengah malam, seperti dari Prisma @db.Date) dan libur berupa Date", () => {
    const event = new Date(Date.UTC(2026, 3, 15));
    const holidays = [new Date(Date.UTC(2026, 4, 1))];
    expect(getReportingDeadline(event, holidays)).toBe("2026-05-04");
  });

  it("menerima Set libur", () => {
    expect(getReportingDeadline("2026-04-15", new Set(["2026-05-01"]))).toBe("2026-05-04");
  });

  it("mengembalikan null jika eventDate kosong", () => {
    expect(getReportingDeadline(null, [])).toBeNull();
  });
});

describe("classifyReport", () => {
  // event 2026-03-10 -> tenggat 2026-04-01
  const event = "2026-03-10";

  it("Belum Lapor jika eventDate kosong", () => {
    expect(classifyReport(null, "2026-04-01", [])).toBe(REPORT_STATUS.NOT_REPORTED);
  });

  it("Belum Lapor jika belum dilaporkan", () => {
    expect(classifyReport(event, null, [])).toBe(REPORT_STATUS.NOT_REPORTED);
  });

  it.each([
    ["2026-03-15", REPORT_STATUS.ON_TIME], // sebelum tenggat
    ["2026-04-01", REPORT_STATUS.ON_TIME], // 0 hari
    ["2026-04-02", REPORT_STATUS.WARNING_1], // 1 hari
    ["2026-04-06", REPORT_STATUS.WARNING_1], // 5 hari
    ["2026-04-07", REPORT_STATUS.WARNING_2], // 6 hari
    ["2026-04-09", REPORT_STATUS.WARNING_2], // 8 hari
    ["2026-04-10", REPORT_STATUS.FROZEN], // 9 hari
    ["2026-09-28", REPORT_STATUS.FROZEN], // 180 hari
    ["2026-09-29", REPORT_STATUS.REVOKED], // 181 hari
  ])("lapor %s -> %s", (reportedAt, expected) => {
    expect(classifyReport(event, reportedAt, [])).toBe(expected);
  });

  it("memakai tenggat yang sudah digeser (akhir pekan)", () => {
    // event 2026-07-20 -> tenggat Senin 2026-08-03
    expect(classifyReport("2026-07-20", "2026-08-03", [])).toBe(REPORT_STATUS.ON_TIME);
    expect(classifyReport("2026-07-20", "2026-08-04", [])).toBe(REPORT_STATUS.WARNING_1);
  });

  it("memakai tenggat yang sudah digeser (libur)", () => {
    expect(classifyReport("2026-04-15", "2026-05-04", ["2026-05-01"])).toBe(REPORT_STATUS.ON_TIME);
  });

  it("label sesuai SPEC", () => {
    expect(Object.values(REPORT_STATUS)).toEqual([
      "Belum Lapor",
      "Tepat Waktu",
      "Teguran 1",
      "Teguran 2",
      "Beku",
      "Cabut",
    ]);
  });
});
