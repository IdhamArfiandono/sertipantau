// Impor klien dari Excel sebagai fungsi murni (tanpa Prisma, tanpa membaca file).
// Alurnya dua langkah: pratinjau (baca + validasi, belum menyimpan) lalu
// konfirmasi (validasi ULANG di server, baru simpan). Fungsi di sini dipakai di
// kedua langkah, jadi aturan validasinya sama persis dengan form Tambah/Edit Klien.
//
// Dua mode:
// - "tambah": setiap baris menjadi klien baru. Kolom ID harus kosong.
// - "perbarui": baris ber-ID memperbarui klien itu (file hasil export);
//   baris tanpa ID menjadi klien baru. Klien yang tidak ada di file TIDAK dihapus.
import { toDateKey } from "../rules/dates.js";
import { BUSINESS_TYPE_LABELS, CLIENT_STATUS_LABELS } from "./query.js";
import { checkStatusTransition } from "./status.js";
import { inactiveLembagaError, validateClientInput } from "./validate.js";

export const MAX_IMPORT_ROWS = 500;
// Di bawah batas body Server Action (next.config.mjs, 2 MB) supaya pesan
// error kita yang muncul, bukan error bawaan Next.js.
export const MAX_IMPORT_FILE_BYTES = 1024 * 1024;

export const IMPORT_MODES = ["tambah", "perbarui"];

// Satu-satunya daftar kolom: dipakai parser, template, DAN export.
// kind: id | text | number | date | code (kode LS) | businessType | status
// optional: kolom boleh tidak ada di file (template versi lama tanpa ID).
export const IMPORT_COLUMNS = Object.freeze([
  { field: "id", header: "ID", kind: "id", optional: true },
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
// Di database LS disimpan sebagai lembagaId; tampilkan sebagai kolom "Kode LS".
HEADER_BY_FIELD.lembagaId = HEADER_BY_FIELD.lembagaCode;

// Kolom data klien yang dibandingkan untuk "diperbarui" vs "tidak berubah", urut seperti di file.
const COMPARED_FIELDS = IMPORT_COLUMNS.filter((c) => c.field !== "id").map((c) =>
  c.field === "lembagaCode" ? { field: "lembagaId", kind: "id" } : c,
);

const ID_PATTERN = /^[1-9]\d{0,9}$/;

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

  const indexByHeader = new Map();
  (sheetRows[0] ?? []).forEach((cell, index) => {
    const key = normalizeKey(cell);
    if (key && !indexByHeader.has(key)) indexByHeader.set(key, index);
  });

  const missing = IMPORT_COLUMNS.filter((c) => !c.optional && !indexByHeader.has(normalizeKey(c.header))).map((c) => c.header);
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
      const index = indexByHeader.get(normalizeKey(column.header));
      values[column.field] = index === undefined ? "" : normalizeCell(row[index], column.kind);
    }
    rows.push({ rowNumber: i + 1, values });
  }
  return { rows };
}

/** Nilai kolom dalam bentuk yang bisa dibandingkan (Decimal Prisma, Date, number, string). */
function comparable(value, kind) {
  if (value === null || value === undefined || value === "") return null;
  if (kind === "date") return toDateKey(value);
  if (kind === "number" || kind === "id") return Number(String(value));
  return String(value);
}

/**
 * Kolom yang berbeda antara klien di database dan data hasil validasi.
 * @returns {string[]} judul kolom Excel, urut seperti di file
 */
export function changedFields(existing, data) {
  return COMPARED_FIELDS.filter(({ field, kind }) => comparable(existing[field], kind) !== comparable(data[field], kind)).map(
    ({ field }) => HEADER_BY_FIELD[field],
  );
}

/** Indeks klien yang sudah ada di database untuk pengecekan duplikat. */
function indexExisting(existingClients) {
  const byId = new Map();
  const certificateOwner = new Map();
  const nameOwner = new Map();
  for (const client of existingClients) {
    byId.set(client.id, client);
    if (client.certificateNumber) certificateOwner.set(normalizeKey(client.certificateNumber), client.id);
    const key = `${client.lembagaId}|${normalizeKey(client.name)}`;
    if (!nameOwner.has(key)) nameOwner.set(key, client.id);
  }
  return { byId, certificateOwner, nameOwner };
}

/**
 * Validasi setiap baris dengan aturan form klien, ditambah aturan impor:
 * kode LS dikenal dan aktif, ID (mode perbarui), nomor sertifikat dan nama+LS tidak kembar
 * (di file maupun di database), aturan perpindahan status.
 *
 * @param {{ rowNumber: number, values: Record<string, string> }[]} rows
 * @param {object} context
 * @param {{ id: number, code: string, isActive: boolean }[]} context.lembagas semua LS
 * @param {object[]} context.existingClients klien di database yang mungkin bersinggungan
 *   (ID, nomor sertifikat, atau nama yang ada di file)
 * @param {string} context.today "YYYY-MM-DD"
 * @param {"tambah"|"perbarui"} mode
 * @returns {{ valid: object[], invalid: object[] }}
 *   valid: { rowNumber, values, data, action: "create"|"update"|"unchanged", clientId?, changes }
 */
