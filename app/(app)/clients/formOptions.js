// Data pendukung form klien (dipakai halaman tambah dan edit).
import "server-only";
import { toInputDate } from "@/lib/format";
import prisma from "@/lib/prisma";

export async function loadClientFormOptions() {
  const [lembagaOptions, provinceRows, scopeRows] = await Promise.all([
    prisma.lembaga.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.client.findMany({ distinct: ["province"], select: { province: true }, orderBy: { province: "asc" } }),
    prisma.client.findMany({ distinct: ["scope"], select: { scope: true }, orderBy: { scope: "asc" } }),
  ]);
  return {
    lembagaOptions,
    provinceOptions: provinceRows.map((r) => r.province),
    scopeOptions: scopeRows.map((r) => r.scope),
  };
}

export const EMPTY_CLIENT_VALUES = { status: "proses" };

/**
 * Data klien dari database -> nilai form (semua string).
 * Decimal dan Date tidak bisa dikirim apa adanya ke Client Component.
 */
export function clientToFormValues(client) {
  return {
    lembagaId: String(client.lembagaId),
    name: client.name,
    address: client.address,
    contactPerson: client.contactPerson,
    businessType: client.businessType,
    scope: client.scope,
    province: client.province,
    farmAreaHa: client.farmAreaHa.toString(),
    productivityTonHa: client.productivityTonHa.toString(),
    contractDate: toInputDate(client.contractDate),
    audit1Date: toInputDate(client.audit1Date),
    audit2Date: toInputDate(client.audit2Date),
    correctiveDoneDate: toInputDate(client.correctiveDoneDate),
    certificateNumber: client.certificateNumber ?? "",
    issuedAt: toInputDate(client.issuedAt),
    expiresAt: toInputDate(client.expiresAt),
    certificateReportedAt: toInputDate(client.certificateReportedAt),
    status: client.status,
  };
}
