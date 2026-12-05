// Template impor klien (.xlsx) = workbook export tanpa klien.
// Dibuat saat diminta supaya daftar kode LS selalu sesuai database.
import writeExcelFile from "write-excel-file/node";
import { requireApiUser } from "@/lib/auth/session";
import { buildClientWorkbook } from "@/lib/clients/workbook";
import prisma from "@/lib/prisma";

export async function GET() {
  const { response } = await requireApiUser(["admin", "pengawas"]);
  if (response) return response;

  const lembagas = await prisma.lembaga.findMany({ select: { code: true, name: true, isActive: true }, orderBy: { code: "asc" } });
  const buffer = await writeExcelFile(buildClientWorkbook({ clients: [], lembagas })).toBuffer();

  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="template-impor-klien.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
