"use client";

// Tombol "Tandai dibaca" / "Tandai semua dibaca". Pengecekan role dan LS di Server Action.
import { useActionState } from "react";
import PendingButton from "../PendingButton";

export default function MarkReadButton({ action, label = "Tandai dibaca" }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <PendingButton
        pendingText="Menyimpan..."
        className="whitespace-nowrap rounded-md border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-800 hover:bg-stone-100"
      >
        {label}
      </PendingButton>
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
    </form>
  );
}
