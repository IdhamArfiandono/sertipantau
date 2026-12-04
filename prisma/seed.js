// Entry point `prisma db seed`. Logika sebenarnya ada di lib/seed/seedDatabase.js
// supaya bisa dipakai ulang oleh endpoint reset demo.
import { PrismaClient } from "@prisma/client";
import { seedDatabase } from "../lib/seed/seedDatabase.js";

const prisma = new PrismaClient();

try {
  const summary = await seedDatabase(prisma);
  console.log("Seed selesai:", summary);
} catch (error) {
  console.error("Seed gagal:", error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
