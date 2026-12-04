export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <span className="rounded-full bg-amber-100 px-3 py-1 text-sm text-amber-800">
        Mode demo: data fiktif
      </span>
      <h1 className="text-3xl font-semibold text-stone-900">SertiPantau</h1>
      <p className="max-w-md text-stone-600">
        Monitoring kepatuhan Lembaga Sertifikasi untuk skema fiktif
        Sertifikasi Kopi Lestari.
      </p>
    </main>
  );
}
