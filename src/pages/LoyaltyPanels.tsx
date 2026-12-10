import React, { useEffect, useState } from 'react';
import { useCatalog } from '../context/CatalogContext';
import {
  DEFAULT_LOYALTY_SETTINGS,
  LoyaltySettings,
  earnsLoyalty,
  jakartaYear,
  nextStarGap,
  pointsEarned,
  starForSpend,
} from '../lib/loyalty';
import { activeStar, readLoyaltySettings, readWallet, saveLoyaltySettings, saveWallet } from '../firebase/loyaltyService';

export const LoyaltyCustomer: React.FC<{ preview?: { points: number; level: number; spend: number; remainder?: number } }> = ({ preview }) => {
  const { user, userProfile } = useCatalog();
  const [settings, setSettings] = useState(DEFAULT_LOYALTY_SETTINGS);
  const [points, setPoints] = useState(preview?.points ?? 0);
  const [remainder, setRemainder] = useState(preview?.remainder ?? 25_000);
  const [level, setLevel] = useState(preview?.level ?? 0);
  const [spend, setSpend] = useState(preview?.spend ?? 0);
  const [accessory, setAccessory] = useState(250000);
  const [battery, setBattery] = useState(1000000);

  useEffect(() => {
    if (preview || !user || !earnsLoyalty(userProfile?.role)) return;
    readLoyaltySettings().then(setSettings);
    readWallet(user.uid).then((wallet) => {
      const star = activeStar(wallet);
      setPoints(wallet.points);
      setRemainder(wallet.remainder);
      setLevel(star.level);
      setSpend(wallet.monthBatterySpend);
    });
  }, [user, userProfile?.role, preview]);

  if (!preview && !earnsLoyalty(userProfile?.role)) {
    return <p className="text-xs text-slate-500">Poin dan Star hanya untuk akun Grosir yang sudah disetujui.</p>;
  }

  const gap = nextStarGap(spend, settings);
  const year = jakartaYear();
  const pointProgress = Math.min(100, Math.round((remainder / Math.max(1, settings.pointRupiah)) * 100));
  const redeemProgress = Math.min(100, Math.round((points / Math.max(1, settings.redeemMin)) * 100));
  const starTarget = gap?.target ?? spend;
  const starProgress = starTarget > 0 ? Math.min(100, Math.round((spend / starTarget) * 100)) : 100;
  const simulatedPoints = pointsEarned(accessory, remainder, settings);
  const simulatedSpend = spend + Math.max(0, Math.floor(battery) || 0);
  const simulatedStar = starForSpend(simulatedSpend, settings);
  const simulatedGap = nextStarGap(simulatedSpend, settings);

  return (
    <section className="rounded-2xl bg-white border border-slate-200 p-3 space-y-3" data-screen="poin-star">
      <h2 className="text-sm font-black text-slate-900">Poin & Star</h2>
      <p className="text-xs text-slate-600">Poin Aksesoris: <strong>{points}</strong> · 1 poin = Rp{settings.pointValue.toLocaleString('id-ID')} · tukar minimal {settings.redeemMin}</p>
      <p className="text-xs text-slate-600">Star Baterai bulan ini: <strong>{level === 0 ? 'Belum' : `Star ${level}`}</strong></p>
      {settings.annualReset && <p className="text-[11px] font-bold text-amber-700">Poin berlaku sampai 31 Des {year}</p>}
      {gap && <p className="text-[11px] text-slate-500">Menuju Star {gap.next}: Rp{(gap.target - spend).toLocaleString('id-ID')} belanja baterai lagi.</p>}

      <div className="space-y-1.5" data-screen="pencapaian-poin">
        <p className="text-[11px] font-black uppercase tracking-wide text-slate-500">Pencapaian poin</p>
        <p className="text-xs text-slate-700">Saldo {points} poin · sisa {remainder.toLocaleString('id-ID')} menuju poin berikutnya</p>
        <div className="h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-emerald-500" style={{ width: `${pointProgress}%` }} /></div>
        <p className="text-[11px] text-slate-500">Menuju minimal tukar {settings.redeemMin} poin</p>
        <div className="h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-blue-600" style={{ width: `${redeemProgress}%` }} /></div>
        <p className="text-[11px] text-slate-500">Pencapaian Star {level === 0 ? 'belum aktif' : `Star ${level}`}</p>
        <div className="h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-amber-500" style={{ width: `${starProgress}%` }} /></div>
      </div>

      <div className="space-y-2 border-t border-slate-100 pt-2" data-screen="simulasi-poin">
        <p className="text-[11px] font-black uppercase tracking-wide text-slate-500">Simulasi</p>
        <label className="block text-[11px] text-slate-600">Belanja aksesoris (Rp)
          <input type="number" min={0} value={accessory} onChange={(event) => setAccessory(Number(event.target.value) || 0)} className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
        </label>
        <label className="block text-[11px] text-slate-600">Belanja baterai (Rp)
          <input type="number" min={0} value={battery} onChange={(event) => setBattery(Number(event.target.value) || 0)} className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
        </label>
        <p className="text-xs text-slate-700">Poin dari simulasi: <strong>{simulatedPoints.points}</strong> · sisa Rp{simulatedPoints.remainder.toLocaleString('id-ID')}</p>
        <p className="text-xs text-slate-700">Star: <strong>{simulatedStar.level === 0 ? 'Belum' : `Star ${simulatedStar.level}`}</strong>
          {simulatedGap ? ` · kurang Rp${(simulatedGap.target - simulatedSpend).toLocaleString('id-ID')} ke Star ${simulatedGap.next}` : ' · tier tertinggi'}
        </p>
        <p className="text-[10px] text-slate-400">Perkiraan saja. Poin dan Star yang asli masuk saat admin mengonfirmasi pesanan.</p>
      </div>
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
        <input type="checkbox" checked={settings.annualReset} onChange={(event) => setSettings({ ...settings, annualReset: event.target.checked })} />
        Reset tahunan 1 Januari
      </label>
      <p className="text-[11px] text-slate-400">Jika aktif, poin dan sisa pembawa jadi 0 tiap 1 Januari WIB. Star tidak di-reset. Dompet lama tanpa tahun tetap menyimpan poinnya.</p>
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

