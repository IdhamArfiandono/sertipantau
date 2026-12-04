// Satu-satunya tempat aplikasi membaca "hari ini". Hasilnya dioper sebagai
// parameter ke business rules di lib/rules (yang tidak boleh memanggil new Date()).
// Memakai tanggal di Jakarta (WIB), karena pengguna dan tenggatnya di Indonesia,
// sedangkan server Vercel berjalan dalam UTC.
const TIME_ZONE = "Asia/Jakarta";

const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Tanggal hari ini di Jakarta sebagai "YYYY-MM-DD". `now` bisa dioper untuk test. */
export function todayKey(now = new Date()) {
  return formatter.format(now);
}
