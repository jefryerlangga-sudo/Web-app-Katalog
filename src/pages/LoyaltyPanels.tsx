import React, { useEffect, useState } from 'react';
import { useCatalog } from '../context/CatalogContext';
import { DEFAULT_LOYALTY_SETTINGS, LoyaltySettings, nextStarGap } from '../lib/loyalty';
import { activeStar, readLoyaltySettings, readWallet, saveLoyaltySettings, saveWallet } from '../firebase/loyaltyService';

export const LoyaltyCustomer: React.FC<{ preview?: { points: number; level: number; spend: number } }> = ({ preview }) => {
  const { user, priceTier } = useCatalog();
  const [settings, setSettings] = useState(DEFAULT_LOYALTY_SETTINGS);
  const [points, setPoints] = useState(preview?.points ?? 0);
  const [level, setLevel] = useState(preview?.level ?? 0);
  const [spend, setSpend] = useState(preview?.spend ?? 0);

  useEffect(() => {
    if (preview || !user || priceTier !== 'grosir') return;
    readLoyaltySettings().then(setSettings);
    readWallet(user.uid).then((wallet) => {
      const star = activeStar(wallet);
      setPoints(wallet.points);
      setLevel(star.level);
      setSpend(wallet.monthBatterySpend);
    });
  }, [user, priceTier, preview]);

  if (!preview && priceTier !== 'grosir') {
    return <p className="text-xs text-slate-500">Poin dan Star saat ini untuk akun toko (Grosir) yang sudah disetujui.</p>;
  }
  const gap = nextStarGap(spend, settings);
  return (
    <section className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2">
      <h2 className="text-sm font-black text-slate-900">Poin & Star</h2>
      <p className="text-xs text-slate-600">Poin Aksesoris: <strong>{points}</strong> · 1 poin = Rp{settings.pointValue.toLocaleString('id-ID')} · tukar minimal {settings.redeemMin}</p>
      <p className="text-xs text-slate-600">Star Baterai bulan ini: <strong>{level === 0 ? 'Belum' : `Star ${level}`}</strong></p>
      {gap && <p className="text-[11px] text-slate-500">Menuju Star {gap.next}: Rp{(gap.target - spend).toLocaleString('id-ID')} belanja baterai lagi.</p>}
    </section>
  );
};

export const LoyaltyAdmin: React.FC = () => {
  const [settings, setSettings] = useState<LoyaltySettings>(DEFAULT_LOYALTY_SETTINGS);
  const [uid, setUid] = useState('');
  const [delta, setDelta] = useState(0);
  const [note, setNote] = useState('');

  useEffect(() => {
    readLoyaltySettings().then(setSettings);
  }, []);

  return (
    <section className="bg-slate-800/90 border border-emerald-500/30 p-4 rounded-3xl space-y-3">
      <h2 className="text-sm font-black text-white">Poin & Star</h2>
      <p className="text-[11px] text-slate-400">Batas keras: OG maksimal 10%, HX dan LF maksimal 5%. Angka lebih tinggi disimpan tetap di batas itu.</p>
      <label className="block text-[11px] text-slate-300">Rupiah per 1 poin
        <input type="number" value={settings.pointRupiah} onChange={(event) => setSettings({ ...settings, pointRupiah: Number(event.target.value) })} className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white" />
      </label>
      <label className="block text-[11px] text-slate-300">Nilai 1 poin (Rp)
        <input type="number" value={settings.pointValue} onChange={(event) => setSettings({ ...settings, pointValue: Number(event.target.value) })} className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white" />
      </label>
      <label className="block text-[11px] text-slate-300">Minimal tukar poin
        <input type="number" value={settings.redeemMin} onChange={(event) => setSettings({ ...settings, redeemMin: Number(event.target.value) })} className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white" />
      </label>
      <label className="flex items-center gap-2 text-xs text-slate-200">
        <input type="checkbox" checked={settings.starApplyNextMonth} onChange={(event) => setSettings({ ...settings, starApplyNextMonth: event.target.checked })} />
        Star bulan ini berlaku bulan depan
      </label>
      <label className="flex items-center gap-2 text-xs text-slate-200">
        <input type="checkbox" checked={settings.expiryEnabled} onChange={(event) => setSettings({ ...settings, expiryEnabled: event.target.checked })} />
        Poin kedaluwarsa
      </label>
      {settings.expiryEnabled && (
        <label className="block text-[11px] text-slate-300">Kedaluwarsa (bulan)
          <input type="number" value={settings.expiryMonths} onChange={(event) => setSettings({ ...settings, expiryMonths: Number(event.target.value) })} className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white" />
        </label>
      )}
      {settings.tiers.map((tier, index) => (
        <div key={tier.level} className="grid grid-cols-3 gap-2 text-[11px] text-slate-300">
          <label>Star {tier.level} minimal
            <input type="number" value={tier.minSpend} onChange={(event) => {
              const tiers = settings.tiers.slice();
              tiers[index] = { ...tier, minSpend: Number(event.target.value) };
              setSettings({ ...settings, tiers });
            }} className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-white" />
          </label>
          <label>OG %
            <input type="number" step="0.1" value={tier.ogTenths / 10} onChange={(event) => {
              const tiers = settings.tiers.slice();
              tiers[index] = { ...tier, ogTenths: Math.round(Number(event.target.value) * 10) };
              setSettings({ ...settings, tiers });
            }} className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-white" />
          </label>
          <label>HX/LF %
            <input type="number" step="0.1" value={tier.otherTenths / 10} onChange={(event) => {
              const tiers = settings.tiers.slice();
              tiers[index] = { ...tier, otherTenths: Math.round(Number(event.target.value) * 10) };
              setSettings({ ...settings, tiers });
            }} className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-white" />
          </label>
        </div>
      ))}
      <button type="button" onClick={() => saveLoyaltySettings(settings).then(() => setNote('Pengaturan poin disimpan.'))} className="px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black">Simpan pengaturan</button>
      <div className="grid grid-cols-[1fr_80px] gap-2">
        <input value={uid} onChange={(event) => setUid(event.target.value)} placeholder="UID pelanggan" className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white" />
        <input type="number" value={delta} onChange={(event) => setDelta(Number(event.target.value))} className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white" />
      </div>
      <button
        type="button"
        onClick={async () => {
          const wallet = await readWallet(uid);
          await saveWallet(uid, { ...wallet, points: Math.max(0, wallet.points + Math.floor(delta)) });
          setNote('Poin pelanggan diperbarui.');
        }}
        className="px-3 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold"
      >
        Sesuaikan poin
      </button>
      {note && <p className="text-xs text-emerald-300">{note}</p>}
    </section>
  );
};

