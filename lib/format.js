// Format tampilan (Bahasa Indonesia). Tanggal dibaca dalam UTC karena kolom
// @db.Date disimpan sebagai UTC tengah malam; tanpa itu tanggal bisa bergeser.
const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const numberFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

/** Date atau "YYYY-MM-DD" -> "4 Des 2026". Kosong -> "-". */
export function formatDate(value) {
  if (!value) return "-";
  const date = value instanceof Date ? value : new Date(`${value}T00:00:00Z`);
  return dateFormatter.format(date);
}

/** Angka (termasuk Prisma Decimal) -> "1.234,5". */
export function formatNumber(value) {
  if (value === null || value === undefined) return "-";
  return numberFormatter.format(Number(value));
}

/** Date -> "YYYY-MM-DD" untuk <input type="date">. */
export function toInputDate(value) {
  return value ? value.toISOString().slice(0, 10) : "";
}
