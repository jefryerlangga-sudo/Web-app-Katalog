import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, Trash2 } from 'lucide-react';
import {
  BannerTier,
  MAX_TOTAL_BANNERS,
  PromoBanner,
  deleteBannerFile,
  filterBannersByTier,
  replaceTierBanners,
  saveBanners,
  subscribeBanners,
  uploadBanner,
} from '../firebase/banners';

const SAMPLE_BANNERS: PromoBanner[] = [
  { id: 'sample-1', url: '/categories/charger.webp', path: '', tier: 'grosir' },
  { id: 'sample-2', url: '/categories/cable.webp', path: '', tier: 'grosir' },
  { id: 'sample-3', url: '/baterai/og.webp', path: '', tier: 'end_user' },
];

function previewMode(): boolean {
  return import.meta.env.DEV && new URLSearchParams(window.location.search).get('contoh-cari') === '1';
}

export function usePromoBanners(tier: BannerTier | null = 'grosir'): PromoBanner[] {
  const [allBanners, setAllBanners] = useState<PromoBanner[]>(() => (previewMode() ? SAMPLE_BANNERS : []));

  useEffect(() => {
    if (previewMode()) {
      setAllBanners(SAMPLE_BANNERS);
      return;
    }
    if (!tier) {
      setAllBanners([]);
      return;
    }
    return subscribeBanners(setAllBanners, () => setAllBanners([]));
  }, [tier]);

  return useMemo(() => filterBannersByTier(allBanners, tier), [allBanners, tier]);
}

