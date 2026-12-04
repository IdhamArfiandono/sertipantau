// Tampilan sementara saat pindah halaman (konvensi file loading.js Next.js).
// Next.js membungkus halaman di folder ini dengan <Suspense>, lalu menampilkan
// komponen ini selama data halaman tujuan diambil dari server.
// Sidebar tetap tampil karena berada di layout, bukan di halaman.
import Spinner from "./Spinner";

function Block({ className }) {
  return <div className={`rounded-xl bg-stone-200 ${className}`} />;
}

export default function Loading() {
  return (
    <div className="flex flex-col gap-6">
      <p role="status" className="flex items-center gap-2 text-sm text-stone-600">
        <Spinner />
        Memuat halaman...
      </p>
      <div className="flex animate-pulse flex-col gap-6 motion-reduce:animate-none" aria-hidden="true">
        <Block className="h-8 w-56" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Block className="h-24" />
          <Block className="h-24" />
          <Block className="h-24" />
          <Block className="h-24" />
        </div>
        <Block className="h-72" />
      </div>
    </div>
  );
}
