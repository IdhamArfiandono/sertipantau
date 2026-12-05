// Monitoring (admin & pengawas): daftar pelanggaran (rule 5.2 dan 5.5),
// tangga sanksi (5.9: Teguran 1 -> Teguran 2 -> Bekukan), dan peninjauan
// tindak lanjut yang diajukan LS dari detail klien (maker-checker).
// Pelanggaran dihitung saat halaman dibuka (lib/monitoring/violations.js).
// Filter LS dan jenis usaha di query Prisma; jenis pelanggaran dan status
// tindak lanjut di JavaScript karena keduanya hasil hitungan (lihat lib/monitoring/query.js).
import Form from "next/form";
import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { ROLES, canApplySanction, canReviewResolution, canSendWarning, canSubmitResolution } from "@/lib/auth/permissions";
import { BUSINESS_TYPES, BUSINESS_TYPE_LABELS, CLIENT_STATUS_LABELS, getPagination } from "@/lib/clients/query";
import {
  buildMonitoringWhere,
  countByFollowUp,
  filterViolations,
  monitoringQueryString,
  parseMonitoringFilters,
} from "@/lib/monitoring/query";
import { FOLLOW_UP, FOLLOW_UP_LABELS, RESOLUTION_STATUS } from "@/lib/monitoring/resolution";
import { VIOLATION_KIND_LABELS, buildViolations } from "@/lib/monitoring/violations";
import { defaultWarningMessage } from "@/lib/monitoring/warnings";
import { SANCTION_STEP, SANCTION_STEP_LABELS } from "@/lib/rules/sanction-ladder";
import { formatDate } from "@/lib/format";
import { todayKey } from "@/lib/today";
import prisma from "@/lib/prisma";
import Badge from "../Badge";
import FollowUpStatus from "../FollowUpStatus";
import PendingButton from "../PendingButton";
import { freezeForViolation, reviewResolution, sendWarning, submitResolution } from "./actions";
import { ReviewResolutionForms, SubmitResolutionForm } from "./ResolutionActions";
import { FreezeButton, SendWarningForm } from "./SanctionActions";

export const metadata = { title: "Monitoring | SertiPantau" };

const CLIENT_STATUS_TONE = { aktif: "hijau", proses: "biru", beku: "kuning", cabut: "merah" };

const FOLLOW_UP_TABS = [
  { value: "", label: "Semua", countKey: "semua" },
  { value: FOLLOW_UP.NONE, label: "Belum", countKey: FOLLOW_UP.NONE },
  { value: FOLLOW_UP.PENDING, label: FOLLOW_UP_LABELS.menunggu, countKey: FOLLOW_UP.PENDING },
  { value: FOLLOW_UP.REJECTED, label: "Ditolak", countKey: FOLLOW_UP.REJECTED },
  { value: FOLLOW_UP.DONE, label: "Sudah", countKey: FOLLOW_UP.DONE },
];

/** Kolom "Sanksi": riwayat teguran + tombol langkah berikutnya (rule 5.9). */
function SanctionCell({ violation, user }) {
  const { warnings, nextStep } = violation;
  return (
    <div className="flex flex-col items-start gap-2">
      {warnings.length > 0 && (
        <ul className="flex flex-col gap-1 text-xs text-stone-600">
          {warnings.map((w) => (
            <li key={w.id}>
              <span className="font-medium text-stone-800">{w.levelLabel}</span> · {formatDate(w.issuedAt)} ·{" "}
              {w.readAt ? `dibaca LS ${formatDate(w.readAt)}` : <span className="text-orange-700">belum dibaca LS</span>}
            </li>
          ))}
        </ul>
      )}

      {nextStep === null && warnings.length === 0 && <span className="text-xs text-stone-400">-</span>}
      {nextStep === null && violation.followUp === FOLLOW_UP.DONE && warnings.length > 0 && (
        <span className="text-xs text-stone-400">Kasus ditutup</span>
      )}

      {(nextStep === SANCTION_STEP.WARNING_1 || nextStep === SANCTION_STEP.WARNING_2) && canSendWarning(user.role) && (
        <SendWarningForm
          action={sendWarning.bind(null, violation.clientId, violation.stage, nextStep)}
          label={SANCTION_STEP_LABELS[nextStep]}
          defaultMessage={defaultWarningMessage({
            level: nextStep,
            clientName: violation.clientName,
            label: violation.label,
          })}
        />
      )}
      {nextStep === SANCTION_STEP.FREEZE && canApplySanction(user.role) && (
        <FreezeButton
          action={freezeForViolation.bind(null, violation.clientId, violation.stage)}
          clientName={violation.clientName}
        />
      )}
    </div>
  );
}

function FollowUpCell({ violation, user, today }) {
  const { resolution } = violation;
  const isAdmin = user.role === ROLES.ADMIN;
  const status = resolution?.status;

  return (
    <div className="flex flex-col items-start gap-2">
      {resolution ? <FollowUpStatus resolution={resolution} /> : <span className="text-xs text-stone-400">Belum ada</span>}

      {/* Di Monitoring hanya admin yang bisa mengajukan (langsung menandai);
          lembaga mengajukan dari detail klien, pengawas murni penilai. */}
      {(!resolution || status === RESOLUTION_STATUS.REJECTED) && canSubmitResolution(user.role) && (
        <SubmitResolutionForm
          action={submitResolution.bind(null, violation.clientId, violation.stage)}
          isAdmin={isAdmin}
          today={today}
          resubmit={status === RESOLUTION_STATUS.REJECTED}
        />
      )}

      {status === RESOLUTION_STATUS.SUBMITTED &&
        canReviewResolution(user.role) &&
        resolution.submittedById !== Number(user.id) && (
        <ReviewResolutionForms
          approveAction={reviewResolution.bind(null, resolution.id, "approve")}
          rejectAction={reviewResolution.bind(null, resolution.id, "reject")}
        />
      )}
    </div>
  );
}

