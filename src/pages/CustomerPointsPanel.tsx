import React, { useEffect, useMemo, useState } from 'react';
import { accountRoleLabel } from '../config/accountRole';
import { activeStar, readLoyaltySettings, readWallet } from '../firebase/loyaltyService';
import {
  DEFAULT_LOYALTY_SETTINGS,
  LoyaltySettings,
  LoyaltyWallet,
  earnsLoyalty,
  nextStarGap,
  presentWallet,
  starForSpend,
} from '../lib/loyalty';
import { rupiah } from '../lib/money';
import type { UserProfile } from '../types/product';

function starLabel(level: number, ogTenths: number, otherTenths: number): string {
  if (!level) return 'Belum';
  const og = (ogTenths / 10).toLocaleString('id-ID');
  const other = (otherTenths / 10).toLocaleString('id-ID');
  return `Star ${level} · OG ${og}% · lain ${other}%`;
}

export const CustomerPointsPanel: React.FC<{ customers: UserProfile[] }> = ({ customers }) => {
  const [query, setQuery] = useState('');
  const [settings, setSettings] = useState<LoyaltySettings>(DEFAULT_LOYALTY_SETTINGS);
  const [wallets, setWallets] = useState<Record<string, LoyaltyWallet>>({});

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return customers.filter((person) => {
      if (!needle) return true;
      return [person.displayName, person.email, person.role, person.salesRepCode]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [customers, query]);

  const preview = import.meta.env.DEV && new URLSearchParams(window.location.search).get('contoh-cari') === '1';

  useEffect(() => {
    if (preview) return;
    readLoyaltySettings().then(setSettings).catch(() => undefined);
  }, [preview]);

  useEffect(() => {
    if (preview) {
      const sample: LoyaltyWallet = {
        points: 24,
        remainder: 40000,
        starLevel: 1,
        starOgTenths: 30,
        starOtherTenths: 20,
        starMonth: '2026-12',
        monthKey: '2026-12',
        monthBatterySpend: 1_400_000,
        monthOgSpend: 900_000,
        monthOtherSpend: 500_000,
        yearKey: 2026,
        ledger: [
          { orderId: 'ORD-CONTOH', at: '2026-12-02T03:00:00.000Z', earned: 2, redeemed: 0, remainder: 40000, accessoryPaid: 240000, batteryOg: 900000, batteryOther: 500000 },
          { orderId: 'ORD-TUKAR', at: '2026-11-20T03:00:00.000Z', earned: 0, redeemed: 10, remainder: 0, accessoryPaid: 0, batteryOg: 0, batteryOther: 0 },
        ],
      };
      setWallets(Object.fromEntries(filtered.slice(0, 40).map((person) => [person.uid, earnsLoyalty(person.role) ? sample : emptySafe()])));
      return;
    }
    let active = true;
    const slice = filtered.slice(0, 40);
    Promise.all(
      slice.map(async (person) => {
        const wallet = await readWallet(person.uid).catch(() => presentWallet({ ...emptySafe() }, settings.annualReset));
        return [person.uid, wallet] as const;
      })
    ).then((rows) => {
      if (!active) return;
      setWallets(Object.fromEntries(rows));
    });
    return () => {
      active = false;
    };
  }, [filtered, preview, settings.annualReset]);

  return (
    <section className="bg-slate-800/90 border border-amber-500/30 p-4 rounded-3xl space-y-3" data-screen="poin-pelanggan">
      <div>
        <h2 className="text-sm font-black text-white">Poin & Star pelanggan</h2>
        <p className="text-[11px] text-slate-400">Admin melihat semua. Sales hanya pelanggannya. Pelanggan tidak melihat akun lain.</p>
      </div>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Cari nama, email, peran, atau sales"
        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
      />
      {filtered.length === 0 && <p className="text-xs text-slate-400">Tidak ada pelanggan untuk pencarian ini.</p>}
      <div className="space-y-2">
        {filtered.slice(0, 40).map((person) => {
          const wallet = wallets[person.uid];
          const loyal = earnsLoyalty(person.role);
          const star = wallet ? activeStar(wallet) : { level: 0, ogTenths: 0, otherTenths: 0 };
          const projected = wallet ? starForSpend(wallet.monthBatterySpend, settings) : { level: 0 as const, ogTenths: 0, otherTenths: 0 };
          const gap = wallet ? nextStarGap(wallet.monthBatterySpend, settings) : null;
          return (
            <article key={person.uid} className="rounded-2xl bg-slate-900 border border-slate-700 p-3 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-black text-white truncate">{person.displayName || 'Tanpa nama'}</p>
                  <p className="text-[11px] text-slate-400 truncate">{person.email}</p>
                </div>
                <span className="shrink-0 text-[10px] font-bold text-amber-200">{accountRoleLabel(person.role)}</span>
              </div>
              <p className="text-[11px] text-slate-300">Sales: {person.salesRepCode || '—'}</p>
              {!loyal && <p className="text-[11px] text-slate-500">Akun ini tidak ikut Poin & Star.</p>}
              {loyal && wallet && (
                <>
                  <p className="text-xs text-white">Poin: <strong>{wallet.points}</strong> · sisa {rupiah(wallet.remainder)}</p>
                  <p className="text-[11px] text-slate-300">
                    Baterai bulan ini: OG {rupiah(wallet.monthOgSpend)} · lain {rupiah(wallet.monthOtherSpend)}
                  </p>
                  <p className="text-[11px] text-slate-300">Star bulan ini: {starLabel(star.level, star.ogTenths, star.otherTenths)}</p>
                  <p className="text-[11px] text-emerald-200">
                    Perkiraan bulan depan: {starLabel(projected.level, projected.ogTenths, projected.otherTenths)}
                    {gap ? ` · kurang ${rupiah(gap.target - wallet.monthBatterySpend)} ke Star ${gap.next}` : ''}
                  </p>
                  <ul className="space-y-1 pt-1">
                    {wallet.ledger.length === 0 && <li className="text-[11px] text-slate-500">Belum ada riwayat poin.</li>}
                    {wallet.ledger.slice().reverse().slice(0, 8).map((entry, index) => (
                      <li key={`${entry.orderId}-${index}`} className="text-[11px] text-slate-300">
                        {entry.orderId || 'Penyesuaian'} · dapat {entry.earned} · tukar {entry.redeemed} · sisa {rupiah(entry.remainder)}
                        {entry.batteryOg || entry.batteryOther ? ` · baterai OG ${rupiah(entry.batteryOg)} / lain ${rupiah(entry.batteryOther)}` : ''}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </article>
          );
        })}
      </div>
      {filtered.length > 40 && <p className="text-[11px] text-slate-500">Menampilkan 40 dari {filtered.length}. Persempit pencarian untuk yang lain.</p>}
    </section>
  );
};

function emptySafe(): LoyaltyWallet {
  return {
    points: 0,
    remainder: 0,
    starLevel: 0,
    starOgTenths: 0,
    starOtherTenths: 0,
    starMonth: '',
    monthKey: '',
    monthBatterySpend: 0,
    monthOgSpend: 0,
    monthOtherSpend: 0,
    yearKey: 0,
    ledger: [],
  };
}
