import { describe, expect, it } from "vitest";
import { readImportSheet, templateHeaders, validateImportRows } from "./import.js";
import { buildClientWorkbook, clientToCells, exportFileName } from "./workbook.js";

const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));

// Bentuk klien seperti hasil Prisma (Decimal punya toString, LS ikut di-include).
const decimal = (text) => ({ toString: () => text });
const CLIENT = {
  id: 2044,
  lembagaId: 81,
  lembaga: { code: "SNU" },
  name: "PT Kopi Contoh",
  address: "Jl. Contoh 1",
  contactPerson: "Budi",
  businessType: "kelompok_tani",
  scope: "Budidaya kopi arabika",
  province: "Jawa Barat",
  farmAreaHa: decimal("128.46"),
  productivityTonHa: decimal("0.62"),
  contractDate: utc(2025, 1, 10),
  audit1Date: null,
  audit2Date: null,
  correctiveDoneDate: null,
  certificateNumber: "SKL-SNU-2025-9001",
  issuedAt: utc(2025, 3, 1),
  expiresAt: utc(2030, 2, 28),
  certificateReportedAt: utc(2025, 3, 20),
  status: "beku",
  frozenAt: utc(2026, 11, 1),
};

const LEMBAGAS = [
  { id: 81, code: "SNU", name: "PT Sertifika Nusantara", isActive: true },
  { id: 82, code: "OLD", name: "LS Lama", isActive: false },
];

/** Nilai sel seperti yang dibaca read-excel-file dari file hasil tulis. */
const cellValue = (cell) => (cell && typeof cell === "object" && !(cell instanceof Date) ? cell.value : cell);

describe("clientToCells", () => {
  it("memakai label (bukan kunci), angka, dan Date", () => {
    const values = clientToCells(CLIENT).map(cellValue);
    expect(values.slice(0, 3)).toEqual([2044, "SNU", "PT Kopi Contoh"]);
    expect(values).toContain("Kelompok Tani");
    expect(values).toContain("Beku");
    expect(values).toContain(128.46);
    expect(values).toContain(0.62);
    expect(values).toContainEqual(utc(2025, 3, 1));
  });

  it("tanggal kosong tetap null, sel tanggal punya format", () => {
    const cells = clientToCells(CLIENT);
    const headers = templateHeaders();
    expect(cells[headers.indexOf("Audit tahap 1")]).toBeNull();
    expect(cells[headers.indexOf("Tanggal terbit")]).toMatchObject({ format: "yyyy-mm-dd" });
  });
});

describe("buildClientWorkbook", () => {
  it("sheet pertama = Klien: header lalu satu baris per klien", () => {
    const [klien, guide] = buildClientWorkbook({ clients: [CLIENT], lembagas: LEMBAGAS });
    expect(klien.sheet).toBe("Klien");
    expect(klien.data[0].map(cellValue)).toEqual(templateHeaders());
    expect(klien.data).toHaveLength(2);
    expect(guide.sheet).toBe("Petunjuk");
  });

  it("template = workbook tanpa klien (hanya header)", () => {
    const [klien] = buildClientWorkbook({ clients: [], lembagas: LEMBAGAS });
    expect(klien.data).toHaveLength(1);
  });

  it("petunjuk hanya mendaftar LS aktif", () => {
    const [, guide] = buildClientWorkbook({ clients: [], lembagas: LEMBAGAS });
    const text = JSON.stringify(guide.data);
    expect(text).toContain("PT Sertifika Nusantara");
    expect(text).not.toContain("LS Lama");
  });

  it("round-trip: export lalu impor mode Perbarui = tidak berubah", () => {
    const [klien] = buildClientWorkbook({ clients: [CLIENT], lembagas: LEMBAGAS });
    const sheetRows = klien.data.map((row) => row.map(cellValue));
    const { rows } = readImportSheet(sheetRows);
    const existing = { ...CLIENT, farmAreaHa: "128.46", productivityTonHa: "0.62" };
    const { valid, invalid } = validateImportRows(
      rows,
      { lembagas: LEMBAGAS, existingClients: [existing], today: "2026-12-05" },
      "perbarui",
    );
    expect(invalid).toEqual([]);
    expect(valid[0]).toMatchObject({ action: "unchanged", clientId: 2044 });
  });
});

describe("exportFileName", () => {
  it("memuat status dan tanggal", () => {
    expect(exportFileName("aktif", "2026-12-05")).toBe("klien-aktif-2026-12-05.xlsx");
  });
});
