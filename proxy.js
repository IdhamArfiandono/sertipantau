// Proxy (dulu "middleware" di Next.js versi lama): lapis pertama otorisasi.
// Berjalan sebelum halaman dirender. Aturan aksesnya ada di
// callbacks.authorized (auth.config.js) yang memakai lib/auth/permissions.js.
import NextAuth from "next-auth";
import authConfig from "@/auth.config";

const { auth } = NextAuth(authConfig);

export default auth;

export const config = {
  // Lewati file statis dan endpoint Auth.js sendiri.
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico).*)"],
};
