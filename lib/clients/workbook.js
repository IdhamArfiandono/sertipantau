// Isi file Excel klien (export dan template impor) sebagai fungsi murni.
// Hasilnya struktur data untuk write-excel-file; Route Handler yang menulis filenya.
// Template = workbook tanpa klien, jadi export, template, dan pembaca impor
// selalu memakai kolom yang sama (IMPORT_COLUMNS).
import { IMPORT_COLUMNS, MAX_IMPORT_ROWS } from "./import.js";
import { BUSINESS_TYPE_LABELS, CLIENT_STATUS_LABELS } from "./query.js";

const DATE_FORMAT = "yyyy-mm-dd";
const bold = (value) => ({ value, fontWeight: "bold" });

/** Satu klien (bentuk hasil Prisma, dengan `lembaga.code`) -> sel-sel satu baris, urut IMPORT_COLUMNS. */
export function clientToCells(client) {
  return IMPORT_COLUMNS.map(({ field, kind }) => {
    if (field === "lembagaCode") return client.lembaga.code;
    const value = client[field];
    if (value === null || value === undefined) return null;
    switch (kind) {
      case "date":
        return { value, type: Date, format: DATE_FORMAT };
      case "number":
        // Decimal Prisma -> number. Nilainya maks 2 desimal, jadi aman sebagai number.
        return Number(value.toString());
      case "businessType":
        return BUSINESS_TYPE_LABELS[value] ?? value;
      case "status":
        return CLIENT_STATUS_LABELS[value] ?? value;
      default:
        return value;
    }
  });
}

function guideSheet(lembagas) {
  const activeLembagas = lembagas.filter((l) => l.isActive);
  const businessTypes = Object.values(BUSINESS_TYPE_LABELS);
  const statuses = Object.values(CLIENT_STATUS_LABELS);

  return [
    [bold("Petunjuk impor klien")],
    ['1. Isi sheet "Klien" (sheet pertama), satu klien per baris, mulai baris 2. Jangan ubah judul kolom.'],
    ["2. Kolom ID: biarkan kosong untuk klien baru. ID terisi hanya di file hasil export; jangan diubah."],
    ["3. Impor mode Tambah: semua baris menjadi klien baru (ID harus kosong)."],
    ["   Impor mode Perbarui: baris ber-ID memperbarui klien itu, baris tanpa ID menjadi klien baru."],
    ["   Klien yang tidak ada di file tidak dihapus. Klien yang sudah tidak ada: ubah Status menjadi Cabut."],
    [`4. Maksimal ${MAX_IMPORT_ROWS} baris dan 1 MB per file. Simpan sebagai .xlsx.`],
    ["5. Tanggal: ketik sebagai tanggal Excel, atau teks berformat YYYY-MM-DD (mis. 2026-04-01)."],
    ["6. Angka desimal boleh memakai koma atau titik, maksimal 2 angka di belakang koma."],
    ['7. Status "Dalam Proses": kosongkan nomor sertifikat, tanggal terbit, kedaluwarsa, dan lapor.'],
    ['8. Status selain "Dalam Proses": nomor sertifikat, tanggal terbit, dan kedaluwarsa wajib diisi.'],
    ["9. Nomor sertifikat, dan nama klien dalam satu LS, tidak boleh kembar."],
    [],
    [bold("Jenis usaha"), bold("Status")],
    ...Array.from({ length: Math.max(businessTypes.length, statuses.length) }, (_, i) => [businessTypes[i] ?? null, statuses[i] ?? null]),
    [],
    [bold("Kode LS"), bold("Nama Lembaga Sertifikasi (aktif)")],
    ...activeLembagas.map((l) => [l.code, l.name]),
  ];
}

/**
 * @param {{ clients: object[], lembagas: { code: string, name: string, isActive: boolean }[] }} args
 * @returns {object[]} sheet untuk writeExcelFile([...])
 */
export function buildClientWorkbook({ clients, lembagas }) {
  return [
    {
      sheet: "Klien",
      data: [IMPORT_COLUMNS.map((c) => bold(c.header)), ...clients.map(clientToCells)],
      columns: IMPORT_COLUMNS.map((c) => ({ width: c.field === "name" || c.field === "address" ? 32 : Math.max(12, c.header.length + 2) })),
      stickyRowsCount: 1,
    },
    { sheet: "Petunjuk", data: guideSheet(lembagas), columns: [{ width: 28 }, { width: 36 }] },
  ];
}

export function exportFileName(status, today) {
  return `klien-${status}-${today}.xlsx`;
}
