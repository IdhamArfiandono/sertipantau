// Label berwarna kecil untuk status. Warna mengikuti SPEC 5.5
// (merah/kuning/biru untuk pelanggaran penilikan).
const TONES = {
  hijau: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  kuning: "bg-amber-50 text-amber-800 ring-amber-200",
  oranye: "bg-orange-50 text-orange-700 ring-orange-200",
  merah: "bg-red-50 text-red-700 ring-red-200",
  biru: "bg-sky-50 text-sky-700 ring-sky-200",
  abu: "bg-stone-100 text-stone-600 ring-stone-200",
};

export default function Badge({ tone = "abu", children }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone]}`}>
      {children}
    </span>
  );
}
