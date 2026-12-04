// Auth.js lengkap: konfigurasi ringan + provider Credentials (username/password).
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import authConfig from "@/auth.config";
import prisma from "@/lib/prisma";
import { isValidRole, ROLES } from "@/lib/auth/permissions";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        username: { label: "Username" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const username = typeof credentials?.username === "string" ? credentials.username.trim() : "";
        const password = typeof credentials?.password === "string" ? credentials.password : "";
        if (!username || !password) return null;

        const user = await prisma.user.findUnique({ where: { username } });
        if (!user) return null;

        const passwordOk = await bcrypt.compare(password, user.passwordHash);
        if (!passwordOk) return null;

        // Fail closed: role tidak dikenal atau akun lembaga tanpa LS tidak boleh masuk.
        if (!isValidRole(user.role)) return null;
        if (user.role === ROLES.LEMBAGA && !user.lembagaId) return null;

        return {
          id: String(user.id),
          username: user.username,
          role: user.role,
          lembagaId: user.lembagaId,
        };
      },
    }),
  ],
});
