"use client";

// Langkah 1 (pilih mode, unggah, pratinjau) dan langkah 2 (konfirmasi simpan) impor klien.
// Semua validasi terjadi di server; komponen ini hanya menampilkan hasilnya.
import Link from "next/link";
import { useActionState } from "react";
import PendingButton from "../../PendingButton";
import { confirmImport, previewImport } from "./actions";

const buttonPrimary = "rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700";

const MODES = [
  {
    value: "tambah",
    label: "Tambah klien baru",
    hint: "Semua baris menjadi klien baru. Kolom ID harus kosong.",
  },
  {
    value: "perbarui",
    label: "Perbarui klien (file hasil export)",
    hint: "Baris ber-ID memperbarui klien itu; baris tanpa ID menjadi klien baru. Klien yang tidak ada di file tidak dihapus.",
  },
];

const ACTION_LABELS = { create: "Baru", update: "Diperbarui", unchanged: "Tidak berubah" };
const ACTION_TONES = {
  create: "bg-blue-50 text-blue-800",
  update: "bg-amber-50 text-amber-800",
  unchanged: "bg-stone-100 text-stone-600",
};

function Alert({ children }) {
  return (
    <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
      {children}
    </p>
  );
}

function InvalidRows({ rows }) {
  return (
    <section className="rounded-lg border border-red-200 bg-white">
      <h2 className="border-b border-red-100 px-4 py-3 font-semibold text-red-800">
        Baris gagal ({rows.length}) <span className="font-normal text-stone-500">· tidak akan disimpan</span>
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-stone-500">
            <tr>
              <th className="px-4 py-2 font-medium">Baris</th>
              <th className="px-4 py-2 font-medium">Nama klien</th>
              <th className="px-4 py-2 font-medium">Masalah</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.rowNumber} className="border-t border-stone-100 align-top">
                <td className="px-4 py-2 tabular-nums">{row.rowNumber}</td>
                <td className="px-4 py-2">{row.values.name || <span className="text-stone-400">(kosong)</span>}</td>
                <td className="px-4 py-2">
                  <ul className="list-disc pl-4 text-red-700">
                    {row.errors.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ValidRows({ rows }) {
  // Baris yang akan disimpan tampil terbuka; baris "tidak berubah" hanya dihitung.
  const changed = rows.filter((r) => r.action !== "unchanged");
  return (
    <details open={changed.length > 0 && changed.length <= 50} className="rounded-lg border border-stone-200 bg-white">
      <summary className="cursor-pointer px-4 py-3 font-semibold text-stone-800">Baris yang akan disimpan ({changed.length})</summary>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-stone-500">
            <tr>
              <th className="px-4 py-2 font-medium">Baris</th>
              <th className="px-4 py-2 font-medium">Aksi</th>
              <th className="px-4 py-2 font-medium">ID</th>
              <th className="px-4 py-2 font-medium">Nama klien</th>
              <th className="px-4 py-2 font-medium">LS</th>
              <th className="px-4 py-2 font-medium">Kolom berubah</th>
            </tr>
          </thead>
          <tbody>
            {changed.map((row) => (
              <tr key={row.rowNumber} className="border-t border-stone-100 align-top">
                <td className="px-4 py-2 tabular-nums">{row.rowNumber}</td>
                <td className="px-4 py-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ACTION_TONES[row.action]}`}>{ACTION_LABELS[row.action]}</span>
                </td>
                <td className="px-4 py-2 tabular-nums">
                  {row.values.id ? (
                    <Link href={`/clients/${row.values.id}`} className="underline" target="_blank">
                      {row.values.id}
                    </Link>
                  ) : (
                    "-"
                  )}
                </td>
                <td className="px-4 py-2">{row.values.name}</td>
                <td className="px-4 py-2">{row.values.lembagaCode.toUpperCase()}</td>
                <td className="px-4 py-2 text-stone-600">{row.action === "update" ? row.changes.join(", ") : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function ConfirmStep({ mode, rows, createCount, updateCount }) {
  const [state, formAction] = useActionState(confirmImport, {});

  if (state.created !== undefined) {
    return (
      <p role="status" className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">
        Impor selesai: {state.created} klien baru, {state.updated} klien diperbarui.{" "}
        <Link href="/clients" className="font-medium underline">
          Lihat daftar klien
        </Link>
      </p>
    );
  }

  const parts = [createCount > 0 && `${createCount} klien baru`, updateCount > 0 && `perbarui ${updateCount} klien`].filter(Boolean);
  return (
    <form action={formAction} className="flex flex-col gap-3">
      {state.error && <Alert>{state.error}</Alert>}
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="rows" value={JSON.stringify(rows)} />
      <div>
        <PendingButton pendingText="Menyimpan..." className={buttonPrimary}>
          Simpan: {parts.join(", ")}
        </PendingButton>
      </div>
    </form>
  );
}

export default function ImportForm() {
  const [state, formAction] = useActionState(previewImport, {});
  const hasPreview = Array.isArray(state.valid);
  const mode = state.mode ?? "tambah";

  const toSave = hasPreview ? state.valid.filter((r) => r.action !== "unchanged") : [];
  const createCount = toSave.filter((r) => r.action === "create").length;
  const updateCount = toSave.length - createCount;
  const unchangedCount = hasPreview ? state.valid.length - toSave.length : 0;

  return (
    <div className="flex flex-col gap-5">
      {/* key: form dibuat ulang setelah pratinjau, supaya pilihan mode yang dikirim tetap terpilih. */}
      <form key={mode} action={formAction} className="flex flex-col gap-4 rounded-lg border border-stone-200 bg-white p-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium text-stone-700">Mode impor</legend>
          {MODES.map((option) => (
            <label key={option.value} className="flex items-start gap-2 text-sm">
              <input type="radio" name="mode" value={option.value} defaultChecked={option.value === mode} className="mt-1" />
              <span>
                <span className="font-medium text-stone-800">{option.label}</span>
                <span className="block text-xs text-stone-500">{option.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-stone-700">File Excel (.xlsx, maks 1 MB, maks 500 baris)</span>
          <input
            type="file"
            name="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            required
            className="text-sm file:mr-3 file:rounded-md file:border file:border-stone-300 file:bg-white file:px-3 file:py-1.5 file:text-sm"
          />
        </label>
        <div>
          <PendingButton pendingText="Membaca file..." className={buttonPrimary}>
            Pratinjau
          </PendingButton>
        </div>
        <p className="text-xs text-stone-500">Pratinjau belum menyimpan apa pun.</p>
      </form>

      {state.error && <Alert>{state.error}</Alert>}

      {hasPreview && (
        <>
          <p className="text-sm text-stone-700">
            <span className="font-medium">{state.fileName}</span> ({mode === "perbarui" ? "mode Perbarui" : "mode Tambah"}):{" "}
            {createCount} baru, {updateCount} diperbarui, {unchangedCount} tidak berubah, {state.invalid.length} gagal.
          </p>
          {state.invalid.length > 0 && <InvalidRows rows={state.invalid} />}
          {toSave.length > 0 && <ValidRows rows={state.valid} />}
          {toSave.length > 0 ? (
            // Hanya baris yang akan disimpan yang dikirim balik; server memvalidasinya ulang.
            // key: pratinjau baru = langkah konfirmasi baru (pesan lama hilang).
            <ConfirmStep
              key={JSON.stringify(toSave)}
              mode={mode}
              rows={toSave.map(({ rowNumber, values }) => ({ rowNumber, values }))}
              createCount={createCount}
              updateCount={updateCount}
            />
          ) : (
            <p className="text-sm text-stone-600">
              {state.invalid.length > 0 ? "Tidak ada baris yang bisa disimpan. Perbaiki file lalu unggah ulang." : "Tidak ada perubahan untuk disimpan."}
            </p>
          )}
        </>
      )}
    </div>
  );
}
