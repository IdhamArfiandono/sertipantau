"use client";

// Form tindak lanjut (Monitoring untuk admin, detail klien untuk lembaga) dan
// form peninjauan (pengawas & admin). Client Component karena memakai
// useActionState untuk menampilkan pesan error dari Server Action.
// Pengecekan role dan validasi sesungguhnya tetap di server (actions.js).
import { useActionState } from "react";
import PendingButton from "../PendingButton";

const inputClass =
  "w-full rounded-md border border-stone-300 px-2 py-1 text-sm aria-invalid:border-red-500 aria-invalid:bg-red-50";
const summaryClass =
  "cursor-pointer list-none rounded-md border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-800 hover:bg-stone-100 [&::-webkit-details-marker]:hidden";

function ErrorText({ children }) {
  return children ? <span className="text-xs text-red-600">{children}</span> : null;
}

/**
 * Lembaga: "Ajukan tindak lanjut". Admin: "Tandai sudah ditindaklanjuti" (langsung disetujui).
 * @param {{ action: Function, isAdmin: boolean, today: string, resubmit: boolean }} props
 */
export function SubmitResolutionForm({ action, isAdmin, today, resubmit }) {
  const [state, formAction] = useActionState(action, {});
  const values = state.values ?? {};
  const title = isAdmin ? "Tandai sudah ditindaklanjuti" : resubmit ? "Ajukan ulang" : "Ajukan tindak lanjut";

  return (
    <details className="group">
      <summary className={summaryClass}>{title}</summary>
      <form action={formAction} className="mt-2 flex w-64 flex-col gap-2 rounded-md border border-stone-200 bg-stone-50 p-3">
        <label className="flex flex-col gap-1 text-xs text-stone-600">
          Tanggal tindak lanjut
          <input
            type="date"
            name="resolvedAt"
            max={today}
            defaultValue={values.resolvedAt ?? today}
            aria-invalid={state.errors?.resolvedAt ? true : undefined}
            className={inputClass}
            required
          />
          <ErrorText>{state.errors?.resolvedAt}</ErrorText>
        </label>
        <label className="flex flex-col gap-1 text-xs text-stone-600">
          Catatan
          <textarea
            name="note"
            rows={3}
            maxLength={500}
            defaultValue={values.note ?? ""}
            placeholder={
              isAdmin
                ? "Mis. LS sudah menyampaikan laporan yang terlambat"
                : "Mis. laporan penilikan sudah dikirim ke otoritas"
            }
            aria-invalid={state.errors?.note ? true : undefined}
            className={inputClass}
            required
          />
          <ErrorText>{state.errors?.note}</ErrorText>
        </label>
        <ErrorText>{state.error}</ErrorText>
        <PendingButton
          pendingText="Menyimpan..."
          className="rounded-md bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-700"
        >
          {isAdmin ? "Simpan" : "Kirim pengajuan"}
        </PendingButton>
      </form>
    </details>
  );
}

/**
 * Pengawas atau admin meninjau pengajuan: setujui, atau tolak dengan alasan.
 * @param {{ approveAction: Function, rejectAction: Function }} props
 */
export function ReviewResolutionForms({ approveAction, rejectAction }) {
  const [approveState, approve] = useActionState(approveAction, {});
  const [rejectState, reject] = useActionState(rejectAction, {});

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start gap-2">
        <form action={approve}>
          <PendingButton
            pendingText="Menyetujui..."
            className="rounded-md bg-emerald-700 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-800"
          >
            Setujui
          </PendingButton>
        </form>
        <details>
          <summary className={summaryClass}>Tolak</summary>
          <form action={reject} className="mt-2 flex w-64 flex-col gap-2 rounded-md border border-stone-200 bg-stone-50 p-3">
            <label className="flex flex-col gap-1 text-xs text-stone-600">
              Alasan penolakan
              <textarea
                name="reviewNote"
                rows={3}
                maxLength={500}
                defaultValue={rejectState.values?.reviewNote ?? ""}
                aria-invalid={rejectState.errors?.reviewNote ? true : undefined}
                className={inputClass}
                required
              />
              <ErrorText>{rejectState.errors?.reviewNote}</ErrorText>
            </label>
            <ErrorText>{rejectState.error}</ErrorText>
            <PendingButton
              pendingText="Menolak..."
              className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
            >
              Tolak pengajuan
            </PendingButton>
          </form>
        </details>
      </div>
      <ErrorText>{approveState.error}</ErrorText>
    </div>
  );
}
