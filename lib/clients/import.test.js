import { describe, expect, it } from "vitest";
import {
  IMPORT_COLUMNS,
  IMPORT_MODES,
  MAX_IMPORT_ROWS,
  changedFields,
  normalizeCell,
  readImportSheet,
  sanitizeImportPayload,
  templateHeaders,
  validateImportRows,
} from "./import.js";

const HEADERS = templateHeaders();
const TODAY = "2026-12-05";
const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));

/** Satu baris Excel lengkap (urutan kolom template), bisa ditimpa per field. */
function excelRow(overrides = {}) {
  const base = {
    id: null,
    lembagaCode: "SNU",
    name: "PT Kopi Contoh",
    address: "Jl. Contoh 1",
    contactPerson: "Budi",
    businessType: "Perusahaan",
    scope: "Budidaya kopi arabika",
    province: "Jawa Barat",
    farmAreaHa: 120.5,
    productivityTonHa: 0.62,
    contractDate: utc(2025, 1, 10),
    audit1Date: null,
    audit2Date: null,
    correctiveDoneDate: null,
    certificateNumber: "SKL-SNU-2025-9001",
    issuedAt: utc(2025, 3, 1),
    expiresAt: utc(2030, 2, 28),
    certificateReportedAt: utc(2025, 3, 20),
    status: "Aktif",
  };
  const merged = { ...base, ...overrides };
  return IMPORT_COLUMNS.map((c) => merged[c.field]);
}

/** Klien di database yang sama persis dengan excelRow() default (Decimal sebagai string, seperti Prisma). */
function dbClient(overrides = {}) {
  return {
    id: 10,
    lembagaId: 81,
    name: "PT Kopi Contoh",
    address: "Jl. Contoh 1",
    contactPerson: "Budi",
    businessType: "perusahaan",
    scope: "Budidaya kopi arabika",
    province: "Jawa Barat",
    farmAreaHa: "120.5",
    productivityTonHa: "0.62",
    contractDate: utc(2025, 1, 10),
    audit1Date: null,
    audit2Date: null,
    correctiveDoneDate: null,
    certificateNumber: "SKL-SNU-2025-9001",
    issuedAt: utc(2025, 3, 1),
    expiresAt: utc(2030, 2, 28),
    certificateReportedAt: utc(2025, 3, 20),
    status: "aktif",
    frozenAt: null,
    ...overrides,
  };
}

const LEMBAGAS = [
  { id: 81, code: "SNU", isActive: true },
  { id: 82, code: "AMI", isActive: true },
  { id: 83, code: "OLD", isActive: false },
];

function context(existingClients = []) {
  return { lembagas: LEMBAGAS, existingClients, today: TODAY };
}

function validate(rowOverrides, { mode = "tambah", existing = [] } = {}) {
  const { rows } = readImportSheet([HEADERS, ...rowOverrides.map((o) => excelRow(o))]);
  return validateImportRows(rows, context(existing), mode);
}

const errorsOf = (result, index = 0) => result.invalid[index].errors.join(" | ");

describe("templateHeaders", () => {
  it("sama dengan header yang dibaca parser (satu sumber kolom)", () => {
    expect(readImportSheet([HEADERS]).error).toBeUndefined();
    expect(HEADERS).toEqual(IMPORT_COLUMNS.map((c) => c.header));
    expect(HEADERS[0]).toBe("ID");
  });
});

