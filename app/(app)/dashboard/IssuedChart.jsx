"use client";

// Grafik batang sertifikat terbit per bulan. Client Component karena
// Recharts menggambar di browser (butuh ukuran layar dan interaksi hover).
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const BAR_COLOR = "#257de0";
const TEXT_SECONDARY = "#78716c"; // stone-500
const GRID = "#e7e5e4"; // stone-200

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function ChartTooltip({ active, payload, year }) {
  if (!active || !payload?.length) return null;
  const { month, count } = payload[0].payload;
  return (
    <div className="rounded-md border border-stone-200 bg-white px-3 py-2 text-sm shadow-sm">
      <p className="text-stone-500">
        {MONTH_NAMES[month - 1]} {year}
      </p>
      <p className="font-medium text-stone-900">{count} sertifikat terbit</p>
    </div>
  );
}

/** @param {{ data: { month: number, label: string, count: number }[], year: number }} props */
export default function IssuedChart({ data, year }) {
  const total = data.reduce((sum, m) => sum + m.count, 0);

  return (
    <div>
      <div className="h-64" role="img" aria-label={`Grafik sertifikat terbit per bulan tahun ${year}, total ${total}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: GRID }}
              tick={{ fill: TEXT_SECONDARY, fontSize: 12 }}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fill: TEXT_SECONDARY, fontSize: 12 }}
            />
            <Tooltip content={<ChartTooltip year={year} />} cursor={{ fill: "#f5f5f4" }} />
            <Bar dataKey="count" fill={BAR_COLOR} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              <LabelList
                dataKey="count"
                position="top"
                fill="#44403c"
                fontSize={12}
                formatter={(value) => (value > 0 ? value : "")}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-stone-500 hover:text-stone-800">Lihat sebagai tabel</summary>
        <table className="mt-2 w-full max-w-xs text-left">
          <thead className="text-stone-500">
            <tr>
              <th className="py-1 font-medium">Bulan</th>
              <th className="py-1 text-right font-medium">Terbit</th>
            </tr>
          </thead>
          <tbody>
            {data.map((m) => (
              <tr key={m.month} className="border-t border-stone-100">
                <td className="py-1">{MONTH_NAMES[m.month - 1]}</td>
                <td className="py-1 text-right tabular-nums">{m.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
