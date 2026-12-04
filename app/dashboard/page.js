// Dashboard sementara untuk Tahap 4: menampilkan siapa yang login.
// Isi dashboard (kartu, grafik, tabel) dikerjakan di Tahap 6.
import { requireUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import prisma from "@/lib/prisma";
import LogoutButton from "../LogoutButton";

export const metadata = { title: "Dashboard | SertiPantau" };

export default async function DashboardPage({ searchParams }) {
  const user = await requireUser();
  const { ditolak } = await searchParams;

  const lembaga = user.lembagaId
    ? await prisma.lembaga.findUnique({ where: { id: user.lembagaId }, select: { name: true } })
    : null;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-stone-900">Dashboard</h1>
        <LogoutButton />
      </header>

      {ditolak && (
        <p role="alert" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Anda tidak memiliki akses ke halaman tersebut.
        </p>
      )}

      <section className="rounded-xl border border-stone-200 bg-white p-6">
        <p className="text-stone-700">
          Masuk sebagai <strong>{user.username}</strong> ({ROLE_LABELS[user.role]})
          {lembaga && (
            <>
              {" "}
              untuk <strong>{lembaga.name}</strong>
            </>
          )}
          .
        </p>
      </section>
    </main>
  );
}
