import { describe, expect, it } from "vitest";
import {
  buildSurveillanceSchedule,
  getSurveillanceStatus,
  getSurveillanceViolation,
  VIOLATION_TYPE,
} from "./surveillance.js";

describe("buildSurveillanceSchedule", () => {
  it("perusahaan: +12, +24, +36, +48 bulan", () => {
    expect(buildSurveillanceSchedule("2026-01-15", "perusahaan")).toEqual([
      { sequence: 1, targetDate: "2027-01-15" },
      { sequence: 2, targetDate: "2028-01-15" },
      { sequence: 3, targetDate: "2029-01-15" },
      { sequence: 4, targetDate: "2030-01-15" },
    ]);
  });

  it("kelompok_tani: +18, +39 bulan", () => {
    expect(buildSurveillanceSchedule("2026-01-15", "kelompok_tani")).toEqual([
      { sequence: 1, targetDate: "2027-07-15" },
      { sequence: 2, targetDate: "2029-04-15" },
    ]);
  });

  it("akhir bulan dipotong ke hari terakhir bulan tujuan", () => {
    expect(buildSurveillanceSchedule("2024-08-31", "kelompok_tani")).toEqual([
      { sequence: 1, targetDate: "2026-02-28" },
      { sequence: 2, targetDate: "2027-11-30" },
    ]);
  });

  it("tahun kabisat: 29 Februari", () => {
    expect(buildSurveillanceSchedule("2024-02-29", "perusahaan").map((s) => s.targetDate)).toEqual([
      "2025-02-28",
      "2026-02-28",
      "2027-02-28",
      "2028-02-29",
    ]);
  });

  it("Desember pindah tahun", () => {
    expect(buildSurveillanceSchedule("2026-12-31", "perusahaan")[0].targetDate).toBe("2027-12-31");
    expect(buildSurveillanceSchedule("2026-12-31", "kelompok_tani")[0].targetDate).toBe("2028-06-30");
  });

  it("menerima Date dari Prisma", () => {
    expect(buildSurveillanceSchedule(new Date(Date.UTC(2026, 0, 15)), "kelompok_tani")[0].targetDate).toBe(
      "2027-07-15",
    );
  });

  it("jenis usaha lain atau tanggal kosong: array kosong", () => {
    expect(buildSurveillanceSchedule("2026-01-15", "koperasi")).toEqual([]);
    expect(buildSurveillanceSchedule(null, "perusahaan")).toEqual([]);
  });
});

describe("getSurveillanceStatus", () => {
  const target = "2026-06-15";

  it("dilaksanakan sebelum atau tepat target: selesai", () => {
    expect(getSurveillanceStatus(target, "2026-06-01", "2026-12-04")).toBe("selesai");
    expect(getSurveillanceStatus(target, "2026-06-15", "2026-12-04")).toBe("selesai");
  });

  it("dilaksanakan setelah target: terlambat", () => {
    expect(getSurveillanceStatus(target, "2026-06-16", "2026-12-04")).toBe("terlambat");
  });

  it("belum dilaksanakan dan sudah lewat target: terlambat", () => {
    expect(getSurveillanceStatus(target, null, "2026-06-16")).toBe("terlambat");
  });

  it("belum dilaksanakan, hari ini = target atau sebelumnya: terjadwal", () => {
    expect(getSurveillanceStatus(target, null, "2026-06-15")).toBe("terjadwal");
    expect(getSurveillanceStatus(target, null, "2026-01-01")).toBe("terjadwal");
  });
});

describe("getSurveillanceViolation", () => {
  const target = "2026-06-15";
  const deadline = "2026-07-01";
  const today = "2026-12-04";

  it("belum dilaksanakan dan lewat target: Tidak Melaksanakan (merah)", () => {
    expect(getSurveillanceViolation(2, target, null, null, null, today)).toEqual({
      type: VIOLATION_TYPE.NOT_CONDUCTED,
      label: "Tidak Melaksanakan Penilikan 2",
      color: "merah",
    });
  });

  it("belum dilaksanakan, belum lewat target: tidak ada pelanggaran", () => {
    expect(getSurveillanceViolation(1, target, null, null, null, "2026-06-15")).toBeNull();
  });

  it("dilaksanakan setelah target: Terlambat Penilikan (kuning)", () => {
    expect(getSurveillanceViolation(1, target, "2026-06-20", "2026-06-25", deadline, today)).toEqual({
      type: VIOLATION_TYPE.LATE_CONDUCTED,
      label: "Terlambat Penilikan 1",
      color: "kuning",
    });
  });

  it("terlambat penilikan didahulukan daripada telat lapor", () => {
    const result = getSurveillanceViolation(1, target, "2026-06-20", "2026-08-01", deadline, today);
    expect(result.type).toBe(VIOLATION_TYPE.LATE_CONDUCTED);
  });

  it("dilaporkan setelah tenggat: Telat Lapor Penilikan (biru)", () => {
    expect(getSurveillanceViolation(3, target, "2026-06-10", "2026-07-02", deadline, today)).toEqual({
      type: VIOLATION_TYPE.LATE_REPORTED,
      label: "Telat Lapor Penilikan 3",
      color: "biru",
    });
  });

  it("dilaporkan tepat di tenggat: tidak ada pelanggaran", () => {
    expect(getSurveillanceViolation(1, target, "2026-06-10", deadline, deadline, today)).toBeNull();
  });

  it("dilaksanakan tepat waktu, belum dilaporkan: tidak ada pelanggaran", () => {
    expect(getSurveillanceViolation(1, target, "2026-06-10", null, deadline, today)).toBeNull();
  });
});
