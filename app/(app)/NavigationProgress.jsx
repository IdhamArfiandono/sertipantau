"use client";

// Garis progres di bagian paling atas layar selama pindah halaman.
// App Router tidak punya event "mulai navigasi", jadi komponen ini mendengarkan
// klik link internal dan submit form GET. Garis hilang sendiri saat URL berubah
// (pathname/searchParams berbeda dari URL saat diklik).
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// Jaga-jaga: kalau navigasi gagal atau dibatalkan, garis tidak tampil selamanya.
const MAX_VISIBLE_MS = 15_000;

function currentKey() {
  return `${window.location.pathname}${window.location.search}`;
}

function keyOf(url) {
  return `${url.pathname}${url.search}`;
}

/** URL tujuan dari klik link, atau null jika bukan navigasi internal biasa. */
function linkTarget(event) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return null;
  const url = new URL(anchor.href, window.location.href);
  return url.origin === window.location.origin ? url : null;
}

/** URL tujuan dari submit form GET (mis. form filter), atau null. */
function formTarget(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || form.method.toLowerCase() !== "get") return null;
  const url = new URL(form.action || window.location.href, window.location.href);
  url.search = new URLSearchParams(new FormData(form, event.submitter)).toString();
  return url.origin === window.location.origin ? url : null;
}

export default function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}${searchParams.size ? `?${searchParams}` : ""}`;

  // URL saat navigasi dimulai. Garis tampil selama URL aktif masih sama dengan ini.
  const [startedFrom, setStartedFrom] = useState(null);
  const timer = useRef(null);
  const visible = startedFrom !== null && startedFrom === routeKey;

  // Tanda di <html> supaya CSS bisa memudarkan isi halaman lama selama memuat.
  useEffect(() => {
    if (!visible) return;
    document.documentElement.dataset.navigating = "true";
    return () => delete document.documentElement.dataset.navigating;
  }, [visible]);

  useEffect(() => {
    function start(url) {
      if (!url || keyOf(url) === currentKey()) return; // tujuan sama, tidak ada navigasi
      setStartedFrom(currentKey());
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setStartedFrom(null), MAX_VISIBLE_MS);
    }
    const onClick = (event) => start(linkTarget(event));
    // Hanya form GET. Form Server Action (POST, mis. simpan/hapus) punya
    // tombol dengan status "Menyimpan..." sendiri.
    const onSubmit = (event) => start(formTarget(event));
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      clearTimeout(timer.current);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-x-0 top-0 z-50 h-1 overflow-hidden transition-opacity duration-200 ${
        visible ? "opacity-100 delay-150" : "opacity-0"
      }`}
    >
      {visible && <div className="nav-progress-bar h-full w-1/3 bg-amber-500" />}
    </div>
  );
}
