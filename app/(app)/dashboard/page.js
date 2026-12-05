// Dashboard: kartu jumlah per status, grafik sertifikat terbit per bulan,
// dan tabel per LS. Semua angka dihitung di database (count/groupBy) dan
// dibatasi clientScopeWhere, jadi akun lembaga hanya melihat LS miliknya.
// Pemberitahuan sertifikat akan kedaluwarsa (rule 5.7) dihitung saat halaman dibuka.
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { canApplySanction, clientScopeWhere } from "@/lib/auth/permissions";
import { expiringClientsWhere, groupExpiringClients } from "@/lib/clients/expiry";
import { statusRecommendationWhere } from "@/lib/clients/status";
import { notificationsWhere, stageLabel, toWarningView } from "@/lib/monitoring/warnings";
import { CLIENT_STATUSES, CLIENT_STATUS_LABELS, toQueryString } from "@/lib/clients/query";
import { formatDate } from "@/lib/format";
import { buildLembagaTable, countIssuedPerMonth, parseYear, summarizeStatusCounts, yearRange } from "@/lib/dashboard/stats";
import { recommendStatusChange } from "@/lib/rules/status";
import { todayKey } from "@/lib/today";
import prisma from "@/lib/prisma";
import Badge from "../Badge";
import ExpiryBadge from "../ExpiryBadge";
import StatusRecommendation from "../StatusRecommendation";
import WarningList from "../WarningList";
import { applyStatusRecommendation } from "../clients/actions";
import IssuedChart from "./IssuedChart";

export const metadata = { title: "Dashboard | SertiPantau" };

// Urutan kartu sesuai SPEC: Aktif / Beku / Cabut / Dalam Proses / Total.
const CARDS = [
  { status: "aktif", accent: "border-l-emerald-500" },
  { status: "beku", accent: "border-l-amber-500" },
  { status: "cabut", accent: "border-l-red-500" },
  { status: "proses", accent: "border-l-sky-500" },
];

const toCountRows = (rows) => rows.map((r) => ({ ...r, count: r._count._all }));

