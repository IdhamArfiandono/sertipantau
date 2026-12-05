// Validasi isian form tambah/edit klien sebagai fungsi murni.
// Dipanggil di Server Action; jangan mengandalkan validasi di browser saja,
// karena Server Action bisa dipanggil langsung lewat POST.
import { BUSINESS_TYPES, CLIENT_STATUSES } from "./query.js";

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const TEXT_FIELDS = {
  name: { label: "Nama klien", max: 200 },
  address: { label: "Alamat", max: 300 },
  contactPerson: { label: "Narahubung", max: 120 },
  scope: { label: "Ruang lingkup", max: 200 },
  province: { label: "Provinsi", max: 100 },
};

const DATE_FIELDS = [
  "contractDate",
  "audit1Date",
  "audit2Date",
  "correctiveDoneDate",
  "issuedAt",
  "expiresAt",
  "certificateReportedAt",
];

function str(value) {
  return typeof value === "string" ? value.trim() : "";
}

/** "YYYY-MM-DD" -> Date UTC tengah malam (sesuai kolom @db.Date), atau undefined jika tidak sah. */
function parseDate(value) {
  const match = DATE_PATTERN.exec(value);
  if (!match) return undefined;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  // Tolak tanggal yang "meluber", mis. 2025-02-30 menjadi 2 Maret.
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return undefined;
  return date;
}

/**
 * Angka desimal dengan batas jumlah digit (mengikuti @db.Decimal di schema).
 * Koma diterima sebagai pemisah desimal ("120,5").
 */
function parseDecimal(value, { min, minExclusive, max, decimals }) {
  const normalized = value.replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return { error: "Harus berupa angka" };
  const fraction = normalized.split(".")[1] ?? "";
  if (fraction.length > decimals) return { error: `Maksimal ${decimals} angka di belakang koma` };
  const number = Number(normalized);
  if (minExclusive && number <= min) return { error: `Harus lebih dari ${min}` };
  if (number < min) return { error: `Minimal ${min}` };
  if (number > max) return { error: `Maksimal ${max}` };
  return { value: number };
}

/**
 * @param {Record<string, unknown>} input isian form (string), mis. Object.fromEntries(formData)
 * @returns {{ data: object|null, errors: Record<string, string> }} data null jika ada error
 */
export function validateClientInput(input) {
  const raw = input ?? {};
  const errors = {};
  const data = {};

  const lembagaText = str(raw.lembagaId);
  if (/^[1-9]\d*$/.test(lembagaText)) data.lembagaId = Number(lembagaText);
  else errors.lembagaId = "Pilih Lembaga Sertifikasi";

  for (const [field, { label, max }] of Object.entries(TEXT_FIELDS)) {
    const value = str(raw[field]);
    if (!value) errors[field] = `${label} wajib diisi`;
    else if (value.length > max) errors[field] = `${label} maksimal ${max} karakter`;
    else data[field] = value;
  }

  const businessType = str(raw.businessType);
  if (BUSINESS_TYPES.includes(businessType)) data.businessType = businessType;
  else errors.businessType = "Pilih jenis usaha";

  const status = str(raw.status);
  if (CLIENT_STATUSES.includes(status)) data.status = status;
  else errors.status = "Pilih status";

  const numbers = {
    farmAreaHa: { label: "Luas kebun", min: 0, minExclusive: true, max: 99_999_999.99, decimals: 2 },
    productivityTonHa: { label: "Produktivitas", min: 0, max: 9_999.99, decimals: 2 },
  };
  for (const [field, rule] of Object.entries(numbers)) {
    const value = str(raw[field]);
    if (!value) {
      errors[field] = `${rule.label} wajib diisi`;
      continue;
    }
    const result = parseDecimal(value, rule);
    if (result.error) errors[field] = result.error;
    else data[field] = result.value;
  }

  for (const field of DATE_FIELDS) {
    const value = str(raw[field]);
    if (!value) {
      data[field] = null;
      continue;
    }
    const date = parseDate(value);
    if (date) data[field] = date;
    else errors[field] = "Tanggal tidak valid";
  }

  const certificateNumber = str(raw.certificateNumber);
  if (certificateNumber.length > 100) errors.certificateNumber = "Nomor sertifikat maksimal 100 karakter";
  data.certificateNumber = certificateNumber || null;

  // Aturan sertifikat bergantung pada status (SPEC bagian 4).
  if (data.status === "proses") {
    if (data.certificateNumber || data.issuedAt || data.expiresAt || data.certificateReportedAt) {
      errors.status = "Klien dalam proses belum boleh memiliki data sertifikat. Kosongkan data sertifikat atau ubah status.";
    }
  } else if (data.status) {
    if (!data.certificateNumber && !errors.certificateNumber) errors.certificateNumber = "Nomor sertifikat wajib diisi";
    if (!data.issuedAt && !errors.issuedAt) errors.issuedAt = "Tanggal terbit wajib diisi";
    if (!data.expiresAt && !errors.expiresAt) errors.expiresAt = "Tanggal kedaluwarsa wajib diisi";
  }

  if (data.issuedAt && data.expiresAt && data.expiresAt <= data.issuedAt) {
    errors.expiresAt = "Tanggal kedaluwarsa harus setelah tanggal terbit";
  }
  if (data.issuedAt && data.certificateReportedAt && data.certificateReportedAt < data.issuedAt) {
    errors.certificateReportedAt = "Tanggal lapor tidak boleh sebelum tanggal terbit";
  }

  return Object.keys(errors).length > 0 ? { data: null, errors } : { data, errors };
}

/**
 * LS nonaktif (mis. akreditasi dicabut) tidak boleh menerima klien baru atau
 * klien pindahan. Klien yang memang sudah di LS itu tetap boleh diperbarui.
 * @param {{ lembaga: { id: number, isActive: boolean }, currentLembagaId: number|null }} args
 *   currentLembagaId = LS klien saat ini (null untuk klien baru)
 * @returns {string|null} pesan error, atau null jika boleh
 */
export function inactiveLembagaError({ lembaga, currentLembagaId }) {
  if (lembaga.isActive || lembaga.id === currentLembagaId) return null;
  return "LS tidak aktif, tidak bisa menerima klien baru atau klien pindahan.";
}
