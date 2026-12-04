// Kerangka halaman setelah login: navigasi atas + isi halaman.
// Folder "(app)" adalah route group: tidak muncul di URL, hanya
// mengelompokkan halaman yang memakai layout yang sama.
import { requireUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import LogoutButton from "./LogoutButton";
import NavLinks from "./NavLinks";

export default async function AppLayout({ children }) {
  const user = await requireUser();

  // Menu Monitoring (khusus admin & pengawas) ditambahkan di Tahap 7.
  const links = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/clients", label: "Klien" },
  ];

  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-6 px-6 py-3">
          <span className="font-semibold text-stone-900">SertiPantau</span>
          <NavLinks links={links} />
          <div className="ml-auto flex items-center gap-3 text-sm text-stone-600">
            <span>
              {user.username} <span className="text-stone-400">({ROLE_LABELS[user.role]})</span>
            </span>
            <LogoutButton />
          </div>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col p-6">{children}</div>
    </>
  );
}
