import { redirect } from "next/navigation";

// Halaman utama langsung ke dashboard. Pengguna yang belum login
// akan dialihkan ke /login oleh proxy.
export default function Home() {
  redirect("/dashboard");
}
