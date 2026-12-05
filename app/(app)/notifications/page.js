// Pemberitahuan untuk akun lembaga: teguran dari otoritas (rule 5.9).
// Dihitung saat halaman dibuka (tanpa email/push, batas Vercel).
// Query selalu dibatasi LS milik akun lewat notificationsWhere.
import { requireRole } from "@/lib/auth/session";
import { ROLES } from "@/lib/auth/permissions";
import { notificationsWhere, stageLabel, toWarningView } from "@/lib/monitoring/warnings";
import prisma from "@/lib/prisma";
import WarningList from "../WarningList";
import MarkReadButton from "./MarkReadButton";
import { markAllWarningsRead, markWarningRead } from "./actions";

export const metadata = { title: "Pemberitahuan | SertiPantau" };

export default async function NotificationsPage() {
  const user = await requireRole([ROLES.LEMBAGA]);

  const rows = await prisma.warning.findMany({
    where: notificationsWhere(user),
    // Yang belum dibaca di atas (readAt null), lalu terbaru lebih dulu.
    orderBy: [{ readAt: { sort: "desc", nulls: "first" } }, { issuedAt: "desc" }, { id: "desc" }],
    include: { client: { select: { id: true, name: true } }, issuedBy: { select: { username: true } } },
  });

  const warnings = rows.map((r) => ({ ...toWarningView(r), client: r.client, violationLabel: stageLabel(r.stage) }));
  const unread = warnings.filter((w) => !w.readAt).length;

  return (
    <main className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Pemberitahuan</h1>
          <p className="mt-1 text-sm text-stone-600">
            Teguran dari otoritas untuk klien LS Anda. {unread} belum dibaca dari {warnings.length} teguran.
          </p>
          <p className="mt-1 text-sm text-stone-600">
            Buka nama klien untuk mengajukan tindak lanjut pelanggarannya.
          </p>
        </div>
        {unread > 0 && <MarkReadButton action={markAllWarningsRead} label="Tandai semua dibaca" />}
      </div>

      <section className="rounded-xl border border-stone-200 bg-white px-5">
        {warnings.length === 0 ? (
          <p className="py-8 text-center text-sm text-stone-500">Belum ada teguran.</p>
        ) : (
          <WarningList warnings={warnings} showClient markReadAction={(id) => markWarningRead.bind(null, id)} />
        )}
      </section>
    </main>
  );
}
