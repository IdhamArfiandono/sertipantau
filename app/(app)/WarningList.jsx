// Daftar teguran (rule 5.9). Dipakai di halaman Pemberitahuan dan dashboard
// akun lembaga, serta "Riwayat teguran" di detail klien.
import Link from "next/link";
import { formatDate } from "@/lib/format";
import Badge from "./Badge";
import MarkReadButton from "./notifications/MarkReadButton";

/**
 * @param {object} props
 * @param {object[]} props.warnings hasil toWarningView, boleh ditambah client { id, name } dan violationLabel
 * @param {Function|null} [props.markReadAction] (id) => Server Action yang sudah di-bind; null = tanpa tombol
 * @param {boolean} [props.showClient]
 */
export default function WarningList({ warnings, markReadAction = null, showClient = false }) {
  return (
    <ul className="divide-y divide-stone-100">
      {warnings.map((w) => {
        const unread = !w.readAt;
        return (
          <li key={w.id} className={`flex flex-wrap items-start justify-between gap-3 py-3 ${unread && markReadAction ? "bg-orange-50/50" : ""}`}>
            {/* basis-64: di layar sempit tombol "Tandai dibaca" turun ke bawah teks. */}
            <div className="min-w-0 flex-1 basis-64">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <Badge tone={w.level === "teguran_2" ? "oranye" : "kuning"}>{w.levelLabel}</Badge>
                {showClient && w.client && (
                  <Link href={`/clients/${w.client.id}`} className="font-medium text-stone-900 hover:underline">
                    {w.client.name}
                  </Link>
                )}
                {w.violationLabel && <span className="text-xs text-stone-500">{w.violationLabel}</span>}
              </p>
              <p className="mt-1 whitespace-pre-line text-sm text-stone-700">{w.message}</p>
              <p className="mt-1 text-xs text-stone-500">
                Dikirim {formatDate(w.issuedAt)}
                {w.issuedBy && ` oleh ${w.issuedBy}`} ·{" "}
                {w.readAt ? `dibaca LS ${formatDate(w.readAt)}` : <span className="font-medium text-orange-700">belum dibaca</span>}
              </p>
            </div>
            {unread && markReadAction && <MarkReadButton action={markReadAction(w.id)} />}
          </li>
        );
      })}
    </ul>
  );
}
