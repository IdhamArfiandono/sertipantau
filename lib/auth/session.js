// Lapis kedua otorisasi: dipanggil di halaman server, Route Handler, dan
// Server Action. Jangan mengandalkan proxy saja.
import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isValidRole } from "@/lib/auth/permissions";

/** User yang sedang login, atau null. */
export async function getCurrentUser() {
  const session = await auth();
  const user = session?.user;
  return user && isValidRole(user.role) ? user : null;
}

/** Untuk halaman: wajib login, kalau tidak dialihkan ke /login. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Untuk halaman: wajib salah satu role, kalau tidak dialihkan ke dashboard. */
export async function requireRole(roles) {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/dashboard?ditolak=1");
  return user;
}

/**
 * Untuk Route Handler: mengembalikan { user } atau { response } berisi 401/403.
 * Contoh:
 *   const { user, response } = await requireApiUser(["admin"]);
 *   if (response) return response;
 */
export async function requireApiUser(roles) {
  const user = await getCurrentUser();
  if (!user) return { response: Response.json({ error: "Belum login" }, { status: 401 }) };
  if (roles && !roles.includes(user.role)) {
    return { response: Response.json({ error: "Akses ditolak" }, { status: 403 }) };
  }
  return { user };
}
