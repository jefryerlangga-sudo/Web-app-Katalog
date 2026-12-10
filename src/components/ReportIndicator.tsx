import React, { useEffect, useState } from 'react';
import { listOrdersBetween, listOrdersForSales } from '../firebase/ordersService';
import { listAnalyticsDays, readSalesTarget, saveSalesTarget } from '../firebase/reportsService';
import { addDays, inclusiveDays, jakartaDate, jakartaDayBounds, summarizeDays } from '../lib/analyticsAggregate';
import { jakartaMonth } from '../lib/loyalty';
import { rupiah } from '../lib/money';
import type { Order } from '../types/product';

export function previousWindow(start: string, end: string): { start: string; end: string } {
  const days = Math.max(1, inclusiveDays(start, end));
  const prevEnd = addDays(start, -1);
  return { start: addDays(prevEnd, -(days - 1)), end: prevEnd };
}

export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

export function formatSignedPercent(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

function wibClock(date = new Date()): string {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return `${String(shifted.getUTCHours()).padStart(2, '0')}:${String(shifted.getUTCMinutes()).padStart(2, '0')}`;
}

function monthBounds(now = new Date()): { start: string; end: string } {
  const key = jakartaMonth(now);
  return { start: `${key}-01`, end: jakartaDate(now) };
}

export function activeSales(orders: Order[], start: string, end: string): number {
  return orders.reduce((sum, order) => {
    if (order.status === 'cancelled') return sum;
    const day = jakartaDate(new Date(order.createdAt));
    if (!day || day < start || day > end) return sum;
    return sum + Math.max(0, order.total || 0);
  }, 0);
}

function Gauge({ percent }: { percent: number }) {
  const shown = Math.max(0, Math.min(100, percent));
  const angle = Math.PI * (1 - shown / 100);
  const cx = 60 + 42 * Math.cos(angle);
  const cy = 58 - 42 * Math.sin(angle);
  const colors = ['#f43f5e', '#f97316', '#facc15', '#22c55e'];
  return (
    <svg viewBox="0 0 120 72" className="w-full h-16" role="img" aria-label={`Pencapaian target ${Math.round(percent)} persen`}>
      {colors.map((color, index) => {
        const start = Math.PI * (1 - index / 4);
        const end = Math.PI * (1 - (index + 1) / 4);
        const x1 = 60 + 42 * Math.cos(start);
        const y1 = 58 - 42 * Math.sin(start);
        const x2 = 60 + 42 * Math.cos(end);
        const y2 = 58 - 42 * Math.sin(end);
        return (
          <path
            key={color}
            d={`M ${x1} ${y1} A 42 42 0 0 1 ${x2} ${y2}`}
            fill="none"
            stroke={color}
            strokeWidth="8"
            strokeLinecap="butt"
          />
        );
      })}
      <circle cx={cx} cy={cy} r="6" fill="#fff" stroke="#0f172a" strokeWidth="2" />
      <text x="60" y="54" textAnchor="middle" fill="#fff" fontSize="16" fontWeight="800">
        {Number.isFinite(percent) ? Math.round(percent) : '—'}
      </text>
    </svg>
  );
}

function DeltaPill({ delta }: { delta: number | null }) {
  if (delta == null) {
    return <span className="inline-block mt-1 rounded-full bg-slate-600 px-2 py-0.5 text-[10px] font-bold text-white">baru</span>;
  }
  const up = delta >= 0;
  return (
    <span className={`inline-block mt-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${up ? 'bg-emerald-500' : 'bg-rose-500'}`}>
      {formatSignedPercent(delta)}
    </span>
  );
}

export const ReportIndicator: React.FC<{
  example?: boolean;
  salesCode?: string;
  range: { start: string; end: string };
  visits: number | null;
  sales: number | null;
  canEditTarget?: boolean;
}> = ({ example = false, salesCode = '', range, visits, sales, canEditTarget = false }) => {
  const [previousVisits, setPreviousVisits] = useState<number | null>(example ? 0 : null);
  const [previousSales, setPreviousSales] = useState<number | null>(example ? 0 : null);
  const [monthSales, setMonthSales] = useState<number | null>(example ? sales : null);
  const [target, setTarget] = useState(example ? 10_000_000 : 0);
  const [draft, setDraft] = useState('');
  const [updated, setUpdated] = useState(() => wibClock());

  useEffect(() => {
    if (!example) return;
    const currentVisits = visits ?? 0;
    const currentSales = sales ?? 0;
    setPreviousVisits(Math.max(1, Math.round(currentVisits * 0.78)));
    setPreviousSales(Math.max(1, Math.round(currentSales * 1.42)));
    setMonthSales(currentSales);
    setTarget(10_000_000);
    setUpdated(wibClock());
  }, [example, visits, sales]);

  useEffect(() => {
    if (example) return;
    let active = true;
    const prev = previousWindow(range.start, range.end);
    const month = monthBounds();
    const loadVisits = listAnalyticsDays(prev.start, prev.end, salesCode || undefined)
      .then((docs) => summarizeDays(docs, prev).totals.visits)
      .catch(() => 0);
    const monthIso = jakartaDayBounds(month.start, month.end);
    const prevIso = jakartaDayBounds(prev.start, prev.end);
    const loadOrders = (salesCode
      ? listOrdersForSales(salesCode)
      : listOrdersBetween(monthIso.startIso, monthIso.endIso).then((page) => page.orders)
    ).catch(() => [] as Order[]);
    const loadPrevOrders = salesCode
      ? Promise.resolve(null)
      : listOrdersBetween(prevIso.startIso, prevIso.endIso)
          .then((page) => page.orders)
          .catch(() => [] as Order[]);
    const loadTarget = readSalesTarget().catch(() => 0);
    Promise.all([loadVisits, loadOrders, loadPrevOrders, loadTarget]).then(([prevVisits, orders, prevOrders, storedTarget]) => {
      if (!active) return;
      setPreviousVisits(prevVisits);
      setMonthSales(activeSales(orders, month.start, month.end));
      setPreviousSales(activeSales(prevOrders ?? orders, prev.start, prev.end));
      setTarget(storedTarget);
      setDraft(storedTarget ? String(storedTarget) : '');
      setUpdated(wibClock());
    });
    return () => {
      active = false;
    };
  }, [example, range.start, range.end, salesCode]);

  const visitDelta = visits == null || previousVisits == null ? null : percentChange(visits, previousVisits);
  const salesDelta = sales == null || previousSales == null ? null : percentChange(sales, previousSales);
  const ratio = target > 0 && monthSales != null ? (monthSales / target) * 100 : 0;

  return (
    <section className="rounded-2xl bg-[#0E1726] text-white p-4 shadow-lg" data-screen="indikator-laporan">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-black tracking-tight">Ringkasan Penjualan</h2>
          <p className="text-xs text-slate-400 mt-0.5">Updated {updated}</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <article className="rounded-2xl bg-[#162033] p-2.5 min-w-0">
          <p className="text-sm font-bold text-slate-300">Target</p>
          <Gauge percent={ratio} />
          {canEditTarget && (
            <label className="block text-[10px] text-slate-400">
              Target bulan (Rp)
              <input
                type="number"
                min={0}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={() => {
                  const next = Math.max(0, Math.floor(Number(draft) || 0));
                  setTarget(next);
                  void saveSalesTarget(next);
                }}
                className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-[11px] text-white"
              />
            </label>
          )}
        </article>
        <article className="rounded-2xl bg-[#162033] p-2.5 min-w-0">
          <p className="text-sm font-bold text-slate-300">Kunjungan</p>
          <p className="mt-2 text-xl font-black tabular-nums">{visits == null ? '—' : visits.toLocaleString('id-ID')}</p>
          <DeltaPill delta={visitDelta} />
        </article>
        <article className="rounded-2xl bg-[#162033] p-2.5 min-w-0">
          <p className="text-sm font-bold text-slate-300">Penjualan</p>
          <p className="mt-2 text-sm font-black leading-tight tabular-nums">{sales == null ? '—' : rupiah(sales)}</p>
          <DeltaPill delta={salesDelta} />
        </article>
      </div>
    </section>
  );
};
