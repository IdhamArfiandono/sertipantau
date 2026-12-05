// Kerangka halaman setelah login: sidebar di kiri (di layar kecil menjadi bar atas)
// dan isi halaman di kanan. Folder "(app)" adalah route group: tidak muncul di URL,
// hanya mengelompokkan halaman yang memakai layout yang sama.
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { ROLES, ROLE_LABELS, canReviewResolution } from "@/lib/auth/permissions";
import { expiringClientsWhere } from "@/lib/clients/expiry";
import { notificationsWhere } from "@/lib/monitoring/warnings";
import { todayKey } from "@/lib/today";
import prisma from "@/lib/prisma";
import LogoutButton from "./LogoutButton";
import NavigationProgress from "./NavigationProgress";
import NavLinks from "./NavLinks";

export default async function AppLayout({ children }) {
  const user = await requireUser();

  const isStaff = user.role === ROLES.ADMIN || user.role === ROLES.PENGAWAS;
  // Angka badge sidebar, diambil paralel:
  // - sertifikat klien aktif yang segera/sudah kedaluwarsa (rule 5.7), per LS untuk akun lembaga;
  // - pengajuan tindak lanjut yang menunggu persetujuan (hanya untuk admin);
  // - teguran yang belum dibaca (hanya untuk akun lembaga, LS-nya sendiri).
  const isLembaga = user.role === ROLES.LEMBAGA;
  const [expiring, pending, unreadWarnings] = await Promise.all([
    prisma.client.count({ where: expiringClientsWhere(user, todayKey()) }),
    canReviewResolution(user.role) ? prisma.resolution.count({ where: { status: "diajukan" } }) : 0,
    isLembaga ? prisma.warning.count({ where: notificationsWhere(user, { unreadOnly: true }) }) : 0,
  ]);

  const links = [
    {
      href: "/dashboard",
      label: "Dashboard",
      icon: "dashboard",
      badge: expiring > 0 ? { count: expiring, title: `${expiring} sertifikat segera atau sudah kedaluwarsa` } : null,
    },
    { href: "/clients", label: "Klien", icon: "clients" },
  ];
  if (isLembaga) {
    links.push({
      href: "/notifications",
      label: "Pemberitahuan",
      icon: "notifications",
      badge: unreadWarnings > 0 ? { count: unreadWarnings, title: `${unreadWarnings} teguran belum dibaca` } : null,
    });
  }
  if (isStaff) {
    links.push({
      href: "/monitoring",
      label: "Monitoring",
      icon: "monitoring",
      badge: pending > 0 ? { count: pending, title: `${pending} pengajuan menunggu persetujuan` } : null,
    });
  }

  return (
    <div className="flex flex-1 flex-col md:flex-row">
      {/* Suspense: NavigationProgress membaca useSearchParams */}
      <Suspense fallback={null}>
        <NavigationProgress />
      </Suspense>
      <aside className="flex shrink-0 flex-col gap-4 bg-stone-900 px-4 py-4 text-stone-300 md:sticky md:top-0 md:h-screen md:w-60 md:gap-6 md:py-6">
        <div className="px-2">
          <p className="text-lg font-semibold text-white">SertiPantau</p>
          <p className="text-xs text-stone-400">Sertifikasi Kopi Lestari</p>
        </div>

        <NavLinks links={links} />

        <div className="flex items-center justify-between gap-2 border-t border-stone-700 px-2 pt-4 md:mt-auto md:flex-col md:items-stretch">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">{user.username}</p>
            <p className="text-xs text-stone-400">{ROLE_LABELS[user.role]}</p>
          </div>
          <LogoutButton />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col p-6 md:p-8">
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}
