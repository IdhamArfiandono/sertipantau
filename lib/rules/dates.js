// Helper tanggal untuk business rules.
// Semua tanggal diperlakukan sebagai "tanggal kalender" berbentuk string
// YYYY-MM-DD, tanpa jam dan tanpa zona waktu. Konversi dari Date memakai
// getter UTC karena Prisma mengembalikan kolom @db.Date sebagai UTC tengah
// malam. Dengan begitu hasilnya sama di laptop (WIB) maupun di Vercel (UTC).
// Tidak ada pemanggilan "waktu sekarang" di sini.

const DAY_MS = 24 * 60 * 60 * 1000;
const KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

/** Ubah Date atau string tanggal menjadi "YYYY-MM-DD". null/undefined -> null. */
export function toDateKey(value) {
  if (value === null || value === undefined) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error("Tanggal tidak valid");
    return value.toISOString().slice(0, 10);
  }

  if (typeof value === "string") {
    const match = KEY_PATTERN.exec(value);
    if (!match) throw new Error(`Tanggal tidak valid: ${value}`);
    return `${match[1]}-${match[2]}-${match[3]}`;
  }

  throw new Error(`Tipe tanggal tidak didukung: ${typeof value}`);
}

function keyToUtcMs(key) {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function utcMsToKey(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Tambah (atau kurangi) sejumlah hari. */
export function addDays(date, days) {
  return utcMsToKey(keyToUtcMs(toDateKey(date)) + days * DAY_MS);
}

/** Selisih hari: to - from. Positif jika `to` lebih akhir. */
export function diffInDays(from, to) {
  return Math.round((keyToUtcMs(toDateKey(to)) - keyToUtcMs(toDateKey(from))) / DAY_MS);
}

/**
 * Tambah sejumlah bulan. Jika tanggalnya tidak ada di bulan tujuan
 * (mis. 31 -> Februari), dipotong ke hari terakhir bulan itu.
 */
export function addMonths(date, months) {
  const [y, m, d] = toDateKey(date).split("-").map(Number);
  const targetMonthIndex = m - 1 + months;
  const lastDayOfTarget = new Date(Date.UTC(y, targetMonthIndex + 1, 0)).getUTCDate();
  return utcMsToKey(Date.UTC(y, targetMonthIndex, Math.min(d, lastDayOfTarget)));
}

/** Tanggal 1 bulan berikutnya. */
export function firstDayOfNextMonth(date) {
  const [y, m] = toDateKey(date).split("-").map(Number);
  return utcMsToKey(Date.UTC(y, m, 1));
}

/** 0 = Minggu ... 6 = Sabtu. */
export function dayOfWeek(date) {
  return new Date(keyToUtcMs(toDateKey(date))).getUTCDay();
}

/** Ubah daftar libur (array/Set berisi Date atau string) menjadi Set "YYYY-MM-DD". */
export function toHolidaySet(holidays) {
  const set = new Set();
  for (const h of holidays ?? []) set.add(toDateKey(h));
  return set;
}
