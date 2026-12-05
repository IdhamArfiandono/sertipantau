// Daftar klien: tab status, search, filter, dan pagination.
// Semua penyaringan dilakukan di query Prisma (where/skip/take), bukan di JavaScript.
// Form filter memakai <Form> dari next/form: hasilnya tetap GET (filter tersimpan
// di URL dan bisa dibagikan), tapi pindah halamannya tanpa reload penuh.
import Form from "next/form";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { canEditClient, canTransferClients, clientScopeWhere } from "@/lib/auth/permissions";
import {
  BUSINESS_TYPES,
  BUSINESS_TYPE_LABELS,
  CLIENT_STATUSES,
  CLIENT_STATUS_LABELS,
  buildClientWhere,
  getPagination,
  parseClientFilters,
  toQueryString,
} from "@/lib/clients/query";
import { formatDate } from "@/lib/format";
import { getClientExpiry } from "@/lib/rules/expiry";
import { todayKey } from "@/lib/today";
import prisma from "@/lib/prisma";
import ExpiryBadge from "../ExpiryBadge";
import PendingButton from "../PendingButton";

export const metadata = { title: "Klien | SertiPantau" };

export default async function ClientsPage({ searchParams }) {
  const user = await requireUser();
  const params = await searchParams;
  const filters = parseClientFilters(params);
  const scope = clientScopeWhere(user);
  const isLembaga = user.role === "lembaga";

  const where = buildClientWhere(filters, user);

  const [total, statusCounts, lembagaOptions, provinceRows] = await Promise.all([
    prisma.client.count({ where }),
    // Jumlah per tab memakai filter yang sama, tanpa filter status.
    prisma.client.groupBy({
      by: ["status"],
      where: buildClientWhere(filters, user, { withStatus: false }),
      _count: { _all: true },
    }),
    prisma.lembaga.findMany({
      where: isLembaga ? { id: user.lembagaId } : {},
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.client.findMany({
      where: scope,
      distinct: ["province"],
      select: { province: true },
      orderBy: { province: "asc" },
    }),
  ]);

  const { page, totalPages, skip, take } = getPagination(filters.page, total);
  const clients = await prisma.client.findMany({
    where,
    skip,
    take,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      status: true,
      businessType: true,
      province: true,
      certificateNumber: true,
      issuedAt: true,
      expiresAt: true,
      lembaga: { select: { code: true, name: true } },
    },
  });

  const countByStatus = Object.fromEntries(statusCounts.map((row) => [row.status, row._count._all]));
  const current = { ...filters, page };
  const today = todayKey();
  const { dihapus } = params;

  return (
    <main className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-stone-900">Daftar Klien</h1>
        <div className="flex gap-2">
          {canTransferClients(user.role) && (
            <>
              {/* Export mengikuti tab dan filter yang sedang aktif (tanpa halaman). */}
              <a
                href={`/clients/export${toQueryString(filters, { page: 1 })}`}
                download
                className="rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50"
              >
                Export Excel
              </a>
              <Link
                href="/clients/import"
                className="rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50"
              >
                Impor Excel
              </Link>
            </>
          )}
          {canEditClient(user.role) && (
            <Link
              href="/clients/new"
              className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700"
            >
              Tambah Klien
            </Link>
          )}
        </div>
      </div>

      {dihapus && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Klien berhasil dihapus.
        </p>
      )}

      <nav className="flex gap-1 border-b border-stone-200" aria-label="Status klien">
        {CLIENT_STATUSES.map((status) => {
          const active = status === filters.status;
          return (
            <Link
              key={status}
              href={`/clients${toQueryString(current, { status, page: 1 })}`}
              aria-current={active ? "page" : undefined}
              className={`-mb-px border-b-2 px-4 py-2 text-sm ${
                active
                  ? "border-stone-900 font-medium text-stone-900"
                  : "border-transparent text-stone-500 hover:text-stone-800"
              }`}
            >
              {CLIENT_STATUS_LABELS[status]}{" "}
              <span className="text-stone-400">({countByStatus[status] ?? 0})</span>
            </Link>
          );
        })}
      </nav>

      <Form action="/clients" className="flex flex-wrap items-end gap-3 text-sm">
        <input type="hidden" name="status" value={filters.status} />
        <label className="flex flex-col gap-1">
          <span className="text-stone-600">Cari nama</span>
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            placeholder="Nama klien"
            className="w-56 rounded-md border border-stone-300 px-3 py-1.5"
          />
        </label>
        {!isLembaga && (
          <label className="flex flex-col gap-1">
            <span className="text-stone-600">Lembaga Sertifikasi</span>
            <select
              name="lembaga"
              defaultValue={filters.lembagaId ?? ""}
              className="rounded-md border border-stone-300 px-3 py-1.5"
            >
              <option value="">Semua LS</option>
              {lembagaOptions.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1">
          <span className="text-stone-600">Provinsi</span>
          <select
            name="province"
            defaultValue={filters.province}
            className="rounded-md border border-stone-300 px-3 py-1.5"
          >
            <option value="">Semua provinsi</option>
            {provinceRows.map(({ province }) => (
              <option key={province} value={province}>
                {province}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-stone-600">Jenis usaha</span>
          <select
            name="type"
            defaultValue={filters.businessType}
            className="rounded-md border border-stone-300 px-3 py-1.5"
          >
            <option value="">Semua jenis</option>
            {BUSINESS_TYPES.map((type) => (
              <option key={type} value={type}>
                {BUSINESS_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </label>
        <PendingButton
          pendingText="Memuat..."
          className="rounded-md border border-stone-300 bg-white px-4 py-1.5 font-medium text-stone-800 hover:bg-stone-100"
        >
          Terapkan
        </PendingButton>
        <Link
          href={`/clients${toQueryString({ status: filters.status })}`}
          className="px-2 py-1.5 text-stone-500 hover:text-stone-800"
        >
          Reset
        </Link>
      </Form>

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="w-full text-left text-sm [&_td:not(:first-child)]:whitespace-nowrap [&_th]:whitespace-nowrap">
          <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
            <tr>
              <th className="px-4 py-2 font-medium">Nama klien</th>
              <th className="px-4 py-2 font-medium">LS</th>
              <th className="px-4 py-2 font-medium">Jenis usaha</th>
              <th className="px-4 py-2 font-medium">Provinsi</th>
              <th className="px-4 py-2 font-medium">No. sertifikat</th>
              <th className="px-4 py-2 font-medium">Terbit</th>
              <th className="px-4 py-2 font-medium">Kedaluwarsa</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {clients.map((c) => (
              <tr key={c.id} className="hover:bg-stone-50">
                <td className="px-4 py-2">
                  <Link href={`/clients/${c.id}`} className="font-medium text-stone-900 hover:underline">
                    {c.name}
                  </Link>
                </td>
                <td className="px-4 py-2 text-stone-600" title={c.lembaga.name}>
                  {c.lembaga.code}
                </td>
                <td className="px-4 py-2 text-stone-600">{BUSINESS_TYPE_LABELS[c.businessType]}</td>
                <td className="px-4 py-2 text-stone-600">{c.province}</td>
                <td className="px-4 py-2 font-mono text-xs text-stone-600">{c.certificateNumber ?? "-"}</td>
                <td className="px-4 py-2 text-stone-600">{formatDate(c.issuedAt)}</td>
                <td className="px-4 py-2 text-stone-600">
                  <span className="flex items-center gap-2">
                    {formatDate(c.expiresAt)}
                    <ExpiryBadge expiry={getClientExpiry(c, today)} />
                  </span>
                </td>
              </tr>
            ))}
            {clients.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-stone-500">
                  Tidak ada klien yang cocok dengan filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-stone-600">
        <span>
          {total} klien · halaman {page} dari {totalPages}
        </span>
        <div className="flex gap-2">
          {page > 1 && (
            <Link
              href={`/clients${toQueryString(current, { page: page - 1 })}`}
              className="rounded-md border border-stone-300 bg-white px-3 py-1.5 hover:bg-stone-100"
            >
              Sebelumnya
            </Link>
          )}
          {page < totalPages && (
            <Link
              href={`/clients${toQueryString(current, { page: page + 1 })}`}
              className="rounded-md border border-stone-300 bg-white px-3 py-1.5 hover:bg-stone-100"
            >
              Berikutnya
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