export const BannerCarousel: React.FC<{ banners: PromoBanner[] }> = ({ banners }) => {
  const [index, setIndex] = useState(0);
  if (banners.length === 0) return null;

  return (
    <div className="space-y-2">
      <div
        className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar rounded-2xl"
        onScroll={(event) => {
          const width = event.currentTarget.clientWidth || 1;
          setIndex(Math.round(event.currentTarget.scrollLeft / width));
        }}
      >
        {banners.map((banner) => (
          <img
            key={banner.id}
            src={banner.url}
            alt="Promo"
            className="snap-center shrink-0 w-full aspect-[2/1] object-cover bg-white"
          />
        ))}
      </div>
      {banners.length > 1 && (
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {banners.map((banner, dot) => (
            <span
              key={banner.id}
              className={`h-2 rounded-full ${dot === index ? 'w-5 bg-[#0B1B3A]' : 'w-2 bg-slate-300'}`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const BannerStack: React.FC<{ banners: PromoBanner[] }> = ({ banners }) => {
  if (banners.length === 0) return null;
  return (
    <div className="space-y-2">
      {banners.map((banner) => (
        <img key={banner.id} src={banner.url} alt="Promo" className="w-full rounded-2xl object-cover bg-white" />
      ))}
    </div>
  );
};

export const PromoBannerAdmin: React.FC = () => {
  const [allItems, setAllItems] = useState<PromoBanner[]>([]);
  const [slot, setSlot] = useState<BannerTier>('grosir');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => subscribeBanners(setAllItems, () => setAllItems([])), []);

  const grosirItems = useMemo(() => filterBannersByTier(allItems, 'grosir'), [allItems]);
  const endUserItems = useMemo(() => filterBannersByTier(allItems, 'end_user'), [allItems]);
  const items = slot === 'grosir' ? grosirItems : endUserItems;

  const persistSlot = async (nextSlotItems: PromoBanner[]) => {
    const nextAll = replaceTierBanners(allItems, slot, nextSlotItems);
    setAllItems(nextAll);
    await saveBanners(nextAll);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (allItems.length >= MAX_TOTAL_BANNERS) {
      setNote(`Maksimal total ${MAX_TOTAL_BANNERS} gambar banner (gabungan Grosir dan End User).`);
      return;
    }
    setBusy(true);
    setNote('');
    try {
      const banner = await uploadBanner(file, slot);
      await persistSlot([...items, banner]);
      setNote(`Gambar promo slot ${slot === 'grosir' ? 'Grosir (Customer)' : 'End User'} tersimpan.`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Gagal mengunggah gambar.');
    } finally {
      setBusy(false);
    }
  };

  const move = async (index: number, delta: number) => {
    const next = items.slice();
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const [row] = next.splice(index, 1);
    next.splice(target, 0, row);
    await persistSlot(next);
  };

  const remove = async (banner: PromoBanner) => {
    await deleteBannerFile(banner.path);
    await persistSlot(items.filter((item) => item.id !== banner.id));
  };

  return (
    <section className="bg-slate-800/90 border border-sky-500/30 p-4 rounded-3xl space-y-3" data-screen="kelola-banner-promo">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-black text-white">Kelola Banner Promo</h2>
          <p className="text-[11px] text-slate-400">
            Slot terpisah untuk Katalog Grosir (Customer) dan Katalog End User (max 5 MB, total {allItems.length}/{MAX_TOTAL_BANNERS} gambar).
          </p>
        </div>
        <label
          className={`px-3 py-2 rounded-xl bg-sky-500 text-slate-950 text-xs font-black inline-flex items-center gap-1 shrink-0 ${
            busy || allItems.length >= MAX_TOTAL_BANNERS ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
          }`}
        >
          <ImagePlus className="w-4 h-4" />
          Tambah Gambar
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy || allItems.length >= MAX_TOTAL_BANNERS}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void onFile(file);
            }}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Slot Banner Promo">
        <button
          type="button"
          role="tab"
          aria-selected={slot === 'grosir'}
          onClick={() => {
            setSlot('grosir');
            setNote('');
          }}
          className={`py-2 px-2 rounded-xl text-xs font-bold transition-colors ${
            slot === 'grosir' ? 'bg-sky-500 text-slate-950' : 'bg-slate-900 text-slate-300'
          }`}
        >
          Banner Grosir (Customer) ({grosirItems.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={slot === 'end_user'}
          onClick={() => {
            setSlot('end_user');
            setNote('');
          }}
          className={`py-2 px-2 rounded-xl text-xs font-bold transition-colors ${
            slot === 'end_user' ? 'bg-sky-500 text-slate-950' : 'bg-slate-900 text-slate-300'
          }`}
        >
          Banner End User ({endUserItems.length})
        </button>
      </div>

      <p className="text-[11px] text-slate-300">
        {slot === 'grosir'
          ? 'Hanya tampil di Beranda dan halaman Promo untuk akun Grosir / Customer.'
          : 'Hanya tampil di Beranda dan halaman Promo untuk akun End User.'}
      </p>

      {items.length === 0 && (
        <p className="text-xs text-slate-400">
          Belum ada gambar di slot {slot === 'grosir' ? 'Grosir (Customer)' : 'End User'}.
        </p>
      )}
      <ul className="space-y-2">
        {items.map((banner, index) => (
          <li key={banner.id} className="flex items-center gap-2 bg-slate-900 rounded-2xl p-2">
            <img src={banner.url} alt="" className="w-20 h-12 rounded-lg object-cover bg-white" />
            <span className="text-[11px] text-slate-400 flex-1">
              Urutan {index + 1} · {slot === 'grosir' ? 'Grosir' : 'End User'}
            </span>
            <button
              type="button"
              aria-label="Naikkan"
              disabled={busy || index === 0}
              onClick={() => void move(index, -1)}
              className="w-8 h-8 rounded-lg bg-slate-800 text-white flex items-center justify-center disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4 rotate-90" />
            </button>
            <button
              type="button"
              aria-label="Turunkan"
              disabled={busy || index === items.length - 1}
              onClick={() => void move(index, 1)}
              className="w-8 h-8 rounded-lg bg-slate-800 text-white flex items-center justify-center disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4 rotate-90" />
            </button>
            <button
              type="button"
              aria-label="Hapus gambar"
              disabled={busy}
              onClick={() => void remove(banner)}
              className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-200 flex items-center justify-center disabled:opacity-40"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </li>
        ))}
      </ul>
      {note && <p className="text-xs text-sky-200">{note}</p>}
    </section>
  );
};
