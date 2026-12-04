// Konfigurasi Auth.js yang ringan: tanpa Prisma dan tanpa bcrypt,
// supaya bisa dipakai di proxy.js. Provider login ada di auth.js.
import { canAccessPath, isPublicPath } from "@/lib/auth/permissions";

const authConfig = {
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 }, // 8 jam
  // Aplikasi selalu berjalan di belakang proxy Vercel (atau localhost),
  // jadi header Host bisa dipercaya. Tanpa ini Auth.js bisa menolak dengan
  // error "UntrustedHost".
  trustHost: true,
  pages: { signIn: "/login" },
  providers: [],
  callbacks: {
    // Saat login berhasil, simpan data yang dibutuhkan otorisasi ke token JWT.
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.username = user.username;
        token.role = user.role;
        token.lembagaId = user.lembagaId;
      }
      return token;
    },
    // Salin dari token ke objek session yang dibaca aplikasi.
    session({ session, token }) {
      session.user = {
        id: token.id,
        username: token.username,
        name: token.username,
        role: token.role,
        lembagaId: token.lembagaId ?? null,
      };
      return session;
    },
    // Dipanggil proxy.js untuk setiap request: lapis pertama otorisasi.
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const user = auth?.user;
      const isApi = pathname.startsWith("/api/");

      if (isPublicPath(pathname)) {
        if (user && pathname === "/login") {
          return Response.redirect(new URL("/dashboard", request.nextUrl));
        }
        return true;
      }

      if (!user) {
        // Halaman: false = dialihkan ke /login. API: balas 401.
        return isApi ? Response.json({ error: "Belum login" }, { status: 401 }) : false;
      }

      if (!canAccessPath(user.role, pathname)) {
        return isApi
          ? Response.json({ error: "Akses ditolak" }, { status: 403 })
          : Response.redirect(new URL("/dashboard?ditolak=1", request.nextUrl));
      }

      return true;
    },
  },
};

export default authConfig;