export function validateImportRows(rows, { lembagas, existingClients, today }, mode) {
  if (!IMPORT_MODES.includes(mode)) throw new Error(`Mode impor tidak dikenal: ${mode}`);

  const lembagaByCode = new Map(lembagas.map((l) => [normalizeKey(l.code), l]));
  const existing = indexExisting(existingClients);
  const firstRowById = new Map();
  const firstRowByCertificate = new Map();
  const firstRowByName = new Map();
  const valid = [];
  const invalid = [];

  for (const { rowNumber, values } of rows) {
    const errors = [];

    // ID: penentu klien baru vs memperbarui klien yang ada.
    let current = null;
    const idText = values.id ?? "";
    if (idText) {
      if (mode === "tambah") {
        errors.push("ID: terisi. Kosongkan ID untuk menambah klien baru, atau pilih mode Perbarui untuk memperbarui klien ini.");
      } else if (!ID_PATTERN.test(idText)) {
        errors.push("ID: harus angka dari file hasil export. Kosongkan untuk klien baru.");
      } else if (firstRowById.has(idText)) {
        errors.push(`ID: sama dengan baris ${firstRowById.get(idText)}`);
      } else {
        firstRowById.set(idText, rowNumber);
        current = existing.byId.get(Number(idText)) ?? null;
        if (!current) errors.push(`ID: klien dengan ID ${idText} tidak ditemukan (mungkin sudah dihapus)`);
      }
    }

    const code = values.lembagaCode ?? "";
    const lembaga = lembagaByCode.get(normalizeKey(code));
    if (!code) errors.push("Kode LS: wajib diisi");
    else if (!lembaga) errors.push(`Kode LS: "${code}" tidak dikenal`);
    else {
      const inactive = inactiveLembagaError({ lembaga, currentLembagaId: current?.lembagaId ?? null });
      if (inactive) errors.push(`Kode LS: ${inactive}`);
    }

    const { data, errors: fieldErrors } = validateClientInput({
      ...values,
      lembagaId: lembaga ? String(lembaga.id) : "",
      businessType: BUSINESS_TYPE_LOOKUP.get(normalizeKey(values.businessType)) ?? values.businessType ?? "",
      status: STATUS_LOOKUP.get(normalizeKey(values.status)) ?? values.status ?? "",
    });
    for (const [field, message] of Object.entries(fieldErrors)) {
      // Error LS sudah dilaporkan di atas dengan pesan yang lebih jelas.
      if (field !== "lembagaId") errors.push(`${HEADER_BY_FIELD[field] ?? field}: ${message}`);
    }

    const certificate = normalizeKey(values.certificateNumber);
    if (certificate) {
      const owner = existing.certificateOwner.get(certificate);
      if (owner !== undefined && owner !== current?.id) {
        errors.push("Nomor sertifikat: sudah dipakai klien lain");
      } else if (firstRowByCertificate.has(certificate)) {
        errors.push(`Nomor sertifikat: sama dengan baris ${firstRowByCertificate.get(certificate)}`);
      } else {
        firstRowByCertificate.set(certificate, rowNumber);
      }
    }

    // Nama + LS: mencegah klien dobel, terutama klien Dalam Proses yang belum
    // punya nomor sertifikat. Klien lama yang nama dan LS-nya tidak diubah
    // tidak dicek, supaya data lama yang kebetulan kembar tetap bisa diperbarui.
    if (lembaga && values.name) {
      const nameKey = `${lembaga.id}|${normalizeKey(values.name)}`;
      const unchangedIdentity = current && current.lembagaId === lembaga.id && normalizeKey(current.name) === normalizeKey(values.name);
      if (!unchangedIdentity) {
        const owner = existing.nameOwner.get(nameKey);
        if (owner !== undefined && owner !== current?.id) {
          errors.push(`Nama klien: sudah ada di LS ini (ID ${owner}). Untuk memperbarui, pakai file hasil export dan mode Perbarui.`);
        } else if (firstRowByName.has(nameKey)) {
          errors.push(`Nama klien: sama dengan baris ${firstRowByName.get(nameKey)} di LS yang sama`);
        } else {
          firstRowByName.set(nameKey, rowNumber);
        }
      }
    }

    if (current && data) {
      const transition = checkStatusTransition({ from: current.status, to: data.status, expiresAt: data.expiresAt, today });
      if (transition) errors.push(`Status: ${transition}`);
    }

    if (errors.length > 0 || !data) {
      invalid.push({ rowNumber, values, errors });
    } else if (current) {
      const changes = changedFields(current, data);
      valid.push({ rowNumber, values, data, action: changes.length > 0 ? "update" : "unchanged", clientId: current.id, changes });
    } else {
      valid.push({ rowNumber, values, data, action: "create", changes: [] });
    }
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
