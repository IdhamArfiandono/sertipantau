// Daftar nomor halaman untuk navigasi tabel (Klien, Monitoring), sebagai fungsi murni.
// Selalu tampil: halaman pertama, terakhir, dan tetangga halaman aktif.
// Bagian yang dilewati diganti GAP ("…"). Jumlah item tetap maksimal 7 supaya
// posisi tombol tidak melompat-lompat saat berpindah halaman.

export const GAP = "gap";

const MAX_ITEMS = 7;

/**
 * @param {number} current halaman aktif (dijepit ke 1..total)
 * @param {number} totalPages
 * @returns {(number|"gap")[]} mis. [1, "gap", 9, 10, 11, "gap", 20]
 */
export function pageItems(current, totalPages) {
  const total = Math.max(1, Math.floor(totalPages) || 1);
  const page = Math.min(Math.max(1, Math.floor(current) || 1), total);
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

  if (total <= MAX_ITEMS) return range(1, total);
  // Dekat awal atau akhir: tampilkan 5 nomor berurutan, supaya celah tidak
  // pernah menyembunyikan hanya satu halaman.
  if (page <= 4) return [...range(1, 5), GAP, total];
  if (page >= total - 3) return [1, GAP, ...range(total - 4, total)];
  return [1, GAP, page - 1, page, page + 1, GAP, total];
}