function ExpiryList({ title, description, clients, empty }) {
  return (
    <div className="flex min-w-0 flex-col">
      <h3 className="text-sm font-semibold text-stone-900">
        {title} <span className="font-normal text-stone-400">({clients.length})</span>
      </h3>
      <p className="mb-2 text-xs text-stone-500">{description}</p>
      {clients.length === 0 ? (
        <p className="text-sm text-stone-400">{empty}</p>
      ) : (
        <ul className="max-h-72 divide-y divide-stone-100 overflow-y-auto">
          {clients.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
              <div className="min-w-0">
                <Link href={`/clients/${c.id}`} className="block truncate font-medium text-stone-900 hover:underline">
                  {c.name}
                </Link>
                <p className="text-xs text-stone-500">
                  {c.lembaga.code} · berakhir {formatDate(c.expiresAt)}
                </p>
              </div>
              <span className="shrink-0 whitespace-nowrap">
                <ExpiryBadge expiry={c.expiry} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function DashboardPage({ searchParams }) {
  const user = await requireUser();
  const params = await searchParams;
  const scope = clientScopeWhere(user);
  const isLembaga = user.role === "lembaga";

  const today = todayKey();
  const [statusRows, lembagaStatusRows, lembagaList, issuedRange, expiringRows, recommendationRows, unreadWarnings] =
    await Promise.all([
    prisma.client.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
    prisma.client.groupBy({ by: ["lembagaId", "status"], where: scope, _count: { _all: true } }),
    prisma.lembaga.findMany({
      where: isLembaga ? { id: user.lembagaId } : {},
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    }),
    prisma.client.aggregate({ where: { ...scope, issuedAt: { not: null } }, _min: { issuedAt: true }, _max: { issuedAt: true } }),
    prisma.client.findMany({
      where: expiringClientsWhere(user, today),
      select: { id: true, name: true, status: true, expiresAt: true, lembaga: { select: { code: true } } },
      orderBy: { expiresAt: "asc" },
    }),
    prisma.client.findMany({
      where: statusRecommendationWhere(user, today),
      select: {
        id: true,
        name: true,
        status: true,
        expiresAt: true,
        frozenAt: true,
        lembaga: { select: { code: true } },
      },
    }),
    // Teguran belum dibaca: hanya untuk akun lembaga (halaman pertama setelah login).
    isLembaga
      ? prisma.warning.findMany({
          where: notificationsWhere(user, { unreadOnly: true }),
          orderBy: [{ issuedAt: "desc" }, { id: "desc" }],
          include: { client: { select: { id: true, name: true } }, issuedBy: { select: { username: true } } },
        })
      : [],
  ]);

  // Tahun grafik: dari ?year=, default tahun berjalan (atau tahun terakhir yang punya data).
  const years = yearRange(issuedRange._min.issuedAt, issuedRange._max.issuedAt);
  const currentYear = Number(today.slice(0, 4));
  const defaultYear = years.includes(currentYear) ? currentYear : (years.at(-1) ?? currentYear);
  const year = parseYear(params.year, years, defaultYear);

  // Filter tahun dilakukan di query; pengelompokan per bulan di lib/dashboard/stats.js.
  const issued = await prisma.client.findMany({
    where: {
      ...scope,
      issuedAt: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) },
    },
    select: { issuedAt: true },
  });

  const totals = summarizeStatusCounts(toCountRows(statusRows));
  const lembagaTable = buildLembagaTable(lembagaList, toCountRows(lembagaStatusRows));
  const monthly = countIssuedPerMonth(
    issued.map((c) => c.issuedAt),
    year,
  );
  const yearTotal = monthly.reduce((sum, m) => sum + m.count, 0);
  const expiring = groupExpiringClients(expiringRows, today);
  // Rule 5.8: query hanya mengambil kandidat, keputusan akhir tetap dari rule.
  const recommendations = recommendationRows
    .map((c) => ({ ...c, recommendation: recommendStatusChange(c, today) }))
    .filter((c) => c.recommendation)
    .sort((a, b) => b.recommendation.days - a.recommendation.days);
  const canApply = canApplySanction(user.role);

  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">Dashboard</h1>
        {isLembaga && lembagaList[0] && <p className="mt-1 text-sm text-stone-600">{lembagaList[0].name}</p>}
      </div>

      {isLembaga && unreadWarnings.length > 0 && (
        <section
          className="rounded-xl border border-orange-200 bg-orange-50 p-5"
          aria-labelledby="warning-heading"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 id="warning-heading" className="font-semibold text-orange-900">
              Teguran belum dibaca ({unreadWarnings.length})
            </h2>
            <Link href="/notifications" className="text-sm font-medium text-orange-900 hover:underline">
              Lihat semua pemberitahuan &rarr;
            </Link>
          </div>
          <div className="mt-2 rounded-lg bg-white px-4">
            <WarningList
              showClient
              warnings={unreadWarnings
                .slice(0, 5)
                .map((r) => ({ ...toWarningView(r), client: r.client, violationLabel: stageLabel(r.stage) }))}
            />
          </div>
        </section>
      )}

      {params.ditolak && (
        <p role="alert" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Anda tidak memiliki akses ke halaman tersebut.
        </p>
      )}

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5" aria-label="Jumlah klien per status">
        {CARDS.map(({ status, accent }) => (
          <Link
            key={status}
            href={`/clients${toQueryString({ status })}`}
            className={`rounded-xl border border-l-4 border-stone-200 bg-white p-4 hover:shadow-sm ${accent}`}
          >
            <p className="text-sm text-stone-500">{CLIENT_STATUS_LABELS[status]}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums text-stone-900">{totals[status]}</p>
          </Link>
        ))}
        <div className="col-span-2 rounded-xl border border-l-4 border-stone-200 border-l-stone-900 bg-white p-4 lg:col-span-1">
          <p className="text-sm text-stone-500">Total klien</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-stone-900">{totals.total}</p>
        </div>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-5" aria-labelledby="expiry-heading">
        <h2 id="expiry-heading" className="font-semibold text-stone-900">
          Pemberitahuan sertifikat kedaluwarsa
        </h2>
        <p className="mb-4 text-sm text-stone-500">Klien aktif, dihitung per {formatDate(today)}.</p>
        <div className="grid gap-6 md:grid-cols-2">
          <ExpiryList
            title="Segera Kedaluwarsa"
            description="Berakhir dalam 90 hari ke depan."
            clients={expiring.soon}
            empty="Tidak ada sertifikat yang berakhir dalam 90 hari."
          />
          <ExpiryList
            title="Kedaluwarsa"
            description="Sudah lewat, tetapi status klien masih aktif."
            clients={expiring.expired}
            empty="Tidak ada."
          />
        </div>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-5" aria-labelledby="recommendation-heading">
        <h2 id="recommendation-heading" className="font-semibold text-stone-900">
          Rekomendasi perubahan status{" "}
          <span className="font-normal text-stone-400">({recommendations.length})</span>
        </h2>
        <p className="mb-3 text-sm text-stone-500">
          Bekukan jika sertifikat kedaluwarsa lebih dari 30 hari; cabut jika sudah beku lebih dari 60 hari tanpa
          perbaikan.
        </p>
        {recommendations.length === 0 ? (
          <p className="text-sm text-stone-400">Tidak ada rekomendasi.</p>
        ) : (
          <ul className="max-h-80 divide-y divide-stone-100 overflow-y-auto">
            {recommendations.map((c) => {
              const r = c.recommendation;
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2 text-sm">
                  <div className="min-w-0">
                    <Link href={`/clients/${c.id}`} className="block truncate font-medium text-stone-900 hover:underline">
                      {c.name}
                    </Link>
                    <p className="text-xs text-stone-500">
                      {c.lembaga.code} ·{" "}
                      {r.to === "beku" ? `kedaluwarsa ${r.days} hari` : `beku ${r.days} hari`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <Badge tone={r.to === "beku" ? "kuning" : "merah"}>{r.to === "beku" ? "Bekukan" : "Cabut"}</Badge>
                    {canApply && (
                      <StatusRecommendation
                        compact
                        recommendation={r}
                        clientName={c.name}
                        action={applyStatusRecommendation.bind(null, c.id, r.to)}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-stone-900">Sertifikat terbit per bulan</h2>
            <p className="text-sm text-stone-500">
              {yearTotal} sertifikat terbit pada {year}
            </p>
          </div>
          {years.length > 0 && (
            <nav className="flex flex-wrap gap-1" aria-label="Pilih tahun">
              {years.map((y) => (
                <Link
                  key={y}
                  href={`/dashboard?year=${y}`}
                  aria-current={y === year ? "page" : undefined}
                  className={`rounded-md px-3 py-1 text-sm ${
                    y === year ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  {y}
                </Link>
              ))}
            </nav>
          )}
        </div>
        <IssuedChart data={monthly} year={year} />
      </section>

      <section className="rounded-xl border border-stone-200 bg-white">
        <div className="p-5 pb-3">
          <h2 className="font-semibold text-stone-900">Klien per Lembaga Sertifikasi</h2>
          <p className="text-sm text-stone-500">
            Klik nama LS untuk melihat semua kliennya, atau klik angka untuk langsung ke status tertentu.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
            <thead className="border-y border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-5 py-2 font-medium">Lembaga Sertifikasi</th>
                {CLIENT_STATUSES.map((s) => (
                  <th key={s} className="px-4 py-2 text-right font-medium">
                    {CLIENT_STATUS_LABELS[s]}
                  </th>
                ))}
                <th className="px-5 py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {lembagaTable.map((row) => (
                <tr key={row.id} className="hover:bg-stone-50">
                  <td className="px-5 py-2">
                    <Link
                      href={`/clients${toQueryString({ lembagaId: row.id })}`}
                      className="font-medium text-stone-900 hover:underline"
                    >
                      {row.name}
                    </Link>{" "}
                    <span className="text-stone-400">{row.code}</span>
                  </td>
                  {CLIENT_STATUSES.map((s) => (
                    <td key={s} className="px-4 py-2 text-right tabular-nums">
                      <Link
                        href={`/clients${toQueryString({ status: s, lembagaId: row.id })}`}
                        className="text-stone-700 hover:text-stone-900 hover:underline"
                      >
                        {row.counts[s]}
                      </Link>
                    </td>
                  ))}
                  <td className="px-5 py-2 text-right font-medium tabular-nums">
                    <Link
                      href={`/clients${toQueryString({ lembagaId: row.id })}`}
                      className="text-stone-900 hover:underline"
                    >
                      {row.counts.total}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
