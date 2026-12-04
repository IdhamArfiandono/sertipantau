"use client";

// Tombol hapus dengan konfirmasi browser. Pengecekan role tetap di Server Action.
import PendingButton from "../../PendingButton";

export default function DeleteClientButton({ action, clientName }) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        const ok = window.confirm(
          `Hapus klien "${clientName}"? Jadwal penilikan dan catatan tindak lanjutnya ikut terhapus.`,
        );
        if (!ok) event.preventDefault();
      }}
    >
      <PendingButton
        pendingText="Menghapus..."
        className="rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
      >
        Hapus
      </PendingButton>
    </form>
  );
}
