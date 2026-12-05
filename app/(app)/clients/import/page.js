import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import ImportForm from "./ImportForm";

export const metadata = { title: "Impor Klien | SertiPantau" };

// Server Action di halaman ini memakai batas waktu ini. Impor maks 500 baris,
// dan mode Perbarui menulis per klien, jadi beri ruang lebih dari bawaan.
export const maxDuration = 60;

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
          Pakai template kosong untuk klien baru, atau file hasil <span className="font-medium">Export</span> di daftar klien
          untuk memperbarui klien yang sudah ada. Impor tidak pernah menghapus klien; klien yang sudah tidak ada diubah
          statusnya menjadi Cabut.
        </p>
      </div>

      <a
        href="/clients/import/template"
        download
        className="w-fit rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50"
      >
        Unduh template kosong (.xlsx)
      </a>

      <ImportForm />
    </main>
  );
}
