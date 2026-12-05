// Template impor klien (.xlsx). Dibuat saat diminta supaya daftar kode LS
// selalu sesuai database. Kolomnya dari IMPORT_COLUMNS, sumber yang sama
// dengan parser, jadi template dan pembaca tidak bisa berbeda.
import writeExcelFile from "write-excel-file/node";
import { requireApiUser } from "@/lib/auth/session";
import { IMPORT_COLUMNS, MAX_IMPORT_ROWS, templateHeaders } from "@/lib/clients/import";
import { BUSINESS_TYPE_LABELS, CLIENT_STATUS_LABELS } from "@/lib/clients/query";
import prisma from "@/lib/prisma";

const bold = (value) => ({ value, fontWeight: "bold" });

const EXAMPLE = {
  lembagaCode: "SNU",
  name: "Kelompok Tani Contoh Makmur",
  address: "Jl. Kebun Kopi No. 1, Contoh",
  contactPerson: "Nama Narahubung",
  businessType: "Kelompok Tani",
  scope: "Budidaya kopi arabika",
  province: "Jawa Barat",
  farmAreaHa: "25,5",
  productivityTonHa: "0,8",
  contractDate: "2026-01-15",
  audit1Date: "2026-02-10",
  audit2Date: "2026-03-05",
  correctiveDoneDate: "2026-03-20",
  certificateNumber: "SKL-SNU-2026-0999",
  issuedAt: "2026-04-01",
  expiresAt: "2031-03-31",
  certificateReportedAt: "2026-04-20",
  status: "Aktif",
};

export async function GET() {
  const { response } = await requireApiUser(["admin", "pengawas"]);
  if (response) return response;

  const lembagas = await prisma.lembaga.findMany({ select: { code: true, name: true }, orderBy: { code: "asc" } });

  const guide = [
    [bold("Petunjuk impor klien")],
    ["1. Isi sheet \"Klien\" (sheet pertama), satu klien per baris, mulai baris 2. Jangan ubah judul kolom."],
    [`2. Maksimal ${MAX_IMPORT_ROWS} baris dan 1 MB per file. Simpan sebagai .xlsx.`],
    ["3. Tanggal: ketik sebagai tanggal Excel, atau teks berformat YYYY-MM-DD (mis. 2026-04-01)."],
    ["4. Angka desimal boleh memakai koma atau titik, maksimal 2 angka di belakang koma."],
    ["5. Status \"Dalam Proses\": kosongkan nomor sertifikat, tanggal terbit, kedaluwarsa, dan lapor."],
    ["6. Status selain \"Dalam Proses\": nomor sertifikat, tanggal terbit, dan kedaluwarsa wajib diisi. Nomor sertifikat tidak boleh kembar."],
    ["7. Kolom tanggal kontrak, audit, perbaikan, dan lapor sertifikat boleh kosong."],
    [],
    [bold("Contoh baris (jangan disalin ke sheet Klien tanpa diubah)")],
    IMPORT_COLUMNS.map((c) => bold(c.header)),
    IMPORT_COLUMNS.map((c) => EXAMPLE[c.field]),
    [],
    [bold("Jenis usaha"), bold("Status")],
    ...Array.from({ length: Math.max(Object.keys(BUSINESS_TYPE_LABELS).length, Object.keys(CLIENT_STATUS_LABELS).length) }, (_, i) => [
      Object.values(BUSINESS_TYPE_LABELS)[i] ?? null,
      Object.values(CLIENT_STATUS_LABELS)[i] ?? null,
    ]),
    [],
    [bold("Kode LS"), bold("Nama Lembaga Sertifikasi")],
    ...lembagas.map((l) => [l.code, l.name]),
  ];

  const buffer = await writeExcelFile([
    {
      sheet: "Klien",
      data: [templateHeaders().map(bold)],
      columns: IMPORT_COLUMNS.map((c) => ({ width: Math.max(14, c.header.length + 2) })),
      stickyRowsCount: 1,
    },
    { sheet: "Petunjuk", data: guide, columns: [{ width: 28 }, { width: 34 }] },
  ]).toBuffer();

  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="template-impor-klien.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