export default async function MonitoringPage({ searchParams }) {
  const user = await requireRole([ROLES.ADMIN, ROLES.PENGAWAS]);
  const filters = parseMonitoringFilters(await searchParams);
  const today = todayKey();

  const [clients, holidays, lembagaOptions] = await Promise.all([
    prisma.client.findMany({
      where: buildMonitoringWhere(filters, user),
      select: {
        id: true,
        name: true,
        status: true,
        businessType: true,
        issuedAt: true,
        certificateReportedAt: true,
        lembaga: { select: { name: true } },
        surveillances: { select: { sequence: true, conductedAt: true, reportedAt: true } },
        resolutions: {
          include: { user: { select: { username: true } }, reviewedBy: { select: { username: true } } },
        },
        warnings: { include: { issuedBy: { select: { username: true } } } },
      },
    }),
    prisma.holiday.findMany({ select: { date: true } }),
    prisma.lembaga.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const all = buildViolations({ clients, holidays: holidays.map((h) => h.date), today });
  // Angka di tab mengikuti filter jenis/LS/jenis usaha, tanpa filter status tindak lanjut.
  const counts = countByFollowUp(filterViolations(all, { ...filters, followUp: "" }));
  const rows = filterViolations(all, filters);

  const { page, totalPages, skip, take } = getPagination(filters.page, rows.length);
  const pageRows = rows.slice(skip, skip + take);
  const current = { ...filters, page };

  return (
    <main className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">Monitoring Pelanggaran</h1>
        <p className="mt-1 text-sm text-stone-600">
          Dihitung per {formatDate(today)}. Sanksi bertingkat per pelanggaran: Teguran 1, Teguran 2, lalu
          Pembekuan (setelah beku lebih dari 60 hari muncul rekomendasi Cabut). Tindak lanjut diajukan LS dari detail
          klien; setelah disetujui pengawas atau admin, kasus ditutup di tahap mana pun.
        </p>
      </div>

      <nav className="flex flex-wrap gap-1 border-b border-stone-200" aria-label="Status tindak lanjut">
        {FOLLOW_UP_TABS.map((tab) => {
          const active = tab.value === filters.followUp;
          return (
            <Link
              key={tab.countKey}
              href={`/monitoring${monitoringQueryString(current, { followUp: tab.value, page: 1 })}`}
              aria-current={active ? "page" : undefined}
              className={`-mb-px border-b-2 px-4 py-2 text-sm ${
                active
                  ? "border-stone-900 font-medium text-stone-900"
                  : "border-transparent text-stone-500 hover:text-stone-800"
              }`}
            >
              {tab.label} <span className="text-stone-400">({counts[tab.countKey]})</span>
            </Link>
          );
        })}
      </nav>

      <Form action="/monitoring" className="flex flex-wrap items-end gap-3 text-sm">
        {filters.followUp && <input type="hidden" name="followup" value={filters.followUp} />}
        <label className="flex flex-col gap-1">
          <span className="text-stone-600">Jenis pelanggaran</span>
          <select name="violation" defaultValue={filters.kind} className="rounded-md border border-stone-300 px-3 py-1.5">
            <option value="">Semua jenis</option>
            {Object.entries(VIOLATION_KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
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
        <Link href="/monitoring" className="px-2 py-1.5 text-stone-500 hover:text-stone-800">
          Reset
        </Link>
      </Form>

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-stone-600 [&_th]:whitespace-nowrap">
            <tr>
              <th className="px-4 py-2 font-medium">Klien</th>
              <th className="px-4 py-2 font-medium">Pelanggaran</th>
              <th className="px-4 py-2 font-medium">Periode</th>
              <th className="px-4 py-2 font-medium">Sanksi</th>
              <th className="px-4 py-2 font-medium">Tindak lanjut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 align-top">
            {pageRows.map((v) => (
              <tr key={v.key}>
                <td className="px-4 py-3">
                  <Link href={`/clients/${v.clientId}`} className="font-medium text-stone-900 hover:underline">
                    {v.clientName}
                  </Link>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                    <Badge tone={CLIENT_STATUS_TONE[v.clientStatus]}>{CLIENT_STATUS_LABELS[v.clientStatus]}</Badge>
                    {v.lembagaName} · {BUSINESS_TYPE_LABELS[v.businessType]}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <Badge tone={v.color}>{v.label}</Badge>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-stone-600">
                  Sejak {formatDate(v.startDate)}
                  <br />
                  {v.endDate ? `Dipenuhi ${formatDate(v.endDate)}` : "Belum dipenuhi"}
                </td>
                <td className="px-4 py-3">
                  <SanctionCell violation={v} user={user} />
                </td>
                <td className="px-4 py-3">
                  <FollowUpCell violation={v} user={user} today={today} />
                </td>
              </tr>
            ))}
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                  Tidak ada pelanggaran yang cocok dengan filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-stone-600">
        <span>
          {rows.length} pelanggaran · halaman {page} dari {totalPages}
        </span>
        <div className="flex gap-2">
          {page > 1 && (
            <Link
              href={`/monitoring${monitoringQueryString(current, { page: page - 1 })}`}
              className="rounded-md border border-stone-300 bg-white px-3 py-1.5 hover:bg-stone-100"
            >
              Sebelumnya
            </Link>
          )}
          {page < totalPages && (
            <Link
              href={`/monitoring${monitoringQueryString(current, { page: page + 1 })}`}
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
