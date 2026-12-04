import { PrismaClient } from "@prisma/client";

// Satu instance PrismaClient untuk seluruh aplikasi.
// Saat development, hot reload me-load ulang modul ini berkali-kali;
// menyimpannya di globalThis mencegah koneksi database baru tiap reload.
const globalForPrisma = globalThis;

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;
