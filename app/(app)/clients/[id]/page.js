// Detail klien: data, tenggat pelaporan sertifikat, dan jadwal penilikan.
// Tenggat, status, dan pelanggaran dihitung saat halaman dibuka (lib/clients/compliance.js),
// tidak dibaca dari kolom status di database.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import {
  ROLES,
  canApplySanction,
  canDeleteClient,
  canEditClient,
  canSubmitResolution,
  clientScopeWhere,
} from "@/lib/auth/permissions";
import { buildClientCompliance } from "@/lib/clients/compliance";
import { BUSINESS_TYPE_LABELS, CLIENT_STATUS_LABELS, parseClientId } from "@/lib/clients/query";
import { getClientExpiry } from "@/lib/rules/expiry";
import { REPORT_STATUS } from "@/lib/rules/reporting";
import { recommendStatusChange } from "@/lib/rules/status";
import { RESOLUTION_STATUS } from "@/lib/monitoring/resolution";
import { buildViolations } from "@/lib/monitoring/violations";
import { stageLabel, toWarningView } from "@/lib/monitoring/warnings";
import { formatDate, formatNumber } from "@/lib/format";
import { todayKey } from "@/lib/today";
import prisma from "@/lib/prisma";
import Badge from "../../Badge";
import ExpiryBadge from "../../ExpiryBadge";
import FollowUpStatus from "../../FollowUpStatus";
import StatusRecommendation from "../../StatusRecommendation";
import WarningList from "../../WarningList";
import { submitResolution } from "../../monitoring/actions";
import { SubmitResolutionForm } from "../../monitoring/ResolutionActions";
import { applyStatusRecommendation, deleteClient } from "../actions";
import DeleteClientButton from "./DeleteClientButton";

export const metadata = { title: "Detail Klien | SertiPantau" };

const CLIENT_STATUS_TONE = { aktif: "hijau", proses: "biru", beku: "kuning", cabut: "merah" };

const REPORT_TONE = {
  [REPORT_STATUS.ON_TIME]: "hijau",
  [REPORT_STATUS.WARNING_1]: "kuning",
  [REPORT_STATUS.WARNING_2]: "oranye",
  [REPORT_STATUS.FROZEN]: "biru",
  [REPORT_STATUS.REVOKED]: "merah",
  [REPORT_STATUS.NOT_REPORTED]: "abu",
};

const SURVEILLANCE_STATUS = {
  selesai: { label: "Selesai", tone: "hijau" },
  terlambat: { label: "Terlambat", tone: "merah" },
  terjadwal: { label: "Terjadwal", tone: "abu" },
};

function Item({ label, children }) {
  return (
    <div>
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-stone-900">{children}</dd>
    </div>
  );
}

