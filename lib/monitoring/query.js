// Filter halaman Monitoring sebagai fungsi murni.
//
// Catatan penting: LS dan jenis usaha disaring di query Prisma (buildMonitoringWhere).
// Jenis pelanggaran dan status tindak lanjut TIDAK bisa disaring di database,
// karena pelanggaran tidak disimpan: dihitung saat halaman dibuka dari rule 5.2
// dan 5.5 (SPEC bagian 4). Keduanya disaring di JavaScript setelah dihitung
// (filterViolations), begitu juga pagination. Jumlah klien bersertifikat kecil
// (ratusan), jadi ini masih ringan untuk satu request serverless.
import { clientScopeWhere } from "../auth/permissions.js";
import { BUSINESS_TYPES } from "../clients/query.js";
import { FOLLOW_UP } from "./resolution.js";
import { VIOLATION_KIND } from "./violations.js";

const KINDS = Object.values(VIOLATION_KIND);
const FOLLOW_UPS = Object.values(FOLLOW_UP);

function first(value) {
  return Array.isArray(value) ? value[0] : value;
}

function text(value) {
  const v = first(value);
  return typeof v === "string" ? v.trim() : "";
}

function positiveInt(value) {
  const v = text(value);
  return /^[1-9]\d{0,9}$/.test(v) ? Number(v) : null;
}

function oneOf(value, allowed) {
  const v = text(value);
  return allowed.includes(v) ? v : "";
}

/** searchParams -> filter yang sudah divalidasi. Nilai tidak dikenal diabaikan. */
export function parseMonitoringFilters(searchParams) {
  const params = searchParams ?? {};
  return {
    kind: oneOf(params.violation, KINDS),
    followUp: oneOf(params.followup, FOLLOW_UPS),
    lembagaId: positiveInt(params.lembaga),
    businessType: oneOf(params.type, BUSINESS_TYPES),
    page: positiveInt(params.page) ?? 1,
  };
}

/**
 * Filter Prisma `where`: klien yang sudah terbit sertifikat.
 * Scope role ditaruh paling akhir supaya tidak bisa ditimpa filter dari URL.
 */
export function buildMonitoringWhere(filters, user) {
  const where = { issuedAt: { not: null } };
  if (filters.lembagaId) where.lembagaId = filters.lembagaId;
  if (filters.businessType) where.businessType = filters.businessType;
  return { ...where, ...clientScopeWhere(user) };
}

/** Saring hasil buildViolations berdasarkan jenis pelanggaran dan status tindak lanjut. */
export function filterViolations(rows, { kind, followUp }) {
  return rows.filter((r) => (!kind || r.kind === kind) && (!followUp || r.followUp === followUp));
}

/** Jumlah per status tindak lanjut, untuk angka di tab. */
export function countByFollowUp(rows) {
  const counts = { semua: rows.length };
  for (const f of FOLLOW_UPS) counts[f] = 0;
  for (const r of rows) counts[r.followUp] += 1;
  return counts;
}

/** Susun query string dari filter, untuk link tab dan pagination. */
export function monitoringQueryString(filters, overrides = {}) {
  const f = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (f.kind) params.set("violation", f.kind);
  if (f.followUp) params.set("followup", f.followUp);
  if (f.lembagaId) params.set("lembaga", String(f.lembagaId));
  if (f.businessType) params.set("type", f.businessType);
  if (f.page && f.page > 1) params.set("page", String(f.page));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}