describe("normalizeCell", () => {
  it("Date UTC tengah malam menjadi YYYY-MM-DD tanpa geser hari", () => {
    expect(normalizeCell(utc(2024, 12, 31), "date")).toBe("2024-12-31");
    expect(normalizeCell(utc(2024, 2, 29), "date")).toBe("2024-02-29");
  });

  it("teks tanggal dibiarkan (divalidasi kemudian)", () => {
    expect(normalizeCell(" 2025-01-31 ", "date")).toBe("2025-01-31");
  });

  it("angka dibersihkan dari noise floating point", () => {
    expect(normalizeCell(0.62000000000000011, "number")).toBe("0.62");
    expect(normalizeCell(120.5, "number")).toBe("120.5");
    expect(normalizeCell(128.456, "number")).toBe("128.456");
  });

  it("angka di kolom teks dan ID menjadi string", () => {
    expect(normalizeCell(12345, "text")).toBe("12345");
    expect(normalizeCell(2044, "id")).toBe("2044");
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

  it("kolom ID boleh tidak ada (template versi lama)", () => {
    const result = readImportSheet([HEADERS.slice(1), excelRow().slice(1)]);
    expect(result.error).toBeUndefined();
    expect(result.rows[0].values.id).toBe("");
  });

  it("header tidak peka huruf besar/kecil, spasi, dan urutan", () => {
    const shuffled = [...HEADERS].reverse().map((h) => ` ${h.toUpperCase()} `);
    const result = readImportSheet([shuffled, excelRow().reverse()]);
    expect(result.error).toBeUndefined();
    expect(result.rows[0].values.name).toBe("PT Kopi Contoh");
    expect(result.rows[0].values.lembagaCode).toBe("SNU");
  });

  it("melewati baris kosong dan memakai nomor baris Excel (header = baris 1)", () => {
    const result = readImportSheet([HEADERS, excelRow(), [null, "", null], excelRow({ name: "Kedua" })]);
    expect(result.rows.map((r) => r.rowNumber)).toEqual([2, 4]);
    expect(result.rows[1].values.name).toBe("Kedua");
  });

  it("file tanpa baris data menghasilkan daftar kosong", () => {
    expect(readImportSheet([HEADERS]).rows).toEqual([]);
    expect(readImportSheet([HEADERS, [null, ""]]).rows).toEqual([]);
  });

  it(`menolak lebih dari ${MAX_IMPORT_ROWS} baris data, menerima tepat ${MAX_IMPORT_ROWS}`, () => {
    const make = (n) => [HEADERS, ...Array.from({ length: n }, () => excelRow())];
    expect(readImportSheet(make(MAX_IMPORT_ROWS + 1)).error).toMatch(String(MAX_IMPORT_ROWS));
    expect(readImportSheet(make(MAX_IMPORT_ROWS)).rows).toHaveLength(MAX_IMPORT_ROWS);
  });

  it("mengubah sel ke string sesuai jenis kolom", () => {
    const { rows } = readImportSheet([HEADERS, excelRow({ id: 2044 })]);
    expect(rows[0].values).toMatchObject({
      id: "2044",
      farmAreaHa: "120.5",
      productivityTonHa: "0.62",
      contractDate: "2025-01-10",
      audit1Date: "",
      issuedAt: "2025-03-01",
    });
  });
});

describe("validateImportRows: mode Tambah", () => {
  it("baris sah menjadi klien baru dengan lembagaId", () => {
    const { valid, invalid } = validate([{}]);
    expect(invalid).toEqual([]);
    expect(valid[0]).toMatchObject({ rowNumber: 2, action: "create" });
    expect(valid[0].data).toMatchObject({
      lembagaId: 81,
      businessType: "perusahaan",
      status: "aktif",
      certificateNumber: "SKL-SNU-2025-9001",
    });
    expect(valid[0].data.issuedAt).toEqual(utc(2025, 3, 1));
  });

  it("jenis usaha dan status menerima label atau kunci, tidak peka huruf besar", () => {
    const { valid } = validate([
      { businessType: "kelompok_tani", status: "DALAM PROSES", certificateNumber: null, issuedAt: null, expiresAt: null, certificateReportedAt: null },
    ]);
    expect(valid[0].data).toMatchObject({ businessType: "kelompok_tani", status: "proses" });
  });

  it("ID terisi ditolak: arahkan ke mode Perbarui (mencegah klien dobel)", () => {
    const result = validate([{ id: 10 }], { existing: [dbClient()] });
    expect(result.valid).toEqual([]);
    expect(errorsOf(result)).toMatch(/Perbarui/);
  });

  it("kode LS tidak dikenal ditolak; kode tidak peka huruf besar", () => {
    expect(errorsOf(validate([{ lembagaCode: "XXX" }]))).toMatch(/Kode LS.*XXX/);
    expect(validate([{ lembagaCode: "snu" }]).valid[0].data.lembagaId).toBe(81);
  });

  it("klien baru ke LS nonaktif ditolak", () => {
    expect(errorsOf(validate([{ lembagaCode: "OLD" }]))).toMatch(/tidak aktif/);
  });

  it("pesan error memakai nama kolom Excel", () => {
    const text = errorsOf(validate([{ name: "", productivityTonHa: 128.456 }]));
    expect(text).toContain("Nama klien");
    expect(text).toContain("Produktivitas (ton/ha)");
  });

  it("nomor sertifikat ganda di dalam file: baris kedua ditolak, tanpa beda huruf/spasi", () => {
    const result = validate([{}, { name: "Lain", certificateNumber: " skl-snu-2025-9001 " }]);
    expect(result.valid.map((r) => r.rowNumber)).toEqual([2]);
    expect(errorsOf(result)).toMatch(/baris 2/);
  });

  it("nomor sertifikat yang sudah ada di database ditolak", () => {
    const result = validate([{ name: "Nama Lain" }], { existing: [dbClient({ name: "Beda" })] });
    expect(errorsOf(result)).toMatch(/sudah dipakai/);
  });

  it("nama + LS yang sudah ada di database ditolak (klien Dalam Proses tanpa sertifikat tidak dobel)", () => {
    const proses = { status: "Dalam Proses", certificateNumber: null, issuedAt: null, expiresAt: null, certificateReportedAt: null };
    const result = validate([{ ...proses, name: "  pt kopi CONTOH " }], { existing: [dbClient({ certificateNumber: "X-1" })] });
    expect(errorsOf(result)).toMatch(/sudah ada di LS ini \(ID 10\)/);
  });

  it("nama sama di LS lain boleh", () => {
    const result = validate([{ certificateNumber: "BARU-1" }], { existing: [dbClient({ lembagaId: 82, certificateNumber: "X-1" })] });
    expect(result.invalid).toEqual([]);
  });

  it("nama + LS kembar di dalam file ditolak", () => {
    const result = validate([{}, { certificateNumber: "BARU-2" }]);
    expect(errorsOf(result)).toMatch(/Nama klien.*baris 2/);
  });

  it("baris tidak sah tetap membawa nilai mentah untuk ditampilkan", () => {
    expect(validate([{ lembagaCode: "XXX" }]).invalid[0].values.name).toBe("PT Kopi Contoh");
  });
});

describe("validateImportRows: mode Perbarui", () => {
  const update = (overrides, existing = [dbClient()]) => validate([overrides], { mode: "perbarui", existing });

  it("baris hasil export yang tidak diubah = tidak berubah", () => {
    const { valid, invalid } = update({ id: 10 });
    expect(invalid).toEqual([]);
    expect(valid[0]).toMatchObject({ action: "unchanged", clientId: 10, changes: [] });
  });

  it("baris dengan ID dan isi berbeda = diperbarui, sebutkan kolom yang berubah", () => {
    const { valid } = update({ id: 10, province: "Bali", expiresAt: utc(2031, 1, 1) });
    expect(valid[0]).toMatchObject({ action: "update", clientId: 10 });
    expect(valid[0].changes).toEqual(["Provinsi", "Tanggal kedaluwarsa"]);
  });

  it("ID tidak ditemukan atau bukan angka ditolak", () => {
    expect(errorsOf(update({ id: 999 }))).toMatch(/ID 999 tidak ditemukan/);
    expect(errorsOf(update({ id: "abc" }))).toMatch(/ID/);
  });

  it("ID yang sama dua kali di file: baris kedua ditolak", () => {
    const result = validate([{ id: 10 }, { id: 10 }], { mode: "perbarui", existing: [dbClient()] });
    expect(result.valid).toHaveLength(1);
    expect(errorsOf(result)).toMatch(/ID.*baris 2/);
  });

  it("baris tanpa ID diperlakukan sebagai klien baru (tetap dicek duplikat)", () => {
    const fresh = update({ name: "Klien Baru", certificateNumber: "BARU-3" });
    expect(fresh.valid[0].action).toBe("create");
    const duplicate = update({});
    expect(errorsOf(duplicate)).toMatch(/sudah dipakai|sudah ada/);
  });

  it("nomor sertifikat milik klien itu sendiri boleh; milik klien lain ditolak", () => {
    const other = dbClient({ id: 11, name: "Lain", certificateNumber: "SKL-LAIN" });
    expect(update({ id: 10 }, [dbClient(), other]).invalid).toEqual([]);
    expect(errorsOf(update({ id: 10, certificateNumber: "skl-lain" }, [dbClient(), other]))).toMatch(/sudah dipakai/);
  });

  it("aturan perpindahan status tetap berlaku (cabut tidak bisa langsung aktif)", () => {
    const result = update({ id: 10 }, [dbClient({ status: "cabut" })]);
    expect(errorsOf(result)).toMatch(/Status:.*dicabut/);
  });

  it("mengubah status menjadi Cabut boleh", () => {
    const { valid } = update({ id: 10, status: "Cabut" });
    expect(valid[0]).toMatchObject({ action: "update", changes: ["Status"] });
  });

  it("klien di LS nonaktif boleh diperbarui selama LS tidak diubah", () => {
    const existing = [dbClient({ lembagaId: 83 })];
    expect(update({ id: 10, lembagaCode: "OLD", province: "Bali" }, existing).invalid).toEqual([]);
  });

  it("memindahkan klien ke LS nonaktif ditolak", () => {
    expect(errorsOf(update({ id: 10, lembagaCode: "OLD" }))).toMatch(/tidak aktif/);
  });

  it("nama tidak diubah: tidak dicek duplikat walaupun data lama sudah kembar", () => {
    const twin = dbClient({ id: 11, certificateNumber: "SKL-KEMBAR" });
    expect(update({ id: 10 }, [dbClient(), twin]).invalid).toEqual([]);
  });

  it("mengganti nama menjadi nama klien lain di LS yang sama ditolak", () => {
    const other = dbClient({ id: 11, name: "Nama Lain", certificateNumber: "SKL-LAIN" });
    expect(errorsOf(update({ id: 10, name: "nama lain" }, [dbClient(), other]))).toMatch(/sudah ada di LS ini \(ID 11\)/);
  });
});

describe("validateImportRows: mode tidak dikenal", () => {
  it("dilempar sebagai error program", () => {
    expect(() => validate([{}], { mode: "ganti" })).toThrow();
    expect(IMPORT_MODES).toEqual(["tambah", "perbarui"]);
  });
});

describe("changedFields", () => {
  it("membandingkan Decimal (string), tanggal, dan null dengan benar", () => {
    const data = { ...dbClient(), farmAreaHa: 120.5, productivityTonHa: 0.62 };
    expect(changedFields(dbClient(), data)).toEqual([]);
    expect(changedFields(dbClient(), { ...data, audit1Date: utc(2025, 2, 1), lembagaId: 82 })).toEqual(["Kode LS", "Audit tahap 1"]);
  });
});

describe("sanitizeImportPayload", () => {
  const good = [{ rowNumber: 2, values: Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.field, "x"])) }];

  it("menerima JSON baris yang sah", () => {
    const result = sanitizeImportPayload(JSON.stringify(good));
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].values.name).toBe("x");
    expect(result.rows[0].values.id).toBe("x");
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