export default async function ClientDetailPage({ params, searchParams }) {
  const user = await requireUser();
  const id = parseClientId((await params).id);
  if (!id) notFound();

  // findFirst + scope: akun lembaga yang membuka klien LS lain mendapat 404,
  // sama seperti klien yang tidak ada (tidak membocorkan bahwa datanya ada).
  const [client, holidays] = await Promise.all([
    prisma.client.findFirst({
      where: { id, ...clientScopeWhere(user) },
      include: {
        lembaga: { select: { name: true, code: true } },
        surveillances: { orderBy: { sequence: "asc" } },
        resolutions: {
          include: { user: { select: { username: true } }, reviewedBy: { select: { username: true } } },
        },
        warnings: {
          include: { issuedBy: { select: { username: true } } },
          orderBy: [{ issuedAt: "desc" }, { id: "desc" }],
        },
      },
    }),
    prisma.holiday.findMany({ select: { date: true } }),
  ]);
  if (!client) notFound();

  const today = todayKey();
  const holidayDates = holidays.map((h) => h.date);
  const { certificate, surveillances } = buildClientCompliance({
    client,
    surveillances: client.surveillances,
    resolutions: client.resolutions,
    holidays: holidayDates,
    today,
  });
  // Pelanggaran yang sama dengan Monitoring, untuk bagian "Pelanggaran dan tindak lanjut".
  const violations = buildViolations({ clients: [client], holidays: holidayDates, today });
  const canSubmit = canSubmitResolution(user.role);

  const expiry = getClientExpiry(client, today);
  const recommendation = recommendStatusChange(client, today);
  const { disimpan } = await searchParams;

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href={`/clients?status=${client.status}`}
            className="text-sm text-stone-500 hover:text-stone-800"
          >
            &larr; Daftar klien
          </Link>
          <h1 className="mt-1 text-2xl font-semibold text-stone-900">{client.name}</h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-stone-600">
            <Badge tone={CLIENT_STATUS_TONE[client.status]}>{CLIENT_STATUS_LABELS[client.status]}</Badge>
            <ExpiryBadge expiry={expiry} />
            {client.lembaga.name}
          </p>
        </div>
        <div className="flex gap-2">
          {canEditClient(user.role) && (
            <Link
              href={`/clients/${client.id}/edit`}
              className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700"
            >
              Edit
            </Link>
          )}
          {canDeleteClient(user.role) && (
            <DeleteClientButton action={deleteClient.bind(null, client.id)} clientName={client.name} />
          )}
        </div>
      </div>

      {recommendation && (
        <StatusRecommendation
          recommendation={recommendation}
          clientName={client.name}
          action={
            canApplySanction(user.role) ? applyStatusRecommendation.bind(null, client.id, recommendation.to) : null
          }
        />
      )}

      {disimpan && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Data klien berhasil disimpan.
        </p>
      )}

      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-4 font-semibold text-stone-900">Data klien</h2>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Item label="Jenis usaha">{BUSINESS_TYPE_LABELS[client.businessType]}</Item>
          <Item label="Narahubung">{client.contactPerson}</Item>
          <Item label="Provinsi">{client.province}</Item>
          <Item label="Alamat">{client.address}</Item>
          <Item label="Ruang lingkup">{client.scope}</Item>
          <Item label="Luas kebun / produktivitas">
            {formatNumber(client.farmAreaHa)} ha · {formatNumber(client.productivityTonHa)} ton/ha
          </Item>
          <Item label="Tanggal kontrak">{formatDate(client.contractDate)}</Item>
          <Item label="Audit tahap 1 / tahap 2">
            {formatDate(client.audit1Date)} / {formatDate(client.audit2Date)}
          </Item>
          <Item label="Tindakan perbaikan selesai">{formatDate(client.correctiveDoneDate)}</Item>
        </dl>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-4 font-semibold text-stone-900">Sertifikat dan pelaporan</h2>
        {certificate ? (
          <dl className="grid gap-4 sm:grid-cols-3">
            <Item label="Nomor sertifikat">
              <span className="font-mono">{client.certificateNumber}</span>
            </Item>
            <Item label="Terbit / kedaluwarsa">
              {formatDate(client.issuedAt)} / {formatDate(client.expiresAt)}
            </Item>
            {client.status === "beku" && (
              <Item label="Dibekukan sejak">{client.frozenAt ? formatDate(client.frozenAt) : "Tidak tercatat"}</Item>
            )}
            <Item label="Tenggat lapor ke otoritas">{formatDate(certificate.deadline)}</Item>
            <Item label="Tanggal lapor">{formatDate(certificate.reportedAt)}</Item>
            <Item label="Status pelaporan">
              <Badge tone={REPORT_TONE[certificate.reportStatus]}>{certificate.reportStatus}</Badge>
            </Item>
            {certificate.resolution && (
              <Item label="Tindak lanjut">
                <FollowUpStatus resolution={certificate.resolution} />
              </Item>
            )}
          </dl>
        ) : (
          <p className="text-sm text-stone-500">Sertifikat belum terbit (klien masih dalam proses).</p>
        )}
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-1 font-semibold text-stone-900">Jadwal penilikan</h2>
        <p className="mb-4 text-xs text-stone-500">
          Status dihitung per {formatDate(today)}. Tenggat lapor: tanggal 1 bulan berikutnya setelah penilikan,
          digeser ke hari kerja.
        </p>
        {surveillances.length === 0 ? (
          <p className="text-sm text-stone-500">Belum ada jadwal penilikan.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 text-stone-600">
                <tr>
                  <th className="py-2 pr-4 font-medium">Ke-</th>
                  <th className="py-2 pr-4 font-medium">Target</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Dilaksanakan</th>
                  <th className="py-2 pr-4 font-medium">Tenggat lapor</th>
                  <th className="py-2 pr-4 font-medium">Dilaporkan</th>
                  <th className="py-2 font-medium">Pelanggaran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {surveillances.map((s) => (
                  <tr key={s.sequence}>
                    <td className="py-2 pr-4">{s.sequence}</td>
                    <td className="py-2 pr-4">{formatDate(s.targetDate)}</td>
                    <td className="py-2 pr-4">
                      <Badge tone={SURVEILLANCE_STATUS[s.status].tone}>{SURVEILLANCE_STATUS[s.status].label}</Badge>
                    </td>
                    <td className="py-2 pr-4">{formatDate(s.conductedAt)}</td>
                    <td className="py-2 pr-4">{formatDate(s.reportDeadline)}</td>
                    <td className="py-2 pr-4">{formatDate(s.reportedAt)}</td>
                    <td className="py-2">
                      {s.violation ? (
                        <span className="flex flex-col items-start gap-1">
                          {/* Badge pelanggaran tetap tampil sampai tindak lanjut disetujui (SPEC 5.6). */}
                          {s.resolution?.status !== "disetujui" && (
                            <Badge tone={s.violation.color}>{s.violation.label}</Badge>
                          )}
                          <FollowUpStatus resolution={s.resolution} />
                        </span>
                      ) : (
                        <span className="text-stone-400">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {violations.length > 0 && (
        <section className="rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="mb-1 font-semibold text-stone-900">Pelanggaran dan tindak lanjut</h2>
          <p className="mb-4 text-xs text-stone-500">
            {user.role === ROLES.LEMBAGA
              ? "Ajukan tindak lanjut untuk setiap pelanggaran. Pengajuan ditinjau pengawas atau admin; pelanggaran dianggap selesai setelah disetujui."
              : "Pengajuan tindak lanjut dari LS ditinjau di halaman Monitoring."}
          </p>
          <ul className="divide-y divide-stone-100">
            {violations.map((v) => {
              const status = v.resolution?.status;
              return (
                <li key={v.key} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="flex flex-col items-start gap-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium text-stone-900">{stageLabel(v.stage)}</span>
                      {status !== RESOLUTION_STATUS.APPROVED && <Badge tone={v.color}>{v.label}</Badge>}
                    </p>
                    {v.resolution ? (
                      <FollowUpStatus resolution={v.resolution} />
                    ) : (
                      <span className="text-xs text-stone-500">Belum ada tindak lanjut</span>
                    )}
                  </div>
                  {canSubmit && (!v.resolution || status === RESOLUTION_STATUS.REJECTED) && (
                    <SubmitResolutionForm
                      action={submitResolution.bind(null, client.id, v.stage)}
                      isAdmin={user.role === ROLES.ADMIN}
                      today={today}
                      resubmit={status === RESOLUTION_STATUS.REJECTED}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-1 font-semibold text-stone-900">Riwayat teguran</h2>
        {client.warnings.length === 0 ? (
          <p className="text-sm text-stone-500">Belum ada teguran untuk klien ini.</p>
        ) : (
          <WarningList
            warnings={client.warnings.map((w) => ({ ...toWarningView(w), violationLabel: stageLabel(w.stage) }))}
          />
        )}
      </section>
    </main>
  );
}
