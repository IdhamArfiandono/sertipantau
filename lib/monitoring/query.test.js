import { describe, expect, it } from "vitest";
import {
  buildMonitoringWhere,
  countByFollowUp,
  filterViolations,
  monitoringQueryString,
  parseMonitoringFilters,
} from "./query.js";

const pengawas = { id: 2, role: "pengawas", lembagaId: null };
const lembaga = { id: 3, role: "lembaga", lembagaId: 4 };

describe("parseMonitoringFilters", () => {
  it("default: semua", () => {
    expect(parseMonitoringFilters({})).toEqual({ kind: "", followUp: "", lembagaId: null, businessType: "", page: 1 });
  });

  it("membaca nilai yang sah", () => {
    expect(
      parseMonitoringFilters({
        violation: "terlambat_penilikan",
        followup: "menunggu",
        lembaga: "3",
        type: "kelompok_tani",
        page: "2",
      }),
    ).toEqual({ kind: "terlambat_penilikan", followUp: "menunggu", lembagaId: 3, businessType: "kelompok_tani", page: 2 });
  });

  it("nilai tidak dikenal diabaikan", () => {
    expect(
      parseMonitoringFilters({ violation: "x", followup: "y", lembaga: "-1", type: "z", page: "abc" }),
    ).toEqual({ kind: "", followUp: "", lembagaId: null, businessType: "", page: 1 });
  });

  it("parameter ganda: ambil yang pertama", () => {
    expect(parseMonitoringFilters({ followup: ["ditolak", "sudah"] }).followUp).toBe("ditolak");
  });
});

describe("buildMonitoringWhere", () => {
  it("hanya klien yang sudah terbit sertifikat, ditambah filter LS dan jenis usaha", () => {
    const filters = parseMonitoringFilters({ lembaga: "3", type: "perusahaan" });
    expect(buildMonitoringWhere(filters, pengawas)).toEqual({
      issuedAt: { not: null },
      lembagaId: 3,
      businessType: "perusahaan",
    });
  });

  it("scope role lembaga tidak bisa ditimpa lewat filter", () => {
    const filters = parseMonitoringFilters({ lembaga: "9" });
    expect(buildMonitoringWhere(filters, lembaga).lembagaId).toBe(4);
  });
});

describe("filterViolations dan countByFollowUp", () => {
  const rows = [
    { key: "a", kind: "lapor_sertifikat", followUp: "belum" },
    { key: "b", kind: "terlambat_penilikan", followUp: "menunggu" },
    { key: "c", kind: "terlambat_penilikan", followUp: "sudah" },
    { key: "d", kind: "tidak_melaksanakan", followUp: "ditolak" },
  ];

  it("menyaring jenis dan status tindak lanjut", () => {
    expect(filterViolations(rows, { kind: "terlambat_penilikan", followUp: "" }).map((r) => r.key)).toEqual(["b", "c"]);
    expect(filterViolations(rows, { kind: "terlambat_penilikan", followUp: "sudah" }).map((r) => r.key)).toEqual(["c"]);
    expect(filterViolations(rows, { kind: "", followUp: "" })).toHaveLength(4);
  });

  it("menghitung jumlah per status tindak lanjut", () => {
    expect(countByFollowUp(rows)).toEqual({ semua: 4, belum: 1, menunggu: 1, ditolak: 1, sudah: 1 });
  });
});

describe("monitoringQueryString", () => {
  it("hanya menulis filter yang terisi", () => {
    const filters = parseMonitoringFilters({ violation: "lapor_sertifikat", lembaga: "2" });
    expect(monitoringQueryString(filters)).toBe("?violation=lapor_sertifikat&lembaga=2");
    expect(monitoringQueryString(filters, { followUp: "menunggu", page: 3 })).toBe(
      "?violation=lapor_sertifikat&followup=menunggu&lembaga=2&page=3",
    );
    expect(monitoringQueryString(parseMonitoringFilters({}))).toBe("");
  });
});
