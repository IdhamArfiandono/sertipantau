"use client";

// Langkah 1 (unggah + pratinjau) dan langkah 2 (konfirmasi simpan) impor klien.
// Semua validasi terjadi di server; komponen ini hanya menampilkan hasilnya.
import Link from "next/link";
import { useActionState } from "react";
import PendingButton from "../../PendingButton";
import { confirmImport, previewImport } from "./actions";

const buttonPrimary = "rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700";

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
  return (
    <details className="rounded-lg border border-stone-200 bg-white">
      <summary className="cursor-pointer px-4 py-3 font-semibold text-stone-800">Baris valid ({rows.length})</summary>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-stone-500">
            <tr>
              <th className="px-4 py-2 font-medium">Baris</th>
              <th className="px-4 py-2 font-medium">Nama klien</th>
              <th className="px-4 py-2 font-medium">LS</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium">No. sertifikat</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.rowNumber} className="border-t border-stone-100">
                <td className="px-4 py-2 tabular-nums">{row.rowNumber}</td>
                <td className="px-4 py-2">{row.values.name}</td>
                <td className="px-4 py-2">{row.values.lembagaCode.toUpperCase()}</td>
                <td className="px-4 py-2">{row.values.status}</td>
                <td className="px-4 py-2 font-mono text-xs">{row.values.certificateNumber || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function ConfirmStep({ rows }) {
  const [state, formAction] = useActionState(confirmImport, {});

  if (state.saved) {
    return (
      <p role="status" className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">
        {state.saved} klien berhasil diimpor.{" "}
        <Link href="/clients" className="font-medium underline">
          Lihat daftar klien
        </Link>
      </p>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {state.error && <Alert>{state.error}</Alert>}
      <input type="hidden" name="rows" value={JSON.stringify(rows)} />
      <div>
        <PendingButton pendingText="Menyimpan..." className={buttonPrimary}>
          Simpan {rows.length} baris valid
        </PendingButton>
      </div>
    </form>
  );
}

export default function ImportForm() {
  const [state, formAction] = useActionState(previewImport, {});
  const hasPreview = Array.isArray(state.valid);

  return (
    <div className="flex flex-col gap-5">
      <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-stone-200 bg-white p-4">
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
            <span className="font-medium">{state.fileName}</span>: {state.valid.length} baris valid, {state.invalid.length} baris gagal.
          </p>
          {state.invalid.length > 0 && <InvalidRows rows={state.invalid} />}
          {state.valid.length > 0 && <ValidRows rows={state.valid} />}
          {state.valid.length > 0 ? (
            // key: pratinjau baru = langkah konfirmasi baru (pesan lama hilang).
            <ConfirmStep key={JSON.stringify(state.valid)} rows={state.valid} />
          ) : (
            <p className="text-sm text-stone-600">Tidak ada baris yang bisa disimpan. Perbaiki file lalu unggah ulang.</p>
          )}
        </>
      )}
    </div>
  );
}
