import { describe, expect, it } from "vitest";
import {
  IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  normalizeCell,
  readImportSheet,
  sanitizeImportPayload,
  templateHeaders,
  validateImportRows,
} from "./import.js";

const HEADERS = templateHeaders();

/** Satu baris Excel lengkap (urutan kolom template), bisa ditimpa per field. */
function excelRow(overrides = {}) {
  const base = {
    lembagaCode: "SNU",
    name: "PT Kopi Contoh",
    address: "Jl. Contoh 1",
    contactPerson: "Budi",
    businessType: "Perusahaan",
    scope: "Budidaya kopi arabika",
    province: "Jawa Barat",
    farmAreaHa: 120.5,
    productivityTonHa: 0.62,
    contractDate: new Date(Date.UTC(2025, 0, 10)),
    audit1Date: null,
    audit2Date: null,
    correctiveDoneDate: null,
    certificateNumber: "SKL-SNU-2025-9001",
    issuedAt: new Date(Date.UTC(2025, 2, 1)),
    expiresAt: new Date(Date.UTC(2030, 1, 28)),
    certificateReportedAt: new Date(Date.UTC(2025, 2, 20)),
    status: "Aktif",
  };
  const merged = { ...base, ...overrides };
  return IMPORT_COLUMNS.map((c) => merged[c.field]);
}

const CONTEXT = {
  lembagaIdByCode: new Map([["SNU", 81], ["AMI", 82]]),
  existingCertificateNumbers: new Set(),
};

describe("templateHeaders", () => {
  it("sama dengan header yang dibaca parser (satu sumber kolom)", () => {
    const result = readImportSheet([HEADERS]);
    expect(result.error).toBeUndefined();
    expect(HEADERS).toEqual(IMPORT_COLUMNS.map((c) => c.header));
  });
});

describe("normalizeCell", () => {
  it("Date UTC tengah malam menjadi YYYY-MM-DD tanpa geser hari", () => {
    expect(normalizeCell(new Date(Date.UTC(2024, 11, 31)), "date")).toBe("2024-12-31");
    expect(normalizeCell(new Date(Date.UTC(2024, 1, 29)), "date")).toBe("2024-02-29");
  });

  it("teks tanggal dibiarkan (divalidasi kemudian)", () => {
    expect(normalizeCell(" 2025-01-31 ", "date")).toBe("2025-01-31");
  });

  it("angka dibersihkan dari noise floating point", () => {
    expect(normalizeCell(0.62000000000000011, "number")).toBe("0.62");
    expect(normalizeCell(120.5, "number")).toBe("120.5");
    expect(normalizeCell(128.456, "number")).toBe("128.456");
  });

  it("angka di kolom teks menjadi string", () => {
    expect(normalizeCell(12345, "text")).toBe("12345");
  });

  it("kosong menjadi string kosong", () => {
    expect(normalizeCell(null, "text")).toBe("");
    expect(normalizeCell(undefined, "date")).toBe("");
  });
});

describe("readImportSheet", () => {
  it("menolak file tanpa baris", () => {
    expect(readImportSheet([]).error).toMatch(/kosong/i);
  });

  it("menolak header yang kurang kolom, sebutkan kolomnya", () => {
    const result = readImportSheet([HEADERS.filter((h) => h !== "Provinsi"), []]);
    expect(result.error).toContain("Provinsi");
  });

  it("header tidak peka huruf besar/kecil, spasi, dan urutan", () => {
    const shuffled = [...HEADERS].reverse().map((h) => ` ${h.toUpperCase()} `);
    const row = excelRow().reverse();
    const result = readImportSheet([shuffled, row]);
    expect(result.error).toBeUndefined();
    expect(result.rows[0].values.name).toBe("PT Kopi Contoh");
    expect(result.rows[0].values.lembagaCode).toBe("SNU");
  });

  it("melewati baris kosong dan memakai nomor baris Excel (header = baris 1)", () => {
    const result = readImportSheet([HEADERS, excelRow(), [null, "", null], excelRow({ name: "Kedua" })]);
    expect(result.rows.map((r) => r.rowNumber)).toEqual([2, 4]);
    expect(result.rows[1].values.name).toBe("Kedua");
  });

  it("menolak file tanpa baris data", () => {
    expect(readImportSheet([HEADERS]).rows).toEqual([]);
    expect(readImportSheet([HEADERS, [null, ""]]).rows).toEqual([]);
  });

  it(`menolak lebih dari ${MAX_IMPORT_ROWS} baris data`, () => {
    const rows = [HEADERS, ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, () => excelRow())];
    expect(readImportSheet(rows).error).toMatch(String(MAX_IMPORT_ROWS));
  });

  it(`menerima tepat ${MAX_IMPORT_ROWS} baris data`, () => {
    const rows = [HEADERS, ...Array.from({ length: MAX_IMPORT_ROWS }, () => excelRow())];
    expect(readImportSheet(rows).rows).toHaveLength(MAX_IMPORT_ROWS);
  });

  it("mengubah sel ke string sesuai jenis kolom", () => {
    const { rows } = readImportSheet([HEADERS, excelRow()]);
    expect(rows[0].values).toMatchObject({
      farmAreaHa: "120.5",
      productivityTonHa: "0.62",
      contractDate: "2025-01-10",
      audit1Date: "",
      issuedAt: "2025-03-01",
    });
  });
});

