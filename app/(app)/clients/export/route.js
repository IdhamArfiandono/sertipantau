// Export daftar klien ke Excel, mengikuti filter yang sedang aktif di daftar klien
// (status, cari nama, LS, provinsi, jenis usaha). Format kolomnya sama dengan
// template impor, jadi file ini bisa diedit lalu diimpor balik dengan mode Perbarui.
// Semua role boleh; akun lembaga hanya mendapat klien LS-nya (buildClientWhere).
import writeExcelFile from "write-excel-file/node";
import { requireApiUser } from "@/lib/auth/session";
import { buildClientWhere, parseClientFilters } from "@/lib/clients/query";
import { buildClientWorkbook, exportFileName } from "@/lib/clients/workbook";
import { todayKey } from "@/lib/today";
import prisma from "@/lib/prisma";

// Pengaman ukuran respons; data demo jauh di bawah ini.
const MAX_EXPORT_ROWS = 5000;

export async function GET(request) {
  const { user, response } = await requireApiUser();
  if (response) return response;

  const filters = parseClientFilters(Object.fromEntries(request.nextUrl.searchParams));
  const [clients, lembagas] = await Promise.all([
    prisma.client.findMany({
      where: buildClientWhere(filters, user),
      include: { lembaga: { select: { code: true } } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: MAX_EXPORT_ROWS,
    }),
    // Daftar LS di sheet Petunjuk juga dibatasi: akun lembaga hanya melihat LS-nya.
    prisma.lembaga.findMany({
      where: user.role === "lembaga" ? { id: user.lembagaId } : {},
      select: { code: true, name: true, isActive: true },
      orderBy: { code: "asc" },
    }),
  ]);

  const buffer = await writeExcelFile(buildClientWorkbook({ clients, lembagas })).toBuffer();
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${exportFileName(filters.status, todayKey())}"`,
      "Cache-Control": "no-store",
    },
  });
}
