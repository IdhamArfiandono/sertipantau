// Pengolahan angka dashboard sebagai fungsi murni. Halaman dashboard
// mengambil hasil count/groupBy dari Prisma, lalu merapikannya di sini.
import { CLIENT_STATUSES } from "../clients/query.js";

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function emptyCounts() {
  return { ...Object.fromEntries(CLIENT_STATUSES.map((s) => [s, 0])), total: 0 };
}

/**
 * @param {{ status: string, count: number }[]} rows hasil groupBy per status
 * @returns {{ aktif: number, proses: number, beku: number, cabut: number, total: number }}
 */
export function summarizeStatusCounts(rows) {
  const counts = emptyCounts();
  for (const { status, count } of rows) {
    if (status in counts) {
      counts[status] += count;
      counts.total += count;
    }
  }
  return counts;
}

/**
 * Tabel per LS. Setiap LS di `lembagaList` muncul, walaupun belum punya klien.
 * @param {{ id: number, name: string, code: string }[]} lembagaList
 * @param {{ lembagaId: number, status: string, count: number }[]} rows hasil groupBy per LS dan status
 */
export function buildLembagaTable(lembagaList, rows) {
  const rowsByLembaga = new Map();
  for (const row of rows) {
    if (!rowsByLembaga.has(row.lembagaId)) rowsByLembaga.set(row.lembagaId, []);
    rowsByLembaga.get(row.lembagaId).push(row);
  }
  return lembagaList.map(({ id, name, code }) => ({
    id,
    name,
    code,
    counts: summarizeStatusCounts(rowsByLembaga.get(id) ?? []),
  }));
}

/**
 * Jumlah sertifikat terbit per bulan di satu tahun.
 * Tanggal dibaca dalam UTC (kolom @db.Date disimpan sebagai UTC tengah malam).
 * @param {(Date|null)[]} issuedDates
 * @returns {{ month: number, label: string, count: number }[]} selalu 12 elemen
 */
export function countIssuedPerMonth(issuedDates, year) {
  const result = MONTH_LABELS.map((label, index) => ({ month: index + 1, label, count: 0 }));
  for (const date of issuedDates) {
    if (date && date.getUTCFullYear() === year) result[date.getUTCMonth()].count += 1;
  }
  return result;
}

/** Daftar tahun dari tanggal terlama sampai terbaru. */
export function yearRange(minDate, maxDate) {
  if (!minDate || !maxDate) return [];
  const years = [];
  for (let y = minDate.getUTCFullYear(); y <= maxDate.getUTCFullYear(); y += 1) years.push(y);
  return years;
}

/** Tahun dari URL (?year=2025). Hanya tahun yang ada di `years` yang diterima. */
export function parseYear(value, years, fallback) {
  const v = Array.isArray(value) ? value[0] : value;
  if (typeof v !== "string" || !/^\d{4}$/.test(v)) return fallback;
  const year = Number(v);
  return years.includes(year) ? year : fallback;
}
