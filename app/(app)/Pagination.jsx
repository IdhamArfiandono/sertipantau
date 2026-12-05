// Navigasi halaman tabel (Klien, Monitoring): Sebelumnya, nomor halaman
// dengan "…" untuk bagian yang dilewati, dan Berikutnya. Server Component:
// setiap tombol adalah link biasa, jadi filter di URL ikut terbawa.
import Link from "next/link";
import { GAP, pageItems } from "@/lib/pagination";

const baseClass = "inline-flex min-w-9 justify-center rounded-md border px-3 py-1.5";
const linkClass = `${baseClass} border-stone-300 bg-white hover:bg-stone-100`;
const currentClass = `${baseClass} border-stone-900 bg-stone-900 font-medium text-white`;

/**
 * @param {object} props
 * @param {number} props.page halaman aktif
 * @param {number} props.totalPages
 * @param {(page: number) => string} props.hrefFor URL untuk nomor halaman tertentu
 * @param {React.ReactNode} props.summary teks di kiri, mis. "120 klien · halaman 1 dari 6"
 */
export default function Pagination({ page, totalPages, hrefFor, summary }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-stone-600">
      <span>{summary}</span>
      {totalPages > 1 && (
        <nav aria-label="Halaman" className="flex flex-wrap items-center gap-1">
          {page > 1 && (
            <Link href={hrefFor(page - 1)} className={linkClass}>
              Sebelumnya
            </Link>
          )}
          {pageItems(page, totalPages).map((item, i) =>
            item === GAP ? (
              <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-stone-400">
                …
              </span>
            ) : item === page ? (
              <span key={item} aria-current="page" className={currentClass}>
                {item}
              </span>
            ) : (
              <Link key={item} href={hrefFor(item)} aria-label={`Halaman ${item}`} className={linkClass}>
                {item}
              </Link>
            ),
          )}
          {page < totalPages && (
            <Link href={hrefFor(page + 1)} className={linkClass}>
              Berikutnya
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
