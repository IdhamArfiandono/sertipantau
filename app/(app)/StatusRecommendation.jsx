"use client";

// Rekomendasi rule 5.8 (Bekukan / Cabut) beserta tombol untuk menerapkannya.
// Tombol hanya dikirim untuk admin & pengawas (action null = tanpa tombol).
// Pengecekan role dan perhitungan ulang rekomendasi tetap di Server Action.
import { useActionState } from "react";
import PendingButton from "./PendingButton";

const TEXT = {
  beku: {
    title: "Rekomendasi: Bekukan sertifikat",
    reason: (days) => `Sertifikat sudah kedaluwarsa ${days} hari (lebih dari 30 hari) dan belum diperbarui.`,
    button: "Bekukan sekarang",
    pending: "Membekukan...",
    confirm: (name) => `Bekukan sertifikat "${name}"? Status bisa diaktifkan kembali setelah tanggal kedaluwarsa diperbarui.`,
  },
  cabut: {
    title: "Rekomendasi: Cabut sertifikat",
    reason: (days) => `Sudah beku ${days} hari (lebih dari 60 hari) tanpa perbaikan.`,
    button: "Cabut sekarang",
    pending: "Mencabut...",
    confirm: (name) =>
      `Cabut sertifikat "${name}"? Sertifikat yang dicabut TIDAK bisa diaktifkan lagi; klien harus sertifikasi ulang.`,
  },
};

function ApplyButton({ action, text, clientName }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <div className="flex flex-col items-end gap-1">
      <form
        action={formAction}
        onSubmit={(event) => {
          if (!window.confirm(text.confirm(clientName))) event.preventDefault();
        }}
      >
        <PendingButton
          pendingText={text.pending}
          className="whitespace-nowrap rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
        >
          {text.button}
        </PendingButton>
      </form>
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
    </div>
  );
}

/**
 * @param {{ recommendation: { to: "beku"|"cabut", days: number }, clientName: string,
 *           action: Function|null, compact?: boolean }} props
 *   compact = hanya tombol (untuk daftar di dashboard)
 */
export default function StatusRecommendation({ recommendation, clientName, action, compact = false }) {
  const text = TEXT[recommendation.to];
  const button = action && <ApplyButton action={action} text={text} clientName={clientName} />;
  if (compact) return button;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-orange-200 bg-orange-50 px-4 py-3 text-sm"
    >
      <div>
        <p className="font-medium text-orange-900">{text.title}</p>
        <p className="text-orange-800">{text.reason(recommendation.days)}</p>
      </div>
      {button}
    </div>
  );
}
