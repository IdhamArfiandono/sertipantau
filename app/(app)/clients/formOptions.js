// Data pendukung form klien (dipakai halaman tambah dan edit).
import "server-only";
import { toInputDate } from "@/lib/format";
import prisma from "@/lib/prisma";

export async function loadClientFormOptions() {
  const [lembagaOptions, provinceRows, scopeRows] = await Promise.all([
    prisma.lembaga.findMany({ select: { id: true, name: true, isActive: true }, orderBy: { name: "asc" } }),
    prisma.client.findMany({ distinct: ["province"], select: { province: true }, orderBy: { province: "asc" } }),
    prisma.client.findMany({ distinct: ["scope"], select: { scope: true }, orderBy: { scope: "asc" } }),
  ]);
  return {
    lembagaOptions,
    provinceOptions: provinceRows.map((r) => r.province),
    scopeOptions: scopeRows.map((r) => r.scope),
  };
}

/**
 * LS yang boleh dipilih di form: LS aktif, ditambah LS klien saat ini (edit klien
 * di LS yang sudah nonaktif tetap bisa disimpan tanpa memindahkannya).
 * Aturan yang sama ditegakkan di server (inactiveLembagaError).
 */
export function selectableLembagas(lembagaOptions, currentLembagaId = null) {
  return lembagaOptions
    .filter((l) => l.isActive || l.id === currentLembagaId)
    .map((l) => ({ id: l.id, name: l.isActive ? l.name : `${l.name} (tidak aktif)` }));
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
