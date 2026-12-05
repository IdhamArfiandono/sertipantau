// Impor klien dari Excel sebagai fungsi murni (tanpa Prisma, tanpa membaca file).
// Alurnya dua langkah: pratinjau (baca + validasi, belum menyimpan) lalu
// konfirmasi (validasi ULANG di server, baru simpan). Fungsi di sini dipakai di
// kedua langkah, jadi aturan validasinya sama persis dengan form Tambah Klien.
import { toDateKey } from "../rules/dates.js";
import { BUSINESS_TYPE_LABELS, CLIENT_STATUS_LABELS } from "./query.js";
import { validateClientInput } from "./validate.js";

export const MAX_IMPORT_ROWS = 500;
// Di bawah batas body Server Action (next.config.mjs, 2 MB) supaya pesan
// error kita yang muncul, bukan error bawaan Next.js.
export const MAX_IMPORT_FILE_BYTES = 1024 * 1024;

// Satu-satunya daftar kolom: dipakai parser DAN pembuat template.
// kind: text | number | date | code (kode LS) | businessType | status
export const IMPORT_COLUMNS = Object.freeze([
  { field: "lembagaCode", header: "Kode LS", kind: "code" },
  { field: "name", header: "Nama klien", kind: "text" },
  { field: "address", header: "Alamat", kind: "text" },
  { field: "contactPerson", header: "Narahubung", kind: "text" },
  { field: "businessType", header: "Jenis usaha", kind: "businessType" },
  { field: "scope", header: "Ruang lingkup", kind: "text" },
  { field: "province", header: "Provinsi", kind: "text" },
  { field: "farmAreaHa", header: "Luas kebun (ha)", kind: "number" },
  { field: "productivityTonHa", header: "Produktivitas (ton/ha)", kind: "number" },
  { field: "contractDate", header: "Tanggal kontrak", kind: "date" },
  { field: "audit1Date", header: "Audit tahap 1", kind: "date" },
  { field: "audit2Date", header: "Audit tahap 2", kind: "date" },
  { field: "correctiveDoneDate", header: "Tindakan perbaikan selesai", kind: "date" },
  { field: "certificateNumber", header: "Nomor sertifikat", kind: "text" },
  { field: "issuedAt", header: "Tanggal terbit", kind: "date" },
  { field: "expiresAt", header: "Tanggal kedaluwarsa", kind: "date" },
  { field: "certificateReportedAt", header: "Tanggal lapor sertifikat", kind: "date" },
  { field: "status", header: "Status", kind: "status" },
]);

const HEADER_BY_FIELD = Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.field, c.header]));
// Error validasi LS dilaporkan di field lembagaId; tampilkan sebagai kolom "Kode LS".
HEADER_BY_FIELD.lembagaId = HEADER_BY_FIELD.lembagaCode;

export function templateHeaders() {
  return IMPORT_COLUMNS.map((c) => c.header);
}

function normalizeKey(value) {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/** Kunci dan label sama-sama diterima: "kelompok_tani" atau "Kelompok Tani". */
function lookupTable(labels) {
  const table = new Map();
  for (const [key, label] of Object.entries(labels)) {
    table.set(normalizeKey(key), key);
    table.set(normalizeKey(label), key);
  }
  return table;
}

const BUSINESS_TYPE_LOOKUP = lookupTable(BUSINESS_TYPE_LABELS);
const STATUS_LOOKUP = lookupTable(CLIENT_STATUS_LABELS);

/** Isi sel Excel (string, number, boolean, Date, null) -> string untuk validasi. */
export function normalizeCell(value, kind) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    // read-excel-file mengembalikan tanggal sebagai UTC tengah malam.
    return kind === "date" ? toDateKey(value) : value.toISOString().slice(0, 10);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    // Excel menyimpan 0.62 sebagai 0.62000000000000011. toPrecision(15)
    // membuang noise itu tanpa membulatkan angka asli seperti 128.456.
    return String(Number(value.toPrecision(15)));
  }
  return String(value).trim();
}

function isEmptyRow(row) {
  return !row || row.every((cell) => normalizeCell(cell, "text") === "");
}

/**
 * Baca isi sheet (array 2D dari read-excel-file). Baris 1 = header.
 * @returns {{ error: string } | { rows: { rowNumber: number, values: Record<string, string> }[] }}
 */
