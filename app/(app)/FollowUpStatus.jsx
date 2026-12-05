// Status tindak lanjut satu pelanggaran (tabel SPEC 5.6), dipakai di halaman
// detail klien dan Monitoring. Tanpa baris Resolution tidak menampilkan apa-apa.
import { formatDate } from "@/lib/format";
import { FOLLOW_UP_LABELS, RESOLUTION_STATUS } from "@/lib/monitoring/resolution";
import Badge from "./Badge";

const STYLE = {
  [RESOLUTION_STATUS.SUBMITTED]: { tone: "biru", label: FOLLOW_UP_LABELS.menunggu },
  [RESOLUTION_STATUS.APPROVED]: { tone: "hijau", label: FOLLOW_UP_LABELS.sudah },
  [RESOLUTION_STATUS.REJECTED]: { tone: "merah", label: "Pengajuan ditolak" },
};

/** @param {{ resolution: ReturnType<import("@/lib/monitoring/resolution").toResolutionView> }} props */
export default function FollowUpStatus({ resolution }) {
  if (!resolution) return null;
  const style = STYLE[resolution.status];
  if (!style) return null;

  return (
    <span className="flex max-w-xs flex-col items-start gap-0.5 whitespace-normal">
      <Badge tone={style.tone}>{style.label}</Badge>
      <span className="text-xs text-stone-500">
        {formatDate(resolution.resolvedAt)}
        {resolution.submittedBy && ` · ${resolution.submittedBy}`}: {resolution.note}
      </span>
      {resolution.status === RESOLUTION_STATUS.REJECTED && resolution.reviewNote && (
        <span className="text-xs text-red-700">Alasan ditolak: {resolution.reviewNote}</span>
      )}
    </span>
  );
}
