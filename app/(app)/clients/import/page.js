import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import ImportForm from "./ImportForm";

export const metadata = { title: "Impor Klien | SertiPantau" };

export default async function ImportClientsPage() {
  await requireRole(["admin", "pengawas"]);

  return (
    <main className="flex flex-col gap-5">
      <div>
        <Link href="/clients" className="text-sm text-stone-500 hover:text-stone-800">
          ← Daftar klien
        </Link>
        <h1 className="mt-1 text-2xl font-semibold text-stone-900">Impor Klien dari Excel</h1>
        <p className="mt-1 text-sm text-stone-600">
          Isi sheet pertama template, satu klien per baris. Baris yang valid bisa disimpan walaupun ada baris lain yang gagal.
          Jadwal penilikan dibuat otomatis dari tanggal terbit.
        </p>
      </div>

      <a
        href="/clients/import/template"
        download
        className="w-fit rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50"
      >
        Unduh template (.xlsx)
      </a>

      <ImportForm />
    </main>
  );
}
