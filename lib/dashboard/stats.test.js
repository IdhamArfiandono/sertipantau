import { describe, expect, it } from "vitest";
import { buildLembagaTable, countIssuedPerMonth, parseYear, summarizeStatusCounts, yearRange } from "./stats.js";

const d = (key) => new Date(`${key}T00:00:00.000Z`);

describe("summarizeStatusCounts", () => {
  it("menjumlahkan per status dan total", () => {
    const rows = [
      { status: "aktif", count: 10 },
      { status: "beku", count: 3 },
      { status: "proses", count: 2 },
    ];
    expect(summarizeStatusCounts(rows)).toEqual({ aktif: 10, proses: 2, beku: 3, cabut: 0, total: 15 });
  });

  it("tanpa data semuanya 0", () => {
    expect(summarizeStatusCounts([])).toEqual({ aktif: 0, proses: 0, beku: 0, cabut: 0, total: 0 });
  });
});

describe("buildLembagaTable", () => {
  const lembaga = [
    { id: 1, name: "LS A", code: "A" },
    { id: 2, name: "LS B", code: "B" },
  ];

  it("satu baris per LS, termasuk LS tanpa klien", () => {
    const rows = [
      { lembagaId: 1, status: "aktif", count: 5 },
      { lembagaId: 1, status: "cabut", count: 1 },
    ];
    expect(buildLembagaTable(lembaga, rows)).toEqual([
      { id: 1, name: "LS A", code: "A", counts: { aktif: 5, proses: 0, beku: 0, cabut: 1, total: 6 } },
      { id: 2, name: "LS B", code: "B", counts: { aktif: 0, proses: 0, beku: 0, cabut: 0, total: 0 } },
    ]);
  });

  it("baris untuk LS yang tidak ada di daftar diabaikan", () => {
    const rows = [{ lembagaId: 99, status: "aktif", count: 5 }];
    expect(buildLembagaTable(lembaga, rows).every((r) => r.counts.total === 0)).toBe(true);
  });
});

describe("countIssuedPerMonth", () => {
  it("12 bulan, dihitung per bulan terbit di tahun yang dipilih", () => {
    const result = countIssuedPerMonth([d("2026-01-31"), d("2026-01-01"), d("2026-12-15"), d("2025-12-31")], 2026);
    expect(result).toHaveLength(12);
    expect(result[0]).toEqual({ month: 1, label: "Jan", count: 2 });
    expect(result[11]).toEqual({ month: 12, label: "Des", count: 1 });
    expect(result.reduce((sum, m) => sum + m.count, 0)).toBe(3);
  });

  it("tanggal dibaca sebagai UTC (1 Jan tidak bergeser ke Desember)", () => {
    expect(countIssuedPerMonth([d("2026-01-01")], 2026)[0].count).toBe(1);
  });

  it("nilai kosong diabaikan", () => {
    expect(countIssuedPerMonth([null, undefined], 2026).every((m) => m.count === 0)).toBe(true);
  });
});

describe("yearRange", () => {
  it("dari tahun terlama sampai terbaru", () => {
    expect(yearRange(d("2022-05-01"), d("2025-02-01"))).toEqual([2022, 2023, 2024, 2025]);
  });

  it("tanpa data: kosong", () => {
    expect(yearRange(null, null)).toEqual([]);
  });
});

describe("parseYear", () => {
  const years = [2023, 2024, 2025];

  it("tahun yang tersedia diterima", () => {
    expect(parseYear("2024", years, 2025)).toBe(2024);
  });

  it("tahun tidak tersedia atau tidak sah: pakai default", () => {
    for (const bad of ["2019", "abc", "", undefined, ["2024x"], "2024.5"]) {
      expect(parseYear(bad, years, 2025)).toBe(2025);
    }
  });

  it("parameter berulang: pakai yang pertama", () => {
    expect(parseYear(["2023", "2024"], years, 2025)).toBe(2023);
  });
});