function validate(rowOverrides, context = CONTEXT) {
  const { rows } = readImportSheet([HEADERS, ...rowOverrides.map((o) => excelRow(o))]);
  return validateImportRows(rows, context);
}

describe("validateImportRows", () => {
  it("baris sah menghasilkan data siap simpan dengan lembagaId", () => {
    const { valid, invalid } = validate([{}]);
    expect(invalid).toEqual([]);
    expect(valid).toHaveLength(1);
    expect(valid[0].rowNumber).toBe(2);
    expect(valid[0].data).toMatchObject({
      lembagaId: 81,
      businessType: "perusahaan",
      status: "aktif",
      certificateNumber: "SKL-SNU-2025-9001",
    });
    expect(valid[0].data.issuedAt).toEqual(new Date(Date.UTC(2025, 2, 1)));
  });

  it("jenis usaha dan status menerima label atau kunci, tidak peka huruf besar", () => {
    const { valid } = validate([{ businessType: "kelompok_tani", status: "DALAM PROSES", certificateNumber: null, issuedAt: null, expiresAt: null, certificateReportedAt: null }]);
    expect(valid[0].data).toMatchObject({ businessType: "kelompok_tani", status: "proses" });
  });

  it("kode LS tidak dikenal ditolak", () => {
    const { valid, invalid } = validate([{ lembagaCode: "XXX" }]);
    expect(valid).toEqual([]);
    expect(invalid[0].errors.join(" ")).toMatch(/Kode LS.*XXX/);
  });

  it("kode LS tidak peka huruf besar", () => {
    const { valid } = validate([{ lembagaCode: "snu" }]);
    expect(valid[0].data.lembagaId).toBe(81);
  });

  it("pesan error memakai nama kolom Excel", () => {
    const { invalid } = validate([{ name: "", productivityTonHa: 128.456 }]);
    const text = invalid[0].errors.join(" | ");
    expect(text).toContain("Nama klien");
    expect(text).toContain("Produktivitas (ton/ha)");
  });

  it("jenis usaha tidak dikenal ditolak", () => {
    const { invalid } = validate([{ businessType: "Koperasi" }]);
    expect(invalid[0].errors.join(" ")).toContain("Jenis usaha");
  });

  it("nomor sertifikat ganda di dalam file: baris kedua ditolak dengan nomor baris pertama", () => {
    const { valid, invalid } = validate([{}, { name: "Lain" }]);
    expect(valid.map((r) => r.rowNumber)).toEqual([2]);
    expect(invalid[0].rowNumber).toBe(3);
    expect(invalid[0].errors.join(" ")).toMatch(/baris 2/);
  });

  it("nomor sertifikat ganda dibandingkan tanpa beda huruf besar/spasi", () => {
    const { invalid } = validate([{}, { certificateNumber: " skl-snu-2025-9001 " }]);
    expect(invalid).toHaveLength(1);
  });

  it("nomor sertifikat yang sudah ada di database ditolak", () => {
    const context = { ...CONTEXT, existingCertificateNumbers: new Set(["SKL-SNU-2025-9001"]) };
    const { invalid } = validate([{}], context);
    expect(invalid[0].errors.join(" ")).toMatch(/sudah dipakai/);
  });

  it("baris tidak sah tetap membawa nilai mentah untuk ditampilkan", () => {
    const { invalid } = validate([{ lembagaCode: "XXX" }]);
    expect(invalid[0].values.name).toBe("PT Kopi Contoh");
  });
});

describe("sanitizeImportPayload", () => {
  const good = [{ rowNumber: 2, values: Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.field, "x"])) }];

  it("menerima JSON baris yang sah", () => {
    const result = sanitizeImportPayload(JSON.stringify(good));
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].values.name).toBe("x");
  });

  it("menolak JSON rusak atau bukan array", () => {
    expect(sanitizeImportPayload("{bukan json").error).toBeDefined();
    expect(sanitizeImportPayload('{"a":1}').error).toBeDefined();
    expect(sanitizeImportPayload("[]").error).toBeDefined();
  });

  it(`menolak lebih dari ${MAX_IMPORT_ROWS} baris`, () => {
    const many = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => ({ ...good[0], rowNumber: i + 2 }));
    expect(sanitizeImportPayload(JSON.stringify(many)).error).toBeDefined();
  });

  it("hanya mengambil kolom yang dikenal dan nilai string", () => {
    const tampered = [{ rowNumber: 2, values: { ...good[0].values, name: { $ne: 1 }, lembagaId: 99, extra: "y" } }];
    const { rows } = sanitizeImportPayload(JSON.stringify(tampered));
    expect(rows[0].values.name).toBe("");
    expect(rows[0].values).not.toHaveProperty("lembagaId");
    expect(rows[0].values).not.toHaveProperty("extra");
  });

  it("menolak nomor baris yang tidak sah", () => {
    expect(sanitizeImportPayload(JSON.stringify([{ ...good[0], rowNumber: "2" }])).error).toBeDefined();
  });
});
