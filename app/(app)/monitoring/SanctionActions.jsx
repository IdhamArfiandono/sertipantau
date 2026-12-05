"use client";

// Tombol langkah tangga sanksi (rule 5.9) di baris Monitoring:
// "Kirim Teguran 1/2" (form pesan) atau "Bekukan" (dengan konfirmasi).
// Level dan tujuan dihitung ulang di Server Action, bukan diambil dari form.
import { useActionState } from "react";
import PendingButton from "../PendingButton";

const summaryClass =
  "cursor-pointer list-none rounded-md border border-orange-300 bg-white px-3 py-1 text-xs font-medium text-orange-800 hover:bg-orange-50 [&::-webkit-details-marker]:hidden";

/** @param {{ action: Function, label: string, defaultMessage: string }} props */
export function SendWarningForm({ action, label, defaultMessage }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <details>
      <summary className={summaryClass}>Kirim {label}</summary>
      <form action={formAction} className="mt-2 flex w-72 flex-col gap-2 rounded-md border border-stone-200 bg-stone-50 p-3">
        <label className="flex flex-col gap-1 text-xs text-stone-600">
          Isi teguran (dikirim langsung ke LS)
          <textarea
            name="message"
            rows={5}
            maxLength={1000}
            defaultValue={state.values?.message ?? defaultMessage}
            aria-invalid={state.errors?.message ? true : undefined}
            className="w-full rounded-md border border-stone-300 px-2 py-1 text-sm aria-invalid:border-red-500 aria-invalid:bg-red-50"
            required
          />
          {state.errors?.message && <span className="text-xs text-red-600">{state.errors.message}</span>}
        </label>
        {state.error && <span className="text-xs text-red-600">{state.error}</span>}
        <PendingButton
          pendingText="Mengirim..."
          className="rounded-md bg-orange-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-orange-800"
        >
          Kirim {label}
        </PendingButton>
      </form>
    </details>
  );
}

/** @param {{ action: Function, clientName: string }} props */
export function FreezeButton({ action, clientName }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <div className="flex flex-col items-start gap-1">
      <form
        action={formAction}
        onSubmit={(event) => {
          const ok = window.confirm(
            `Bekukan sertifikat "${clientName}"? Teguran 1 dan 2 sudah dikirim. Jika tidak ada perbaikan dalam 60 hari, akan muncul rekomendasi Cabut.`,
          );
          if (!ok) event.preventDefault();
        }}
      >
        <PendingButton
          pendingText="Membekukan..."
          className="whitespace-nowrap rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
        >
          Bekukan
        </PendingButton>
      </form>
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
    </div>
  );
}
