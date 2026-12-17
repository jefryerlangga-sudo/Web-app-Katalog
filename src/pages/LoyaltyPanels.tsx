import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Search, Tag, Trash2 } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import {
  DEFAULT_LOYALTY_SETTINGS,
  LoyaltySettings,
  earnsLoyalty,
  jakartaYear,
  nextStarGap,
  normalizePromoSkuPoints,
  pointsEarned,
  promoSkuPointsFor,
  starForSpend,
} from '../lib/loyalty';
import { isPromoSku } from '../lib/promo';
import {
  activeStar,
  adjustCustomerWalletPoints,
  readLoyaltySettings,
  readWallet,
  saveLoyaltySettings,
  savePromoSkuPoints,
} from '../firebase/loyaltyService';

export const LoyaltyCustomer: React.FC<{ preview?: { points: number; level: number; spend: number; remainder?: number } }> = ({ preview }) => {
  const { user, userProfile } = useCatalog();
  const [settings, setSettings] = useState(DEFAULT_LOYALTY_SETTINGS);
  const [points, setPoints] = useState(preview?.points ?? 0);
  const [remainder, setRemainder] = useState(preview?.remainder ?? 25_000);
  const [level, setLevel] = useState(preview?.level ?? 0);
  const [spend, setSpend] = useState(preview?.spend ?? 0);
  const [accessory, setAccessory] = useState(250000);
  const [battery, setBattery] = useState(1000000);
  const [simPromoSku, setSimPromoSku] = useState('');
  const [simPromoQty, setSimPromoQty] = useState(0);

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

  const promoEntries = useMemo(
    () => Object.entries(normalizePromoSkuPoints(settings.promoSkuPoints)).sort(([a], [b]) => a.localeCompare(b)),
    [settings.promoSkuPoints]
  );

  useEffect(() => {
    if (!simPromoSku && promoEntries.length > 0) {
      setSimPromoSku(promoEntries[0][0]);
    }
  }, [promoEntries, simPromoSku]);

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
  const promoPtsPerUnit = simPromoSku ? (promoSkuPointsFor(simPromoSku, settings) ?? 0) : 0;
  const simulatedPromoPoints = promoPtsPerUnit * Math.max(0, Math.floor(simPromoQty) || 0);
  const totalSimulatedPoints = simulatedPoints.points + simulatedPromoPoints;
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
        <label className="block text-[11px] text-slate-600">Belanja aksesoris reguler (Rp)
          <input type="number" min={0} value={accessory} onChange={(event) => setAccessory(Number(event.target.value) || 0)} className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
        </label>
        <label className="block text-[11px] text-slate-600">Belanja baterai (Rp)
          <input type="number" min={0} value={battery} onChange={(event) => setBattery(Number(event.target.value) || 0)} className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
        </label>
        {promoEntries.length > 0 && (
          <div className="grid grid-cols-[1fr_76px] gap-2">
            <label className="block text-[11px] text-slate-600">SKU promo khusus
              <select
                value={simPromoSku}
                onChange={(event) => setSimPromoSku(event.target.value)}
                className="mt-1 w-full border border-slate-200 rounded-xl px-2 py-2 text-xs bg-white"
              >
                {promoEntries.map(([sku, pts]) => (
                  <option key={sku} value={sku}>
                    {sku} ({pts} poin/pcs)
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] text-slate-600">Qty
              <input
                type="number"
                min={0}
                value={simPromoQty}
                onChange={(event) => setSimPromoQty(Math.max(0, Math.floor(Number(event.target.value) || 0)))}
                className="mt-1 w-full border border-slate-200 rounded-xl px-2 py-2 text-sm"
              />
            </label>
          </div>
        )}
        <p className="text-xs text-slate-700">
          Poin dari simulasi: <strong>{totalSimulatedPoints}</strong> · sisa Rp{simulatedPoints.remainder.toLocaleString('id-ID')}
          {simulatedPromoPoints > 0 ? ` (termasuk ${simulatedPromoPoints} poin SKU promo)` : ''}
        </p>
        <p className="text-xs text-slate-700">Star: <strong>{simulatedStar.level === 0 ? 'Belum' : `Star ${simulatedStar.level}`}</strong>
          {simulatedGap ? ` · kurang Rp${(simulatedGap.target - simulatedSpend).toLocaleString('id-ID')} ke Star ${simulatedGap.next}` : ' · tier tertinggi'}
        </p>
        <p className="text-[10px] text-slate-400">Perkiraan saja. Poin dan Star yang asli masuk saat admin mengonfirmasi pesanan.</p>
      </div>
    </section>
  );
};

export const PromoSkuPointsAdmin: React.FC = () => {
  const { products, promo } = useCatalog();
  const [promoSkuPoints, setPromoSkuPoints] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');
  const [promoOnly, setPromoOnly] = useState(true);
  const [selectedSku, setSelectedSku] = useState('');
  const [pointsInput, setPointsInput] = useState('1');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    readLoyaltySettings()
      .then((loaded) => setPromoSkuPoints(normalizePromoSkuPoints(loaded.promoSkuPoints)))
      .catch(() => undefined);
  }, []);

  const configuredEntries = useMemo(
    () => Object.entries(promoSkuPoints).sort(([a], [b]) => a.localeCompare(b)),
    [promoSkuPoints]
  );

  const productBySku = useMemo(() => {
    const map = new Map<string, (typeof products)[number]>();
    for (const item of products) {
      const sku = item.sku.trim();
      if (sku && !map.has(sku)) map.set(sku, item);
    }
    return map;
  }, [products]);

  const promoSkuSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of promo?.items ?? []) {
      const sku = item.sku.trim();
      if (sku) set.add(sku);
    }
    return set;
  }, [promo]);

  const searchResults = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const base = products.filter((item) => {
      if (promoOnly && promoSkuSet.size > 0 && !promoSkuSet.has(item.sku.trim())) {
        return false;
      }
      if (!needle) return true;
      return (
        item.sku.toLowerCase().includes(needle)
        || item.name.toLowerCase().includes(needle)
        || item.brand.toLowerCase().includes(needle)
      );
    });
    return base.slice(0, 12);
  }, [products, promoOnly, promoSkuSet, search]);

  const handleSelectSku = (sku: string) => {
    const clean = sku.trim();
    setSelectedSku(clean);
    const existing = promoSkuPoints[clean];
    setPointsInput(existing !== undefined ? String(existing) : '1');
    setMessage(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const sku = selectedSku.trim();
    if (!sku) {
      setMessage({ type: 'err', text: 'Pilih atau masukkan kode SKU promo terlebih dahulu.' });
      return;
    }
    const parsed = Number(pointsInput);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setMessage({ type: 'err', text: 'Jumlah poin SKU promo minimal 0.' });
      return;
    }
    const cleanPoints = Math.floor(parsed);
    const nextMap = { ...promoSkuPoints, [sku]: cleanPoints };
    setBusy(true);
    setMessage(null);
    try {
      const saved = await savePromoSkuPoints(nextMap);
      setPromoSkuPoints(normalizePromoSkuPoints(saved.promoSkuPoints));
      setMessage({ type: 'ok', text: `Poin khusus SKU ${sku} disimpan: ${cleanPoints} poin/pcs.` });
      setSelectedSku('');
      setPointsInput('1');
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan poin SKU promo.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (sku: string) => {
    const nextMap = { ...promoSkuPoints };
    delete nextMap[sku];
    setBusy(true);
    setMessage(null);
    try {
      const saved = await savePromoSkuPoints(nextMap);
      setPromoSkuPoints(normalizePromoSkuPoints(saved.promoSkuPoints));
      if (selectedSku === sku) {
        setSelectedSku('');
        setPointsInput('1');
      }
      setMessage({ type: 'ok', text: `Aturan poin khusus SKU ${sku} dihapus.` });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus aturan poin SKU.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-slate-800/90 border border-orange-500/30 p-4 rounded-3xl space-y-3" data-screen="poin-sku-promo">
      <div>
        <h2 className="text-sm font-black text-white flex items-center gap-1.5">
          <Tag className="w-4 h-4 text-orange-300" />
          <span>Poin Khusus SKU Promo</span>
        </h2>
        <p className="text-[11px] text-slate-400">
          Atur poin khusus per pcs untuk SKU promo (menggantikan hitungan rupiah per poin untuk SKU tersebut; khusus akun Grosir/Customer yang disetujui).
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari SKU, nama produk, atau merk..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500"
            />
          </div>
          {promoSkuSet.size > 0 && (
            <button
              type="button"
              onClick={() => setPromoOnly((prev) => !prev)}
              className={`shrink-0 px-2.5 py-2 rounded-xl text-[11px] font-bold border ${
                promoOnly
                  ? 'bg-orange-500/20 text-orange-200 border-orange-500/40'
                  : 'bg-slate-900 text-slate-300 border-slate-700'
              }`}
            >
              {promoOnly ? 'Hanya SKU Promo' : 'Semua SKU'}
            </button>
          )}
        </div>

        <div className="max-h-44 overflow-y-auto space-y-1 rounded-2xl bg-slate-900/70 border border-slate-700/70 p-2">
          {searchResults.length === 0 ? (
            <p className="text-[11px] text-slate-500 px-1 py-2">
              Tidak ada SKU yang cocok. Anda tetap dapat mengetik kode SKU secara langsung di bawah.
            </p>
          ) : (
            searchResults.map((item) => {
              const sku = item.sku.trim();
              const configured = promoSkuPoints[sku];
              const active = selectedSku.trim() === sku;
              return (
                <button
                  key={item.id || sku}
                  type="button"
                  onClick={() => handleSelectSku(sku)}
                  className={`w-full text-left px-2.5 py-2 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-orange-500/20 border-orange-400 text-white'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-600 text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[10px] font-bold text-orange-300">{sku}</span>
                      {isPromoSku(sku, promo) && (
                        <span className="px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-200 text-[9px] font-bold">
                          Promo
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold truncate">{item.name}</p>
                  </div>
                  <span className="shrink-0 text-[10px] font-bold text-slate-400">
                    {configured !== undefined ? `${configured} poin` : 'Pilih'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-[1fr_110px_auto] gap-2 items-end">
        <label className="block text-[11px] text-slate-300">
          Kode SKU Promo
          <input
            value={selectedSku}
            onChange={(event) => setSelectedSku(event.target.value)}
            placeholder="cth: PS-FOO-0009"
            className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white"
          />
        </label>
        <label className="block text-[11px] text-slate-300">
          Poin / pcs
          <input
            type="number"
            min={0}
            step={1}
            value={pointsInput}
            onChange={(event) => setPointsInput(event.target.value)}
            className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="h-9 px-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-black disabled:opacity-50"
        >
          {busy ? 'Menyimpan...' : 'Simpan Poin SKU'}
        </button>
      </form>

      {message && (
        <p className={`text-xs font-semibold ${message.type === 'err' ? 'text-rose-300' : 'text-emerald-300'}`}>
          {message.text}
        </p>
      )}

      <div className="space-y-1.5 pt-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Daftar SKU Poin Promo ({configuredEntries.length})
        </p>
        {configuredEntries.length === 0 ? (
          <p className="text-xs text-slate-500">Belum ada SKU promo dengan aturan poin khusus.</p>
        ) : (
          <ul className="space-y-1.5">
            {configuredEntries.map(([sku, pts]) => {
              const product = productBySku.get(sku);
              return (
                <li
                  key={sku}
                  className="rounded-2xl bg-slate-900 border border-slate-700 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono font-bold text-orange-300 truncate">{sku}</p>
                    <p className="text-[11px] text-slate-300 truncate">
                      {product ? `${product.name} (${product.brand})` : 'SKU Katalog'} ·{' '}
                      <strong className="text-white">{pts} poin/pcs</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label={`Ubah poin ${sku}`}
                      disabled={busy}
                      onClick={() => handleSelectSku(sku)}
                      className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[11px] font-bold flex items-center gap-1"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Ubah</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus poin ${sku}`}
                      disabled={busy}
                      onClick={() => void handleRemove(sku)}
                      className="h-8 w-8 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-200 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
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
      <button
        type="button"
        onClick={async () => {
          const latest = await readLoyaltySettings();
          const merged = { ...settings, promoSkuPoints: latest.promoSkuPoints ?? settings.promoSkuPoints };
          await saveLoyaltySettings(merged);
          setSettings(merged);
          setNote('Pengaturan poin disimpan.');
        }}
        className="px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black"
      >
        Simpan pengaturan
      </button>
      <div className="grid grid-cols-[1fr_80px] gap-2">
        <input value={uid} onChange={(event) => setUid(event.target.value)} placeholder="UID pelanggan" className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white" />
        <input type="number" value={delta} onChange={(event) => setDelta(Number(event.target.value))} className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white" />
      </div>
      <button
        type="button"
        onClick={async () => {
          if (!uid.trim()) {
            setNote('Masukkan UID pelanggan.');
            return;
          }
          try {
            const updated = await adjustCustomerWalletPoints(uid.trim(), delta);
            setNote(`Poin pelanggan diperbarui (saldo ${updated.points} poin).`);
          } catch (err) {
            setNote(err instanceof Error ? err.message : 'Gagal memperbarui poin pelanggan.');
          }
        }}
        className="px-3 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold"
      >
        Sesuaikan poin
      </button>
      {note && <p className="text-xs text-emerald-300">{note}</p>}
    </section>
  );
};
