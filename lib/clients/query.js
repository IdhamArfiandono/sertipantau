// Filter, search, dan pagination daftar klien sebagai fungsi murni.
// Halaman /clients hanya membaca searchParams lalu meneruskan hasilnya ke
// Prisma, jadi penyaringan terjadi di database, bukan di JavaScript.
import { clientScopeWhere } from "../auth/permissions.js";

export const PAGE_SIZE = 20;
const MAX_SEARCH_LENGTH = 100;

// Urutan tab di halaman daftar klien.
export const CLIENT_STATUSES = ["aktif", "proses", "beku", "cabut"];

export const CLIENT_STATUS_LABELS = Object.freeze({
  aktif: "Aktif",
  proses: "Dalam Proses",
  beku: "Beku",
  cabut: "Cabut",
});

export const BUSINESS_TYPES = ["perusahaan", "kelompok_tani"];

export const BUSINESS_TYPE_LABELS = Object.freeze({
  perusahaan: "Perusahaan",
  kelompok_tani: "Kelompok Tani",
});

const DEFAULT_STATUS = "aktif";

// ?q=a&q=b menghasilkan array; ambil nilai pertama saja.
function first(value) {
  return Array.isArray(value) ? value[0] : value;
}

function text(value) {
  const v = first(value);
  return typeof v === "string" ? v.trim() : "";
}

function positiveInt(value) {
  const v = text(value);
  return /^[1-9]\d*$/.test(v) ? Number(v) : null;
}

/**
 * Ubah searchParams (dari URL) menjadi filter yang sudah divalidasi.
 * Nilai yang tidak dikenal diabaikan, bukan diteruskan ke database.
 */
export function parseClientFilters(searchParams) {
  const params = searchParams ?? {};
  const status = text(params.status);
  const businessType = text(params.type);

  return {
    status: CLIENT_STATUSES.includes(status) ? status : DEFAULT_STATUS,
    q: text(params.q).slice(0, MAX_SEARCH_LENGTH),
    lembagaId: positiveInt(params.lembaga),
    province: text(params.province),
    businessType: BUSINESS_TYPES.includes(businessType) ? businessType : "",
    page: positiveInt(params.page) ?? 1,
  };
}

/**
 * Filter Prisma `where` untuk daftar klien.
 * Batasan role (clientScopeWhere) ditaruh PALING AKHIR, sehingga akun lembaga
 * tidak bisa menimpanya dengan ?lembaga=<LS lain>.
 * @param {{ withStatus?: boolean }} options withStatus=false dipakai untuk menghitung jumlah per tab
 */
export function buildClientWhere(filters, user, { withStatus = true } = {}) {
  const where = {};
  if (withStatus) where.status = filters.status;
  if (filters.q) where.name = { contains: filters.q, mode: "insensitive" };
  if (filters.lembagaId) where.lembagaId = filters.lembagaId;
  if (filters.province) where.province = filters.province;
  if (filters.businessType) where.businessType = filters.businessType;
  return { ...where, ...clientScopeWhere(user) };
}

/** Hitung skip/take. Halaman di luar jangkauan dipindah ke halaman terakhir. */
export function getPagination(page, total, pageSize = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  return { page: current, totalPages, skip: (current - 1) * pageSize, take: pageSize };
}

/** Susun kembali query string dari filter, untuk link tab dan pagination. */
export function toQueryString(filters, overrides = {}) {
  const f = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (f.status) params.set("status", f.status);
  if (f.q) params.set("q", f.q);
  if (f.lembagaId) params.set("lembaga", String(f.lembagaId));
  if (f.province) params.set("province", f.province);
  if (f.businessType) params.set("type", f.businessType);
  if (f.page && f.page > 1) params.set("page", String(f.page));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

const MAX_INT4 = 2_147_483_647; // batas kolom Int di PostgreSQL

/** Parameter [id] di URL -> integer positif, atau null jika tidak sah. */
export function parseClientId(value) {
  if (typeof value !== "string" || !/^[1-9]\d{0,9}$/.test(value)) return null;
  const id = Number(value);
  return id <= MAX_INT4 ? id : null;
}