export function readImportSheet(sheetRows) {
  if (!Array.isArray(sheetRows) || sheetRows.length === 0) return { error: "File kosong." };

  const headerRow = sheetRows[0] ?? [];
  const indexByHeader = new Map();
  headerRow.forEach((cell, index) => {
    const key = normalizeKey(cell);
    if (key && !indexByHeader.has(key)) indexByHeader.set(key, index);
  });

  const missing = IMPORT_COLUMNS.filter((c) => !indexByHeader.has(normalizeKey(c.header))).map((c) => c.header);
  if (missing.length > 0) {
    return { error: `Kolom tidak ditemukan di baris pertama: ${missing.join(", ")}. Gunakan template yang disediakan.` };
  }

  const rows = [];
  for (let i = 1; i < sheetRows.length; i += 1) {
    const row = sheetRows[i];
    if (isEmptyRow(row)) continue;
    if (rows.length === MAX_IMPORT_ROWS) {
      return { error: `Maksimal ${MAX_IMPORT_ROWS} baris data per file. Bagi file menjadi beberapa bagian.` };
    }
    const values = {};
    for (const column of IMPORT_COLUMNS) {
      values[column.field] = normalizeCell(row[indexByHeader.get(normalizeKey(column.header))], column.kind);
    }
    rows.push({ rowNumber: i + 1, values });
  }
  return { rows };
}

function certificateKey(value) {
  return normalizeKey(value);
}

/**
 * Validasi setiap baris dengan aturan form Tambah Klien, ditambah:
 * kode LS harus dikenal dan nomor sertifikat tidak boleh kembar (di file maupun di database).
 * @param {{ rowNumber: number, values: Record<string, string> }[]} rows
 * @param {{ lembagaIdByCode: Map<string, number>, existingCertificateNumbers: Set<string> }} context
 *   existingCertificateNumbers: nomor yang sudah ada di database (huruf apa pun).
 */
export function validateImportRows(rows, { lembagaIdByCode, existingCertificateNumbers }) {
  const idByCode = new Map([...lembagaIdByCode].map(([code, id]) => [normalizeKey(code), id]));
  const existing = new Set([...existingCertificateNumbers].map(certificateKey));
  const firstRowByCertificate = new Map();
  const valid = [];
  const invalid = [];

  for (const { rowNumber, values } of rows) {
    const errors = [];
    const code = values.lembagaCode ?? "";
    const lembagaId = idByCode.get(normalizeKey(code));
    if (!code) errors.push("Kode LS: wajib diisi");
    else if (!lembagaId) errors.push(`Kode LS: "${code}" tidak dikenal`);

    const input = {
      ...values,
      lembagaId: lembagaId ? String(lembagaId) : "",
      businessType: BUSINESS_TYPE_LOOKUP.get(normalizeKey(values.businessType)) ?? values.businessType ?? "",
      status: STATUS_LOOKUP.get(normalizeKey(values.status)) ?? values.status ?? "",
    };
    const { data, errors: fieldErrors } = validateClientInput(input);
    for (const [field, message] of Object.entries(fieldErrors)) {
      // Error LS sudah dilaporkan di atas dengan pesan yang lebih jelas.
      if (field === "lembagaId") continue;
      errors.push(`${HEADER_BY_FIELD[field] ?? field}: ${message}`);
    }

    const certificate = certificateKey(values.certificateNumber);
    if (certificate) {
      if (existing.has(certificate)) {
        errors.push("Nomor sertifikat: sudah dipakai klien lain");
      } else if (firstRowByCertificate.has(certificate)) {
        errors.push(`Nomor sertifikat: sama dengan baris ${firstRowByCertificate.get(certificate)}`);
      } else {
        firstRowByCertificate.set(certificate, rowNumber);
      }
    }

    if (errors.length > 0 || !data) invalid.push({ rowNumber, values, errors });
    else valid.push({ rowNumber, values, data });
  }
  return { valid, invalid };
}

/**
 * Baris yang dikirim balik dari browser saat konfirmasi. Tidak dipercaya:
 * hanya kolom yang dikenal, hanya string, jumlah baris dibatasi.
 * @returns {{ error: string } | { rows: { rowNumber: number, values: Record<string, string> }[] }}
 */
export function sanitizeImportPayload(json) {
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { error: "Data pratinjau rusak. Ulangi unggah file." };
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return { error: "Tidak ada baris untuk disimpan." };
  if (parsed.length > MAX_IMPORT_ROWS) return { error: `Maksimal ${MAX_IMPORT_ROWS} baris per impor.` };

  const rows = [];
  for (const item of parsed) {
    if (!item || !Number.isInteger(item.rowNumber) || item.rowNumber < 2 || typeof item.values !== "object" || item.values === null) {
      return { error: "Data pratinjau rusak. Ulangi unggah file." };
    }
    const values = {};
    for (const { field } of IMPORT_COLUMNS) {
      const value = item.values[field];
      values[field] = typeof value === "string" ? value.trim() : "";
    }
    rows.push({ rowNumber: item.rowNumber, values });
  }
  return { rows };
}
