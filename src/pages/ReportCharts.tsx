import React from 'react';
import type { VisitClickReport } from '../lib/analyticsAggregate';

function jakartaHour(iso: string): number {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return 0;
  return new Date(time + 7 * 60 * 60 * 1000).getUTCHours();
}

export const ReportCharts: React.FC<{ report: VisitClickReport }> = ({ report }) => {
  const hours = Array.from({ length: 24 }, (_, hour) =>
    report.visitors.filter((visitor) => jakartaHour(visitor.lastSeen) === hour).length
  );
  const maxHour = Math.max(1, ...hours);
  const visits = report.totals.visits;
  const views = report.totals.clicksByType.product_view;
  const carts = report.totals.clicksByType.add_to_cart;
  const checkout = report.totals.clicksByType.whatsapp_checkout + report.totals.clicksByType.order;
  const funnel = [
    ['Kunjungan', visits],
    ['Lihat produk', views],
    ['Tambah keranjang', carts],
    ['Checkout / pesanan WA', checkout],
  ] as const;
  const maxDay = Math.max(1, ...report.days.map((day) => day.visits));

  return (
    <section className="space-y-3">
      <div className="rounded-3xl border border-slate-700 bg-slate-800/80 p-3 space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Kunjungan per hari</h2>
        {report.days.slice(0, 14).map((day) => (
          <div key={day.date} className="grid grid-cols-[72px_1fr_auto] gap-2 items-center text-[11px]">
            <span className="text-slate-300">{day.date.slice(5)}</span>
            <span className="h-2 rounded-full bg-slate-700 overflow-hidden">
              <span className="block h-2 bg-blue-400" style={{ width: `${Math.max(4, (day.visits / maxDay) * 100)}%` }} />
            </span>
            <span className="text-slate-200">{day.visits} kunjungan · {day.people} orang</span>
          </div>
        ))}
      </div>
      <div className="rounded-3xl border border-slate-700 bg-slate-800/80 p-3 space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Jam sibuk (WIB)</h2>
        <div className="flex items-end gap-1 h-24">
          {hours.map((count, hour) => (
            <div key={hour} className="flex-1 flex flex-col items-center justify-end h-full" title={`${hour}:00 · ${count}`}>
              <span className="w-full rounded-t bg-emerald-400" style={{ height: `${Math.max(count ? 8 : 0, (count / maxHour) * 100)}%` }} />
            </div>
          ))}
        </div>
        <p className="text-[10px] text-slate-500">Tiap batang adalah jam 0–23 WIB dari waktu terakhir pengunjung tercatat.</p>
      </div>
      <div className="rounded-3xl border border-slate-700 bg-slate-800/80 p-3 space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Corong belanja</h2>
        {funnel.map(([label, value], index) => {
          const previous = index === 0 ? value : funnel[index - 1][1];
          const rate = previous > 0 ? Math.round((value / previous) * 100) : 0;
          return (
            <div key={label} className="flex items-center justify-between text-xs">
              <span className="text-slate-200">{label}</span>
              <span className="font-bold text-white">{value}{index > 0 ? ` · ${rate}%` : ''}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
};
